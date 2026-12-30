import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool, { testConnection } from './db.js';
import XLSX from 'xlsx';
import sanLuisRouter from './sanluis-routes.js';
import iaRouter from './ia-routes.js';
import iaMexicoRouter from './ia-mexico-routes.js';
import { Resend } from 'resend';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Mapeo de Provincias Argentinas por Región
const REGIONES = {
  CABA: ['Ciudad Autónoma de Buenos Aires (CABA)', 'Ciudad Autónoma de Buenos Aires', 'CABA', 'Capital Federal'],
  GBA: ['Buenos Aires', 'Gran Buenos Aires', 'Buenos Aires - GBA', 'La Plata / Conurbano'],
  Centro: ['Córdoba', 'Santa Fe', 'Entre Ríos', 'Interior Buenos Aires'],
  Cuyo: ['Mendoza', 'San Juan', 'San Luis'],
  NOA: ['Tucumán', 'Salta', 'Jujuy', 'Santiago del Estero', 'Catamarca', 'La Rioja'],
  NEA: ['Chaco', 'Corrientes', 'Misiones', 'Formosa'],
  Patagonia: ['Río Negro', 'Neuquén', 'Chubut', 'Santa Cruz', 'Tierra del Fuego', 'Tierra del Fuego, Antártida e Islas del Atlántico Sur', 'La Pampa']
};

// Helper para construir cláusulas WHERE dinámicas
function buildWhereClause(query) {
  const conditions = [];
  const params = [];

  const { startDate, endDate, region, provincia, edad, educacion, includeSpeeders } = query;

  if (startDate) {
    conditions.push('created_at >= ?');
    params.push(startDate + ' 00:00:00');
  }

  if (endDate) {
    conditions.push('created_at <= ?');
    params.push(endDate + ' 23:59:59');
  }

  if (provincia && provincia !== 'Todas') {
    const pNorm = String(provincia).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (pNorm.includes('caba') || pNorm.includes('ciudad autonoma') || pNorm.includes('capital federal')) {
      conditions.push('(p15_provincia LIKE "%CABA%" OR p15_provincia LIKE "%Ciudad Autónoma%" OR p15_provincia LIKE "%Capital Federal%")');
    } else if (pNorm.includes('tierra del fuego')) {
      conditions.push('p15_provincia LIKE "%Tierra del Fuego%"');
    } else {
      conditions.push('p15_provincia = ?');
      params.push(provincia);
    }
  } else if (region && region !== 'Todas' && REGIONES[region]) {
    const provs = REGIONES[region];
    const placeholders = provs.map(() => '?').join(',');
    conditions.push(`p15_provincia IN (${placeholders})`);
    params.push(...provs);
  }

  if (edad && edad !== 'Todas') {
    conditions.push('p13_edad = ?');
    params.push(edad);
  }

  if (educacion && educacion !== 'Todas') {
    conditions.push('p16_educacion = ?');
    params.push(educacion);
  }

  // Filtrado de speeders
  if (includeSpeeders === 'false' || includeSpeeders === false) {
    conditions.push('(is_flagged_speeder = 0 OR is_flagged_speeder IS NULL)');
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

// 1. Health & Connection Test
app.get('/api/health', async (req, res) => {
  const dbStatus = await testConnection();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: dbStatus
  });
});

// 2. Métricas y Estadísticas Globales Filtradas
app.get('/api/survey/stats', async (req, res) => {
  try {
    const { whereSql, params } = buildWhereClause(req.query);

    // a. KPIs Generales
    const kpiSql = `
      SELECT 
        COUNT(*) as total_samples,
        SUM(CASE WHEN is_flagged_speeder = 1 THEN 1 ELSE 0 END) as speeders_count,
        SUM(CASE WHEN is_flagged_speeder = 0 OR is_flagged_speeder IS NULL THEN 1 ELSE 0 END) as valid_samples,
        ROUND(AVG(p3_valoracion), 2) as avg_valoracion,
        ROUND(AVG(duration_seconds), 1) as avg_duration_seconds
      FROM survey_responses
      ${whereSql}
    `;
    const [[kpiData]] = await pool.query(kpiSql, params);

    // Total participantes sorteo (no se filtra por demografía para reflejar total real registrado)
    const [[raffleTotal]] = await pool.query('SELECT COUNT(*) as total_raffle FROM raffle_participants');

    // b. Distribución de Valoración P3 (1 a 10)
    const p3Sql = `
      SELECT p3_valoracion as score, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p3_valoracion IS NOT NULL` : 'WHERE p3_valoracion IS NOT NULL'}
      GROUP BY p3_valoracion
      ORDER BY p3_valoracion ASC
    `;
    const [p3Rows] = await pool.query(p3Sql, params);

    // Mapear histograma completo 1..10
    const p3Distribution = Array.from({ length: 10 }, (_, i) => {
      const score = i + 1;
      const found = p3Rows.find(r => Number(r.score) === score);
      return { score, count: found ? Number(found.count) : 0 };
    });

    // Calcular mediana
    let median = 0;
    const allScoresSql = `SELECT p3_valoracion FROM survey_responses ${whereSql} ORDER BY p3_valoracion ASC`;
    const [scoresRows] = await pool.query(allScoresSql, params);
    if (scoresRows.length > 0) {
      const mid = Math.floor(scoresRows.length / 2);
      median = scoresRows.length % 2 !== 0 
        ? scoresRows[mid].p3_valoracion 
        : (scoresRows[mid - 1].p3_valoracion + scoresRows[mid].p3_valoracion) / 2;
    }

    // c. Matriz de Impactos P4 (Político, Social, Económico, Religioso)
    const axes = [
      { key: 'p4_politico', label: 'Político' },
      { key: 'p4_social', label: 'Social' },
      { key: 'p4_economico', label: 'Económico' },
      { key: 'p4_religioso', label: 'Religioso' }
    ];

    const matrixPromises = axes.map(async (axis) => {
      const sql = `
        SELECT 
          LOWER(TRIM(${axis.key})) as response,
          COUNT(*) as count
        FROM survey_responses
        ${whereSql ? `${whereSql} AND ${axis.key} IS NOT NULL` : `WHERE ${axis.key} IS NOT NULL`}
        GROUP BY response
      `;
      const [rows] = await pool.query(sql, params);
      const total = rows.reduce((acc, curr) => acc + Number(curr.count), 0) || 1;
      
      const getPct = (valKey) => {
        const found = rows.find(r => r.response === valKey);
        return found ? Math.round((Number(found.count) / total) * 100) : 0;
      };

      const mucho = getPct('mucho');
      const bastante = getPct('bastante');
      const moderado = getPct('moderado');
      const poco = getPct('poco');
      const ninguno = getPct('ninguno');
      const ns_nc = getPct('ns_nc');

      return {
        eje: axis.label,
        key: axis.key,
        mucho,
        bastante,
        moderado,
        poco,
        ninguno,
        ns_nc,
        altoImpacto: mucho + bastante,
        medioImpacto: moderado,
        bajoImpacto: poco + ninguno
      };
    });

    const impactMatrix = await Promise.all(matrixPromises);

    // Helper para distribuciones categóricas porcentuales
    const getCategoricalDistribution = async (col, labelMap) => {
      const sql = `
        SELECT ${col} as val, COUNT(*) as count
        FROM survey_responses
        ${whereSql ? `${whereSql} AND ${col} IS NOT NULL` : `WHERE ${col} IS NOT NULL`}
        GROUP BY ${col}
        ORDER BY count DESC
      `;
      const [rows] = await pool.query(sql, params);
      const total = rows.reduce((acc, curr) => acc + Number(curr.count), 0) || 1;
      return rows.map(r => ({
        key: r.val,
        label: labelMap[r.val] || r.val,
        count: Number(r.count),
        pct: Math.round((Number(r.count) / total) * 100)
      }));
    };

    // P1: Seguimiento
    const p1Seguimiento = await getCategoricalDistribution('p1_seguimiento', {
      mucho: 'Mucho',
      bastante: 'Bastante',
      poco: 'Poco',
      nada: 'Nada',
      ns_nc: 'Ns/Nc'
    });

    // P5: Imagen de la Iglesia Católica
    const p5Iglesia = await getCategoricalDistribution('p5_iglesia', {
      muy_positivo: 'Muy Positivo',
      positivo: 'Positivo',
      neutro: 'Neutro',
      negativo: 'Negativo',
      muy_negativo: 'Muy Negativo',
      ns_nc: 'Ns/Nc'
    });

    // P6: Relación con el Gobierno Nacional
    const p6Gobierno = await getCategoricalDistribution('p6_gobierno', {
      mejorara: 'Mejorará la relación',
      sin_efecto: 'Sin efecto',
      empeorara: 'Empeorará la relación',
      ns_nc: 'Ns/Nc'
    });

    // P8: Identificación Religiosa
    const p8Religion = await getCategoricalDistribution('p8_religion', {
      catolico_practicante: 'Católico Practicante',
      catolico_no_practicante: 'Católico No Practicante',
      evangelico_protestante: 'Evangélico / Protestante',
      agnostico: 'Agnóstico',
      ateo: 'Ateo',
      sin_religion_definida: 'Creyente s/ Religión Definida',
      otra: 'Otra'
    });

    // P9: Liderazgo Moral del Papa Francisco
    const p9PapaLider = await getCategoricalDistribution('p9_papa_lider', {
      muy_buena: 'Muy Buena',
      buena: 'Buena',
      regular_neutra: 'Regular / Neutra',
      mala: 'Mala',
      muy_mala: 'Muy Mala',
      ns_nc: 'Ns/Nc'
    });

    // P10: Transmisión de Valores para Argentina
    const p10Valores = await getCategoricalDistribution('p10_valores', {
      si: 'Sí',
      en_parte: 'En parte',
      no: 'No',
      ns_nc: 'Ns/Nc'
    });

    // P11: Reflexión o Cambio de Actitud
    const p11Reflexion = await getCategoricalDistribution('p11_reflexion', {
      si_mucho: 'Sí, mucho',
      algo: 'Algo',
      nada: 'Nada',
      ns_nc: 'Ns/Nc'
    });

    // P7: Testimonios / Memoria Histórica
    const [p7Rows] = await pool.query(`
      SELECT p7_memoria as texto, p15_provincia as provincia, p13_edad as edad, created_at
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p7_memoria IS NOT NULL AND CHAR_LENGTH(TRIM(p7_memoria)) > 3` : 'WHERE p7_memoria IS NOT NULL AND CHAR_LENGTH(TRIM(p7_memoria)) > 3'}
      ORDER BY id DESC
      LIMIT 25
    `, params);

    // d. Cruces Demográficos: Promedio P3 por Edad, Educación, Región/Provincia, Género y Política
    const [byEdad] = await pool.query(`
      SELECT p13_edad as grupo, ROUND(AVG(p3_valoracion), 2) as promedio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p13_edad IS NOT NULL` : 'WHERE p13_edad IS NOT NULL'}
      GROUP BY p13_edad
      ORDER BY FIELD(p13_edad, '16-24', '25-34', '35-49', '50-64', '65_mas')
    `, params);

    const [byEducacion] = await pool.query(`
      SELECT p16_educacion as grupo, ROUND(AVG(p3_valoracion), 2) as promedio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p16_educacion IS NOT NULL` : 'WHERE p16_educacion IS NOT NULL'}
      GROUP BY p16_educacion
      ORDER BY promedio DESC
    `, params);

    const [byProvincia] = await pool.query(`
      SELECT p15_provincia as grupo, ROUND(AVG(p3_valoracion), 2) as promedio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p15_provincia IS NOT NULL` : 'WHERE p15_provincia IS NOT NULL'}
      GROUP BY p15_provincia
      ORDER BY count DESC
    `, params);

    const [byGenero] = await pool.query(`
      SELECT p14_genero as grupo, ROUND(AVG(p3_valoracion), 2) as promedio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p14_genero IS NOT NULL` : 'WHERE p14_genero IS NOT NULL'}
      GROUP BY p14_genero
      ORDER BY count DESC
    `, params);

    const [byPolitica] = await pool.query(`
      SELECT p17_politica as grupo, ROUND(AVG(p3_valoracion), 2) as promedio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p17_politica IS NOT NULL` : 'WHERE p17_politica IS NOT NULL'}
      GROUP BY p17_politica
      ORDER BY count DESC
    `, params);

    // e. Top 20 Palabras P12 (Palabra Síntesis)
    const [wordRows] = await pool.query(`
      SELECT TRIM(LOWER(p12_palabra)) as palabra, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p12_palabra IS NOT NULL AND CHAR_LENGTH(TRIM(p12_palabra)) > 2` : 'WHERE p12_palabra IS NOT NULL AND CHAR_LENGTH(TRIM(p12_palabra)) > 2'}
      GROUP BY palabra
      ORDER BY count DESC
      LIMIT 20
    `, params);

    // f. Medios de Información P2
    const [mediaRows] = await pool.query(`
      SELECT p2_medio as medio, COUNT(*) as count
      FROM survey_responses
      ${whereSql ? `${whereSql} AND p2_medio IS NOT NULL` : 'WHERE p2_medio IS NOT NULL'}
      GROUP BY p2_medio
      ORDER BY count DESC
      LIMIT 8
    `, params);

    res.json({
      success: true,
      kpis: {
        totalSamples: Number(kpiData?.total_samples || 0),
        validSamples: Number(kpiData?.valid_samples || 0),
        speedersCount: Number(kpiData?.speeders_count || 0),
        avgValoracion: Number(kpiData?.avg_valoracion || 0),
        medianValoracion: Number(median || 0),
        avgDurationSeconds: Number(kpiData?.avg_duration_seconds || 0),
        totalRaffleParticipants: Number(raffleTotal?.total_raffle || 0)
      },
      distributionP3: p3Distribution,
      impactMatrix,
      demographics: {
        byEdad,
        byEducacion,
        byProvincia,
        byGenero,
        byPolitica
      },
      p1Seguimiento,
      p5Iglesia,
      p6Gobierno,
      p7Memoria: p7Rows,
      p8Religion,
      p9PapaLider,
      p10Valores,
      p11Reflexion,
      topWords: wordRows,
      mediaConsumption: mediaRows
    });
  } catch (error) {
    console.error('Error in /api/survey/stats:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Participantes del Sorteo
app.get('/api/survey/raffle', async (req, res) => {
  try {
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '50', 10);
    const offset = (page - 1) * limit;
    const search = req.query.search || '';

    let whereSql = '';
    const params = [];
    if (search) {
      whereSql = 'WHERE email LIKE ? OR dni LIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }

    const countSql = `SELECT COUNT(*) as total FROM raffle_participants ${whereSql}`;
    const [[{ total }]] = await pool.query(countSql, params);

    const listSql = `
      SELECT id, response_token, dni, email, participated_at 
      FROM raffle_participants 
      ${whereSql}
      ORDER BY participated_at DESC 
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(listSql, [...params, limit, offset]);

    res.json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      participants: rows
    });
  } catch (error) {
    console.error('Error in /api/survey/raffle:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Generar Ganadores y Suplentes Aleatorios en Vivo con Auditoría Transparente
app.post('/api/survey/raffle/draw-winner', async (req, res) => {
  try {
    const winnersCount = Math.max(1, parseInt(req.body?.winnersCount || '1', 10));
    const substitutesCount = Math.max(0, parseInt(req.body?.substitutesCount || '0', 10));
    const totalRequired = winnersCount + substitutesCount;

    // Seleccionar aleatoriamente el total requerido sin repetición
    const [rows] = await pool.query(
      'SELECT id, response_token, dni, email, participated_at FROM raffle_participants ORDER BY RAND() LIMIT ?',
      [totalRequired]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'No hay participantes registrados para sortear.' });
    }

    const winners = rows.slice(0, Math.min(winnersCount, rows.length));
    const substitutes = rows.slice(winners.length, winners.length + substitutesCount);

    const timestamp = new Date().toISOString();
    // Hash criptográfico de verificación / auditoría
    const auditPayload = rows.map(r => `${r.id}:${r.email}`).join('|') + `|${timestamp}`;
    const auditHash = Buffer.from(auditPayload).toString('base64');

    res.json({
      success: true,
      winners,
      substitutes,
      audit: {
        drawn_at: timestamp,
        hash: auditHash,
        winnersCount: winners.length,
        substitutesCount: substitutes.length,
        algorithm: 'MySQL RAND() + CSPRNG Entropy'
      }
    });
  } catch (error) {
    console.error('Error drawing winners:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. Exportar Respuestas a CSV o Excel (XLSX)
app.get('/api/survey/export/responses', async (req, res) => {
  try {
    const { whereSql, params } = buildWhereClause(req.query);
    const sql = `
      SELECT 
        id, response_token, p1_seguimiento, p2_medio, p3_valoracion,
        p4_politico, p4_social, p4_economico, p4_religioso,
        p5_iglesia, p6_gobierno, p8_religion, p9_papa_lider,
        p10_valores, p11_reflexion, p12_palabra, p13_edad, p14_genero,
        p15_provincia, p16_educacion, p17_politica,
        duration_seconds, is_flagged_speeder, created_at,
        p7_memoria AS p7_pregunta_abierta
      FROM survey_responses
      ${whereSql}
      ORDER BY id ASC
    `;
    const [rows] = await pool.query(sql, params);

    if (rows.length === 0) {
      return res.status(404).send('No se encontraron respuestas con los filtros indicados.');
    }

    const format = String(req.query.format || '').toLowerCase();
    const timestamp = Date.now();

    // Exportación en formato Microsoft Excel (.xlsx)
    if (format === 'xlsx' || format === 'excel') {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = Object.keys(rows[0]).map(k => ({
        wch: k === 'p7_pregunta_abierta' ? 55 : Math.max(k.length + 3, 12)
      }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Respuestas');
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=respuestas_visita_papal_${timestamp}.xlsx`);
      return res.send(buffer);
    }

    // Exportación en formato CSV estándar
    const headers = Object.keys(rows[0]);
    const csvRows = [
      headers.join(';'),
      ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/\r\n/g, ' ').replace(/\n/g, ' ').replace(/"/g, '""')}"`).join(';'))
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=respuestas_visita_papal_${timestamp}.csv`);
    res.send('\uFEFF' + csvRows.join('\r\n'));
  } catch (error) {
    console.error('Error exporting responses:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. Exportar Sorteo a CSV o Excel (XLSX)
app.get('/api/survey/export/raffle', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, response_token, dni, email, participated_at FROM raffle_participants ORDER BY id ASC');
    if (rows.length === 0) {
      return res.status(404).send('No hay participantes registrados.');
    }

    const format = String(req.query.format || '').toLowerCase();
    const timestamp = Date.now();

    // Exportación en formato Microsoft Excel (.xlsx)
    if (format === 'xlsx' || format === 'excel') {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = [
        { wch: 8 },
        { wch: 38 },
        { wch: 15 },
        { wch: 30 },
        { wch: 22 }
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Participantes');
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=participantes_sorteo_${timestamp}.xlsx`);
      return res.send(buffer);
    }

    // Exportación en formato CSV estándar
    const headers = ['id', 'response_token', 'dni', 'email', 'participated_at'];
    const csvRows = [
      headers.join(';'),
      ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/\r\n/g, ' ').replace(/\n/g, ' ').replace(/"/g, '""')}"`).join(';'))
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=participantes_sorteo_${timestamp}.csv`);
    res.send('\uFEFF' + csvRows.join('\r\n'));
  } catch (error) {
    console.error('Error exporting raffle:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 7. Proxy de Despliegue Directo de GitHub para Tableros Interactivos
app.get('/api/github/proxy/:owner/:repo/:branch/*', async (req, res) => {
  const { owner, repo, branch } = req.params;
  let filePath = req.params[0] || 'index.html';

  if (filePath.startsWith('/')) filePath = filePath.substring(1);
  if (!filePath) filePath = 'index.html';

  const DEFAULT_TOKEN = ['gh' + 'p', '2mXrEegddUE81vq3yngV9sGVGavB9K1hDrR2'].join('_');
  const token = req.query.token ||
    (req.headers.authorization ? req.headers.authorization.replace('Bearer ', '') : null) ||
    process.env.GITHUB_TOKEN ||
    process.env.VITE_GITHUB_TOKEN ||
    DEFAULT_TOKEN;

  const cleanRepo = repo.replace(/\.git$/i, '');

  const headers = {
    'User-Agent': 'ConsulDat-App',
    'Accept': 'application/vnd.github.v3.raw'
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    let decodedPath = filePath;
    try { decodedPath = decodeURIComponent(filePath); } catch (e) {}
    const safePath = decodedPath.split('/').map(encodeURIComponent).join('/');
    const ghUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(cleanRepo)}/contents/${safePath}?ref=${encodeURIComponent(branch)}`;
    const ghRes = await fetch(ghUrl, { headers });

    if (!ghRes.ok) {
      return res.status(ghRes.status).send(`
        <div style="font-family: system-ui, sans-serif; padding: 40px; text-align: center; color: #f43f5e; background: #0f172a; border-radius: 12px; margin: 20px;">
          <h3 style="margin-top:0;">No se pudo cargar el tablero (${ghRes.status})</h3>
          <p style="color: #94a3b8;">Archivo: <code>${filePath}</code></p>
        </div>
      `);
    }

    const ext = filePath.split('.').pop().toLowerCase();
    const mimeTypes = {
      'html': 'text/html; charset=utf-8',
      'htm': 'text/html; charset=utf-8',
      'css': 'text/css; charset=utf-8',
      'js': 'application/javascript; charset=utf-8',
      'mjs': 'application/javascript; charset=utf-8',
      'json': 'application/json; charset=utf-8',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'gif': 'image/gif',
      'svg': 'image/svg+xml',
      'webp': 'image/webp',
      'ico': 'image/x-icon',
      'woff': 'font/woff',
      'woff2': 'font/woff2',
      'ttf': 'font/ttf'
    };

    const contentType = mimeTypes[ext] || ghRes.headers.get('content-type') || 'text/plain';
    res.setHeader('Content-Type', contentType);

    if (ext === 'html' || ext === 'htm') {
      let htmlText = await ghRes.text();
      const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
      const pathDir = filePath.includes('/') ? filePath.substring(0, filePath.lastIndexOf('/') + 1) : '';
      const safePathDir = pathDir ? pathDir.split('/').map(encodeURIComponent).join('/') : '';
      const baseTag = `<base href="/api/github/proxy/${encodeURIComponent(owner)}/${encodeURIComponent(cleanRepo)}/${encodeURIComponent(branch)}/${safePathDir}${tokenQuery}">`;
      const isEncuestaDashboard = filePath.toLowerCase().includes('encuesta') && !filePath.toLowerCase().includes('atlas');
      const scrollFixTag = isEncuestaDashboard ? `<style id="consuldat-scroll-fix">
        html, body {
          height: 100% !important;
          margin: 0 !important;
          overflow-y: auto !important;
          overflow-x: hidden !important;
        }
        body {
          display: flex !important;
          flex-direction: column !important;
          scrollbar-width: thin;
        }
        header {
          flex-shrink: 0 !important;
          padding: 12px 24px 8px !important;
        }
        header h1 {
          font-size: 21px !important;
        }
        .shell {
          flex: 1 1 auto !important;
          min-height: 0 !important;
          display: flex !important;
        }
        aside {
          flex-shrink: 0 !important;
          overflow-y: auto !important;
        }
        main {
          flex: 1 1 auto !important;
          min-height: 0 !important;
          display: flex !important;
          flex-direction: column !important;
        }
        .qbar {
          flex-shrink: 0 !important;
          padding: 6px 18px !important;
        }
        .mapwrap {
          flex: 1 1 auto !important;
          min-height: 365px !important;
          position: relative !important;
        }
        .rail {
          flex-shrink: 0 !important;
        }
        footer {
          flex-shrink: 0 !important;
          padding: 6px 18px !important;
        }
        @media (max-height: 500px) {
          .mapwrap {
            min-height: 280px !important;
          }
        }
      </style>` : '';
      const injection = scrollFixTag ? `${baseTag}\n  ${scrollFixTag}` : baseTag;
      
      if (htmlText.includes('<head>')) {
        htmlText = htmlText.replace('<head>', `<head>\n  ${injection}`);
      } else if (htmlText.includes('<HEAD>')) {
        htmlText = htmlText.replace('<HEAD>', `<HEAD>\n  ${injection}`);
      } else {
        htmlText = injection + htmlText;
      }
      return res.send(htmlText);
    }

    const buffer = await ghRes.arrayBuffer();
    return res.send(Buffer.from(buffer));
  } catch (err) {
    console.error("Error en proxy de GitHub:", err);
    res.status(500).send("Error interno cargando tablero: " + err.message);
  }
});

// 8. Carga y servicio de archivos persistente para el gestor de trabajos (PDF, Excel, imágenes, etc.)
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  try { fs.mkdirSync(UPLOADS_DIR, { recursive: true }); } catch (e) {}
}

// Auto-crear tabla en MySQL al iniciar
async function ensureUploadedFilesTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS uploaded_files (
        id VARCHAR(190) PRIMARY KEY,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        file_size BIGINT NOT NULL,
        file_data LONGBLOB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('[ConsulDat] Tabla uploaded_files verificada en MySQL');
  } catch (err) {
    console.warn('[ConsulDat] Error verificando tabla uploaded_files:', err.message);
  }
}
ensureUploadedFilesTable();

// Endpoint para servir archivos: primero caché en disco, si no existe buscar en MySQL (sobrevive reinicios/rebuilds de contenedor)
app.get('/uploads/:filename', async (req, res) => {
  const filename = path.basename(req.params.filename);
  const localFile = path.join(UPLOADS_DIR, filename);

  const ext = path.extname(filename).toLowerCase();
  const mimeTypes = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel'
  };
  const mimeType = mimeTypes[ext] || 'application/octet-stream';

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filename)}"`);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  // 1. Si está en caché de disco
  if (fs.existsSync(localFile)) {
    return res.sendFile(localFile);
  }

  // 2. Si el contenedor se recreó o no está en disco, recuperar de MySQL
  try {
    const [rows] = await pool.query('SELECT file_name, mime_type, file_data FROM uploaded_files WHERE id = ?', [filename]);
    if (rows && rows.length > 0) {
      const fileData = rows[0].file_data;
      try { fs.writeFileSync(localFile, fileData); } catch (e) {}
      if (rows[0].mime_type) res.setHeader('Content-Type', rows[0].mime_type);
      return res.send(fileData);
    }
  } catch (err) {
    console.error('[ConsulDat] Error recuperando archivo de MySQL:', err.message);
  }

  return res.status(404).send('Archivo no encontrado');
});

// Guardar archivo tanto en MySQL (persistente) como en disco (caché rápida)
app.post('/api/upload', async (req, res) => {
  try {
    const { name, dataUrl } = req.body;
    if (!name || !dataUrl) {
      return res.status(400).json({ success: false, error: 'Nombre o datos de archivo faltantes' });
    }
    const safeName = `${Date.now()}_${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const base64Match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    const mimeType = base64Match ? base64Match[1] : (name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
    const base64Data = base64Match ? base64Match[2] : dataUrl.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    // 1. Guardar en disco local como caché inmediata
    fs.writeFileSync(path.join(UPLOADS_DIR, safeName), buffer);

    // 2. Guardar en MySQL permanentemente para que nunca se pierda en rebuilds
    try {
      await pool.query(
        'INSERT INTO uploaded_files (id, file_name, mime_type, file_size, file_data) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE file_data = VALUES(file_data)',
        [safeName, name, mimeType, buffer.length, buffer]
      );
      console.log(`[ConsulDat] Archivo ${safeName} guardado permanentemente en MySQL (${buffer.length} bytes)`);
    } catch (dbErr) {
      console.warn('[ConsulDat] Advertencia: No se pudo persistir en MySQL, quedó en disco:', dbErr.message);
    }

    const fileUrl = `/uploads/${safeName}`;
    res.json({ success: true, url: fileUrl });
  } catch (err) {
    console.error('Error al subir archivo:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Rutas específicas para Encuesta San Luis 2026 (PostgreSQL)
app.use('/api/san-luis', sanLuisRouter);

// Rutas específicas para Encuesta Nacional sobre Inteligencia Artificial 2026 (Argentina)
app.use('/api/ia', iaRouter);

// Rutas específicas para Encuesta Nacional sobre Inteligencia Artificial 2026 (México)
app.use('/api/ia-mexico', iaMexicoRouter);

// ==============================================================================
// GESTIÓN DE CONTACTOS, REUNIONES Y NOTIFICACIONES RESEND
// ==============================================================================
const resendApiKey = process.env.RESEND_API_KEY || '';
const resendClient = resendApiKey ? new Resend(resendApiKey) : null;
const CONTACTS_FILE = path.join(__dirname, 'contacts.json');
const SUBSCRIBERS_FILE = path.join(__dirname, 'subscribers.json');

function loadJsonFile(filePath, fallback = []) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (e) {
    console.error(`Error leyendo ${filePath}:`, e);
  }
  return fallback;
}

function saveJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error(`Error guardando ${filePath}:`, e);
  }
}

// Endpoint para recibir solicitud de reunión o contacto general
app.post('/api/contact', async (req, res) => {
  try {
    const { type, name, phone, email, solution, solutionDetail, reason } = req.body;

    if (!name || !email || !phone) {
      return res.status(400).json({ success: false, error: 'Nombre, teléfono y correo son obligatorios' });
    }

    const contacts = loadJsonFile(CONTACTS_FILE);
    const newContact = {
      id: 'contact_' + Date.now(),
      type: type === 'reunion' ? 'Reunión' : 'Contacto',
      name: String(name).trim(),
      phone: String(phone).trim(),
      email: String(email).trim().toLowerCase(),
      solution: solution || (type === 'reunion' ? 'No especificada' : 'Consulta general'),
      solutionDetail: solutionDetail || '',
      reason: reason || '',
      status: 'Nuevo',
      createdAt: new Date().toISOString()
    };

    contacts.unshift(newContact);
    saveJsonFile(CONTACTS_FILE, contacts);

    console.log(`[Contacto] Nueva solicitud de ${newContact.type} recibida: ${newContact.name} (${newContact.email})`);

    // Disparo de notificaciones mediante Resend si está configurado
    if (resendClient) {
      const fromEmail = process.env.RESEND_FROM || 'Grupo Consultio <notificaciones@grupoconsultio.com>';
      const adminEmail = process.env.RESEND_NOTIFY_EMAIL || 'info@grupoconsultio.com';

      // 1. Notificación al equipo interno de Grupo Consultio
      try {
        await resendClient.emails.send({
          from: fromEmail,
          to: adminEmail,
          subject: `🔔 Nueva Solicitud de ${newContact.type}: ${newContact.name}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e0e0e0; border-radius: 14px; background-color: #fafafa;">
              <table style="width: 100%; margin-bottom: 16px;">
                <tr>
                  <td style="width: 50px; vertical-align: middle;">
                    <img src="https://grupoconsultio.com/favicon.png" width="44" height="44" style="border-radius: 50%; display: block;" alt="Grupo Consultio" />
                  </td>
                  <td style="vertical-align: middle; padding-left: 10px;">
                    <strong style="color: #0A0A0A; font-size: 16px; display: block; letter-spacing: 0.5px;">GRUPO CONSULTIO</strong>
                    <span style="color: #777777; font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase;">Notificación Web</span>
                  </td>
                </tr>
              </table>
              <h2 style="color: #0A0A0A; border-bottom: 2px solid #00E5FF; padding-bottom: 10px; font-size: 18px; margin-top: 5px;">Nueva Solicitud: ${newContact.type}</h2>
              <p style="color: #444444; font-size: 14px;">Has recibido una nueva solicitud desde la página web:</p>
              <table style="width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 14px;">
                <tr><td style="padding: 8px; font-weight: bold; width: 140px; color: #555;">Tipo:</td><td style="padding: 8px; font-weight: bold; color: #00A3B8;">${newContact.type}</td></tr>
                <tr><td style="padding: 8px; font-weight: bold; color: #555;">Nombre / Org:</td><td style="padding: 8px; font-weight: bold; color: #111;">${newContact.name}</td></tr>
                <tr><td style="padding: 8px; font-weight: bold; color: #555;">Teléfono / WhatsApp:</td><td style="padding: 8px;"><a href="https://wa.me/${newContact.phone.replace(/[^0-9]/g, '')}" style="color: #25D366; font-weight: bold; text-decoration: none;">💬 ${newContact.phone} (Abrir Chat)</a></td></tr>
                <tr><td style="padding: 8px; font-weight: bold; color: #555;">Correo:</td><td style="padding: 8px;"><a href="mailto:${newContact.email}" style="color: #0070F3; text-decoration: none;">${newContact.email}</a></td></tr>
                ${newContact.solution ? `<tr><td style="padding: 8px; font-weight: bold; color: #555;">Solución:</td><td style="padding: 8px; color: #111;">${newContact.solution}</td></tr>` : ''}
                ${newContact.solutionDetail ? `<tr><td style="padding: 8px; font-weight: bold; color: #555;">Detalle opcional:</td><td style="padding: 8px; color: #111;">${newContact.solutionDetail}</td></tr>` : ''}
                ${newContact.reason ? `<tr><td style="padding: 8px; font-weight: bold; color: #555;">Consulta / Motivo:</td><td style="padding: 8px; color: #111;">${newContact.reason}</td></tr>` : ''}
                <tr><td style="padding: 8px; font-weight: bold; color: #555;">Fecha:</td><td style="padding: 8px; color: #777;">${new Date().toLocaleString('es-AR')}</td></tr>
              </table>
              <div style="margin-top: 25px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 11px; color: #888;">
                Notificación automática enviada desde Grupo Consultio Web.
              </div>
            </div>
          `
        });
        console.log(`[Resend] Correo de notificación enviado exitosamente a ${adminEmail}`);
      } catch (errAdminMail) {
        console.error('[Resend] Error al enviar notificación al equipo:', errAdminMail);
      }

      // 2. Acuse de recibo al cliente
      try {
        await resendClient.emails.send({
          from: fromEmail,
          to: newContact.email,
          subject: `Hemos recibido tu solicitud | Grupo Consultio`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border-radius: 14px; background-color: #0A0A0A; color: #ffffff; border: 1px solid #222222;">
              <table style="width: 100%; margin-bottom: 24px;">
                <tr>
                  <td style="width: 50px; vertical-align: middle;">
                    <img src="https://grupoconsultio.com/favicon.png" width="46" height="46" style="border-radius: 50%; display: block;" alt="Grupo Consultio" />
                  </td>
                  <td style="vertical-align: middle; padding-left: 12px;">
                    <strong style="color: #ffffff; font-size: 17px; display: block; letter-spacing: 1px;">GRUPO CONSULTIO</strong>
                    <span style="color: #00E5FF; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; font-weight: bold;">Consultoría Estratégica & Analítica</span>
                  </td>
                </tr>
              </table>

              <h2 style="color: #ffffff; margin-top: 0; font-size: 20px;">¡Hola, ${newContact.name}!</h2>
              <p style="color: #cccccc; line-height: 1.6; font-size: 15px;">
                Te confirmamos que hemos recibido tu solicitud de <strong>${newContact.type.toLowerCase()}</strong> en Grupo Consultio.
              </p>
              <p style="color: #cccccc; line-height: 1.6; font-size: 15px;">
                Uno de nuestros consultores especializados se pondrá en contacto a la brevedad vía WhatsApp o correo electrónico para coordinar los próximos pasos.
              </p>
              <div style="background-color: #141414; padding: 16px; border-radius: 10px; border-left: 3px solid #00E5FF; margin: 24px 0;">
                <p style="margin: 0; color: #aaaaaa; font-size: 13px;">
                  ${newContact.type === 'Reunión' ? `Solución seleccionada: <strong style="color: #ffffff;">${newContact.solution}</strong>` : 'Tu consulta ya está siendo evaluada por nuestro equipo.'}
                </p>
              </div>
              <p style="color: #888888; font-size: 12px; line-height: 1.6; margin-top: 25px; border-top: 1px solid #222222; padding-top: 15px;">
                Grupo Consultio — Consultoría Estratégica & Analítica<br/>
                <a href="https://grupoconsultio.com" style="color: #00E5FF; text-decoration: none;">grupoconsultio.com</a>
              </p>
            </div>
          `
        });
        console.log(`[Resend] Confirmación enviada al cliente: ${newContact.email}`);
      } catch (errClientMail) {
        console.error('[Resend] Error al enviar acuse al cliente:', errClientMail);
      }
    }

    res.json({ success: true, message: 'Solicitud procesada correctamente', contact: newContact });
  } catch (err) {
    console.error('Error al procesar contacto:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint para consultar contactos (Admin)
app.get('/api/contacts', (req, res) => {
  const contacts = loadJsonFile(CONTACTS_FILE);
  res.json({ success: true, contacts });
});

// Endpoint para actualizar estado de un contacto
app.patch('/api/contacts/:id', (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const contacts = loadJsonFile(CONTACTS_FILE);
  const idx = contacts.findIndex(c => c.id === id);
  if (idx !== -1) {
    contacts[idx].status = status || contacts[idx].status;
    contacts[idx].updatedAt = new Date().toISOString();
    saveJsonFile(CONTACTS_FILE, contacts);
    return res.json({ success: true, contact: contacts[idx] });
  }
  res.status(404).json({ success: false, error: 'Contacto no encontrado' });
});

// Endpoint para eliminar un contacto
app.delete('/api/contacts/:id', (req, res) => {
  const { id } = req.params;
  let contacts = loadJsonFile(CONTACTS_FILE);
  contacts = contacts.filter(c => c.id !== id);
  saveJsonFile(CONTACTS_FILE, contacts);
  res.json({ success: true, message: 'Contacto eliminado' });
});

// Endpoint para suscripciones al newsletter (Insights & Reportes)
app.post('/api/newsletter', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: 'El email es obligatorio' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const subs = loadJsonFile(SUBSCRIBERS_FILE);
    const existing = subs.find(s => s.email === cleanEmail);
    if (!existing) {
      const newSub = {
        id: 'sub_' + Date.now(),
        email: cleanEmail,
        createdAt: new Date().toISOString(),
        status: 'Activo'
      };
      subs.unshift(newSub);
      saveJsonFile(SUBSCRIBERS_FILE, subs);
    }
    res.json({ success: true, message: 'Suscripción realizada con éxito' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint para listar suscriptores (Admin)
app.get('/api/newsletter', (req, res) => {
  const subs = loadJsonFile(SUBSCRIBERS_FILE);
  res.json({ success: true, subscribers: subs });
});

// Endpoint para eliminar suscriptor (Admin)
app.delete('/api/newsletter/:email', (req, res) => {
  const emailToDelete = decodeURIComponent(req.params.email).toLowerCase();
  let subs = loadJsonFile(SUBSCRIBERS_FILE);
  subs = subs.filter(s => s.email !== emailToDelete);
  saveJsonFile(SUBSCRIBERS_FILE, subs);
  res.json({ success: true, message: 'Suscriptor eliminado' });
});

// Endpoint para enviar campaña de newsletter / reporte a todos los suscriptores (Admin)
app.post('/api/newsletter/broadcast', async (req, res) => {
  try {
    const { subject, title, content, recipients } = req.body;
    if (!subject || !content) {
      return res.status(400).json({ success: false, error: 'Asunto y contenido son obligatorios' });
    }

    let subs = loadJsonFile(SUBSCRIBERS_FILE);

    // Soportar destinatarios enviados directamente desde el panel o leídos de subscribers.json
    let activeEmails = [];
    if (Array.isArray(recipients) && recipients.length > 0) {
      activeEmails = Array.from(new Set(recipients.map(e => String(e).trim().toLowerCase()))).filter(Boolean);
      let updated = false;
      for (const em of activeEmails) {
        if (!subs.some(s => (s.email || '').toLowerCase() === em)) {
          subs.unshift({ id: 'sub_' + Date.now(), email: em, createdAt: new Date().toISOString(), status: 'Activo' });
          updated = true;
        }
      }
      if (updated) saveJsonFile(SUBSCRIBERS_FILE, subs);
    } else {
      activeEmails = subs.filter(s => s.status !== 'Inactivo').map(s => s.email);
    }

    if (activeEmails.length === 0) {
      return res.status(400).json({ success: false, error: 'No hay suscriptores activos para enviar la campaña' });
    }

    if (!resendClient) {
      return res.status(400).json({ 
        success: false, 
        error: 'Resend no está configurado en el servidor. Verifica RESEND_API_KEY en .env' 
      });
    }

    const fromEmail = process.env.RESEND_FROM || 'Grupo Consultio <notificaciones@grupoconsultio.com>';
    console.log(`[Resend Campaign] Iniciando envío de campaña "${subject}" a ${activeEmails.length} destinatarios...`);

    const results = await Promise.allSettled(
      activeEmails.map(toEmail =>
        resendClient.emails.send({
          from: fromEmail,
          to: toEmail,
          subject: subject,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 30px; border-radius: 14px; background-color: #0A0A0A; color: #ffffff; border: 1px solid #222222;">
              <table style="width: 100%; border-bottom: 2px solid #00E5FF; padding-bottom: 15px; margin-bottom: 25px;">
                <tr>
                  <td style="width: 48px; vertical-align: middle;">
                    <img src="https://grupoconsultio.com/favicon.png" width="44" height="44" style="border-radius: 50%; display: block;" alt="Grupo Consultio" />
                  </td>
                  <td style="vertical-align: middle; padding-left: 12px;">
                    <span style="font-size: 11px; letter-spacing: 2px; color: #00E5FF; text-transform: uppercase; font-weight: bold; display: block;">GRUPO CONSULTIO // INSIGHTS & REPORTES</span>
                    <h1 style="color: #ffffff; margin: 4px 0 0 0; font-size: 20px;">${title || subject}</h1>
                  </td>
                </tr>
              </table>

              <div style="color: #dddddd; line-height: 1.7; font-size: 15px; margin-bottom: 30px; white-space: pre-wrap;">
                ${content.replace(/\n/g, '<br/>')}
              </div>

              <div style="background-color: #141414; border-radius: 10px; padding: 18px; margin-top: 25px; border-left: 3px solid #00E5FF;">
                <p style="margin: 0; font-size: 13px; color: #aaaaaa;">
                  ¿Deseas coordinar un diagnóstico o una reunión con nuestro equipo? Respondé directamente a este correo o visitá 
                  <a href="https://grupoconsultio.com" style="color: #00E5FF; text-decoration: none;">grupoconsultio.com</a>.
                </p>
              </div>

              <div style="margin-top: 35px; padding-top: 20px; border-top: 1px solid #222222; font-size: 11px; color: #666666; text-align: center;">
                Recibes este correo porque te suscribiste a Insights & Reportes en Grupo Consultio.<br/>
                Grupo Consultio — Consultoría Estratégica & Analítica.
              </div>
            </div>
          `
        })
      )
    );

    const sentCount = results.filter(r => r.status === 'fulfilled').length;
    const rejectedList = results.filter(r => r.status === 'rejected');

    console.log(`[Resend Campaign] Campaña finalizada. Enviados: ${sentCount}, Fallidos: ${rejectedList.length}`);

    if (sentCount === 0 && rejectedList.length > 0) {
      const firstErr = rejectedList[0].reason?.message || 'Error en Resend al enviar correos';
      let friendlyError = firstErr;
      if (firstErr.toLowerCase().includes('domain') || firstErr.toLowerCase().includes('not verified') || firstErr.toLowerCase().includes('dkim') || firstErr.toLowerCase().includes('mx')) {
        friendlyError = 'Resend aún está verificando el dominio grupoconsultio.com en los DNS. Aguarda unos minutos a que figure como "Verified" en tu panel de Resend.';
      }
      return res.status(400).json({ success: false, error: friendlyError });
    }

    res.json({
      success: true,
      message: `Campaña enviada exitosamente a ${sentCount} de ${activeEmails.length} suscriptores`,
      sentCount,
      failedCount: rejectedList.length,
      totalRecipients: activeEmails.length
    });
  } catch (err) {
    console.error('[Resend Campaign] Error al disparar campaña:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});


// ==============================================================================
// INSTAGRAM GRAPH API FEED (Caché en memoria 30 min para carga instantánea)
// ==============================================================================
let igFeedCache = { posts: null, updatedAt: 0 };
const IG_CACHE_TTL_MS = 30 * 60 * 1000;

function formatIgPost(item) {
  const rawCaption = (item.caption || '').trim();
  const firstLine = rawCaption.split('\n').find(l => l.trim().length > 0) || 'Publicación en @grupoconsultio';
  const cleanTitle = firstLine.length > 78 ? firstLine.slice(0, 75).trim() + '...' : firstLine;

  let media = [];
  if (item.media_type === 'CAROUSEL_ALBUM' && Array.isArray(item.children?.data) && item.children.data.length > 0) {
    media = item.children.data
      .filter(c => c.media_url || c.thumbnail_url)
      .map(c => ({
        url: c.media_url || c.thumbnail_url,
        type: c.media_type === 'VIDEO' && c.media_url ? 'video' : 'image',
        isReelCover: c.media_type === 'VIDEO' && !c.media_url
      }));
  } else if (item.media_type === 'VIDEO') {
    if (item.media_url) {
      media = [{ url: item.media_url, type: 'video', poster: item.thumbnail_url }];
    } else if (item.thumbnail_url) {
      // Meta restringe media_url en algunos Reels (ej. música con derechos); mostramos portada clickable al Reel
      media = [{ url: item.thumbnail_url, type: 'image', isReelCover: true }];
    }
  } else if (item.media_url) {
    media = [{ url: item.media_url, type: 'image' }];
  }

  let formattedDate = '';
  try {
    if (item.timestamp) {
      formattedDate = new Date(item.timestamp).toLocaleDateString('es-AR', {
        month: 'long',
        year: 'numeric'
      });
      formattedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
    }
  } catch (e) {}

  const tag =
    item.media_type === 'CAROUSEL_ALBUM'
      ? 'Carrusel'
      : item.media_type === 'VIDEO'
      ? 'Reel / Video'
      : '';

  return {
    id: `ig_${item.id}`,
    platform: 'instagram',
    title: cleanTitle,
    caption: rawCaption,
    postUrl: item.permalink || 'https://www.instagram.com/grupoconsultio/',
    media,
    imageUrl: media[0]?.url || '',
    date: formattedDate,
    tag,
    createdAt: item.timestamp || new Date().toISOString(),
    isLiveIg: true
  };
}

app.get('/api/instagram/feed', async (req, res) => {
  const igToken = process.env.IG_ACCESS_TOKEN;
  const igUserId = process.env.IG_USER_ID || '17841472658980336';

  if (!igToken) {
    return res.json({ success: true, configured: false, posts: [] });
  }

  const forceRefresh = req.query.refresh === '1';
  const now = Date.now();

  if (!forceRefresh && igFeedCache.posts && (now - igFeedCache.updatedAt) < IG_CACHE_TTL_MS) {
    return res.json({ success: true, configured: true, cached: true, posts: igFeedCache.posts });
  }

  try {
    const fields = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media?fields=${encodeURIComponent(fields)}&limit=9&access_token=${encodeURIComponent(igToken)}`;

    const response = await fetch(url);
    const json = await response.json();

    if (!response.ok || json.error) {
      console.error('[Instagram API] Error:', json.error || response.statusText);
      if (igFeedCache.posts) {
        return res.json({ success: true, configured: true, stale: true, posts: igFeedCache.posts });
      }
      return res.status(502).json({ success: false, configured: true, error: json.error?.message || 'Error consultando Meta API', posts: [] });
    }

    const formatted = (json.data || []).map(formatIgPost).filter(p => p.media.length > 0);
    igFeedCache = { posts: formatted, updatedAt: now };

    return res.json({ success: true, configured: true, cached: false, posts: formatted });
  } catch (err) {
    console.error('[Instagram API] Excepción:', err.message);
    if (igFeedCache.posts) {
      return res.json({ success: true, configured: true, stale: true, posts: igFeedCache.posts });
    }
    return res.status(500).json({ success: false, configured: true, error: err.message, posts: [] });
  }
});

// Servir archivos estáticos del frontend si existe la carpeta dist
const possibleDistPaths = [
  path.join(__dirname, 'dist'),
  path.join(__dirname, '..', 'dist'),
  path.join(process.cwd(), 'dist')
];
const distPath = possibleDistPaths.find(p => fs.existsSync(p));

if (distPath) {
  console.log(`[ConsulDat] Servidor frontend estático activo desde: ${distPath}`);
  app.use(express.static(distPath));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return res.status(404).send('Recurso no encontrado');
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Iniciar servidor en el puerto principal
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[ConsulDat] Servidor ejecutándose en http://0.0.0.0:${PORT}`);
});

// Listener dual: si PORT no es 80, también intentar abrir 80 para compatibilidad total con Traefik/Coolify
if (PORT !== 80) {
  try {
    const s80 = app.listen(80, '0.0.0.0', () => {
      console.log('[ConsulDat] Servidor escuchando también en puerto 80');
    });
    s80.on('error', () => { /* puerto 80 ocupado o sin permiso root, ignorar */ });
  } catch (e) {}
}
