import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  Globe,
  RefreshCw,
  Smartphone,
  Monitor,
  Tablet,
  Users,
  FileText,
  Plus,
  Trash2,
  Link2,
  Copy,
  CheckCircle2,
  TrendingUp,
  ExternalLink,
  Upload,
  Loader2
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { fetchAnalyticsEvents } from '../services/analyticsService';
import {
  fetchPublicInformes,
  uploadInformePdf,
  createPublicInforme,
  deletePublicInforme
} from '../services/informesService';

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Hoy', days: 0 },
  { key: '7d', label: '7 días', days: 7 },
  { key: '30d', label: '30 días', days: 30 },
  { key: 'all', label: 'Todo', days: null }
];

const AdminStatsModule = ({ contactsCount = 0, subscribersCount = 0 }) => {
  const [events, setEvents] = useState([]);
  const [informes, setInformes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('30d');

  // UTM builder
  const [utmSource, setUtmSource] = useState('instagram');
  const [utmCampaign, setUtmCampaign] = useState('lanzamiento_informe');
  const [utmPath, setUtmPath] = useState('/informes');
  const [copiedUtm, setCopiedUtm] = useState(false);

  // Modal para publicar informe
  const [showAddReport, setShowAddReport] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [reportFile, setReportFile] = useState(null);
  const [reportForm, setReportForm] = useState({
    title: '',
    subtitle: '',
    description: '',
    category: 'Opinión Pública',
    date: '',
    pages: '',
    sampleInfo: '',
    fileUrl: '',
    isFeatured: true
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [ev, inf] = await Promise.all([
        fetchAnalyticsEvents(),
        fetchPublicInformes()
      ]);
      setEvents(ev || []);
      setInformes(inf || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredEvents = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.key === period);
    if (!opt || opt.days === null) return events;

    const now = new Date();
    const start = new Date(now);
    if (opt.days === 0) {
      start.setHours(0, 0, 0, 0);
    } else {
      start.setDate(now.getDate() - opt.days);
    }
    const startIso = start.toISOString();
    return events.filter((e) => (e.timestamp || '') >= startIso);
  }, [events, period]);

  const metrics = useMemo(() => {
    const pageViews = filteredEvents.filter((e) => e.type === 'page_view');
    const downloads = filteredEvents.filter(
      (e) => e.type === 'resource_download' && (e.action === 'download' || !e.action)
    );
    const previews = filteredEvents.filter(
      (e) => e.type === 'resource_download' && e.action === 'preview'
    );

    const uniqueSessions = new Set(
      filteredEvents.map((e) => e.sessionId).filter(Boolean)
    ).size;
    const uniqueVisitors = new Set(
      filteredEvents.map((e) => e.visitorId).filter(Boolean)
    ).size;

    const conversionRate =
      uniqueSessions > 0 ? ((downloads.length / uniqueSessions) * 100).toFixed(1) : '0.0';

    // Serie diaria
    const dailyMap = new Map();
    const daysCount = period === 'today' ? 1 : period === '7d' ? 7 : 14;
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, {
        date: key,
        label: key.slice(5).split('-').reverse().join('/'),
        visitas: 0,
        descargas: 0
      });
    }

    pageViews.forEach((ev) => {
      const key = (ev.date || ev.timestamp || '').slice(0, 10);
      if (!key) return;
      if (!dailyMap.has(key)) {
        dailyMap.set(key, {
          date: key,
          label: key.slice(5).split('-').reverse().join('/'),
          visitas: 0,
          descargas: 0
        });
      }
      dailyMap.get(key).visitas += 1;
    });

    downloads.forEach((ev) => {
      const key = (ev.date || ev.timestamp || '').slice(0, 10);
      if (!key) return;
      if (!dailyMap.has(key)) {
        dailyMap.set(key, {
          date: key,
          label: key.slice(5).split('-').reverse().join('/'),
          visitas: 0,
          descargas: 0
        });
      }
      dailyMap.get(key).descargas += 1;
    });

    const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    // Descargas por informe
    const reportStatsMap = new Map();
    informes.forEach((inf) => {
      reportStatsMap.set(inf.id, {
        id: inf.id,
        title: inf.title,
        downloads: 0,
        previews: 0
      });
    });

    downloads.forEach((ev) => {
      const id = ev.reportId || ev.reportTitle || 'desconocido';
      if (!reportStatsMap.has(id)) {
        reportStatsMap.set(id, {
          id,
          title: ev.reportTitle || ev.fileName || id,
          downloads: 0,
          previews: 0
        });
      }
      reportStatsMap.get(id).downloads += 1;
    });

    previews.forEach((ev) => {
      const id = ev.reportId || ev.reportTitle || 'desconocido';
      if (!reportStatsMap.has(id)) {
        reportStatsMap.set(id, {
          id,
          title: ev.reportTitle || ev.fileName || id,
          downloads: 0,
          previews: 0
        });
      }
      reportStatsMap.get(id).previews += 1;
    });

    const reportStats = Array.from(reportStatsMap.values()).sort(
      (a, b) => b.downloads - a.downloads
    );

    // Fuentes de tráfico
    const sourceMap = new Map();
    pageViews.forEach((ev) => {
      const src = (ev.source || 'directo').toLowerCase();
      if (src === 'interno') return;
      sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
    });
    const sources = Array.from(sourceMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    // Páginas más visitadas
    const pageMap = new Map();
    pageViews.forEach((ev) => {
      const p = ev.path || '/';
      pageMap.set(p, (pageMap.get(p) || 0) + 1);
    });
    const topPages = Array.from(pageMap.entries())
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Dispositivos
    const devMap = { mobile: 0, desktop: 0, tablet: 0 };
    pageViews.forEach((ev) => {
      const d = ev.device || 'desktop';
      devMap[d] = (devMap[d] || 0) + 1;
    });

    return {
      totalViews: pageViews.length,
      totalDownloads: downloads.length,
      totalPreviews: previews.length,
      uniqueSessions,
      uniqueVisitors,
      conversionRate,
      dailySeries,
      reportStats,
      sources,
      topPages,
      devices: devMap,
      recentActivity: filteredEvents.slice(0, 12)
    };
  }, [filteredEvents, informes, period]);

  const generatedUtmUrl = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://grupoconsultio.com';
    const cleanSource = encodeURIComponent((utmSource || 'social').trim().toLowerCase());
    const cleanCamp = encodeURIComponent((utmCampaign || 'campana').trim().toLowerCase().replace(/\s+/g, '_'));
    return `${base}${utmPath}?utm_source=${cleanSource}&utm_medium=social&utm_campaign=${cleanCamp}`;
  }, [utmSource, utmCampaign, utmPath]);

  const handleCopyUtm = () => {
    navigator.clipboard?.writeText(generatedUtmUrl);
    setCopiedUtm(true);
    setTimeout(() => setCopiedUtm(false), 2000);
  };

  const handleCreateReport = async (e) => {
    e.preventDefault();
    if (!reportForm.title.trim()) return;
    if (!reportFile && !reportForm.fileUrl.trim()) {
      alert('Adjuntá un archivo PDF o pegá el enlace del informe.');
      return;
    }

    setSavingReport(true);
    try {
      let finalUrl = reportForm.fileUrl.trim();
      let fileSizeStr = '';
      let downloadName = `${reportForm.title.trim().replace(/\s+/g, '_')}.pdf`;

      if (reportFile) {
        finalUrl = await uploadInformePdf(reportFile);
        fileSizeStr = `${(reportFile.size / (1024 * 1024)).toFixed(2)} MB`;
        downloadName = reportFile.name;
      }

      await createPublicInforme({
        title: reportForm.title.trim(),
        subtitle: reportForm.subtitle.trim(),
        description: reportForm.description.trim(),
        category: reportForm.category.trim() || 'Opinión Pública',
        date: reportForm.date.trim() || new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }),
        pages: reportForm.pages ? Number(reportForm.pages) : undefined,
        fileSize: fileSizeStr || undefined,
        sampleInfo: reportForm.sampleInfo.trim() || 'Informe técnico · Grupo Consultio',
        fileUrl: finalUrl,
        downloadName,
        isFeatured: reportForm.isFeatured
      });

      setShowAddReport(false);
      setReportFile(null);
      setReportForm({
        title: '',
        subtitle: '',
        description: '',
        category: 'Opinión Pública',
        date: '',
        pages: '',
        sampleInfo: '',
        fileUrl: '',
        isFeatured: true
      });
      await loadData();
    } catch (err) {
      alert('Error al publicar informe: ' + (err?.message || 'Error desconocido'));
    } finally {
      setSavingReport(false);
    }
  };

  const handleDeleteReport = async (id, title) => {
    if (!window.confirm(`¿Eliminar el informe público "${title}" de la sección /informes?`)) return;
    await deletePublicInforme(id);
    await loadData();
  };

  const maxDownloads = Math.max(1, ...metrics.reportStats.map((r) => r.downloads));
  const totalDev = metrics.devices.mobile + metrics.devices.desktop + metrics.devices.tablet;

  return (
    <div className="space-y-8">
      {/* Barra superior: Filtro de período y actualizar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#072B30]/60 border border-white/10 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => setPeriod(opt.key)}
              className={`px-4 py-1.5 rounded-full text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
                period === opt.key
                  ? 'bg-[var(--color-brand-cyan)] text-[#041B1F]'
                  : 'bg-white/5 text-white/60 hover:text-white border border-white/10'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <a
            href="https://analytics.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-white/80 hover:text-[var(--color-brand-cyan)] hover:border-[var(--color-brand-cyan)]/40 flex items-center gap-1.5 transition-colors"
          >
            <span>Google Analytics (GA4)</span>
            <ExternalLink size={12} />
          </a>
          <button
            onClick={loadData}
            disabled={loading}
            className="px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-white/80 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin text-[var(--color-brand-cyan)]' : ''} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-white/60">
              Visitas a la Web
            </span>
            <div className="w-9 h-9 rounded-xl bg-[var(--color-brand-cyan)]/15 border border-[var(--color-brand-cyan)]/30 flex items-center justify-center text-[var(--color-brand-cyan)]">
              <Activity size={18} />
            </div>
          </div>
          <div className="text-3xl font-display font-bold text-white">{metrics.totalViews}</div>
          <p className="text-xs text-white/50 mt-1">Páginas vistas registradas</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-white/60">
              Sesiones Únicas
            </span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-300">
              <Users size={18} />
            </div>
          </div>
          <div className="text-3xl font-display font-bold text-white">{metrics.uniqueSessions}</div>
          <p className="text-xs text-white/50 mt-1">
            {metrics.uniqueVisitors} visitantes distintos
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-[var(--color-brand-lime)]/30">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-white/60">
              Descargas de Informes
            </span>
            <div className="w-9 h-9 rounded-xl bg-[var(--color-brand-lime)]/15 border border-[var(--color-brand-lime)]/40 flex items-center justify-center text-[var(--color-brand-lime)]">
              <Download size={18} />
            </div>
          </div>
          <div className="text-3xl font-display font-bold text-[var(--color-brand-lime)]">
            {metrics.totalDownloads}
          </div>
          <p className="text-xs text-white/50 mt-1">
            Conversión: <strong className="text-white">{metrics.conversionRate}%</strong> de sesiones
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-white/60">
              Lecturas & Leads
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="text-3xl font-display font-bold text-white">
            {metrics.totalPreviews} <span className="text-sm font-normal text-white/50">vistas</span>
          </div>
          <p className="text-xs text-white/50 mt-1">
            {contactsCount} contactos · {subscribersCount} suscriptores
          </p>
        </div>
      </div>

      {/* Gráfico de Evolución + Ranking de Informes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Gráfico */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <BarChart3 size={18} className="text-[var(--color-brand-cyan)]" />
                Evolución de Tráfico y Descargas
              </h3>
              <p className="text-xs text-white/50 mt-0.5">Comparativa diaria de visitas vs descargas</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-white/70">
                <span className="w-2.5 h-2.5 rounded-full bg-[#28E6FF]" /> Visitas
              </span>
              <span className="flex items-center gap-1.5 text-white/70">
                <span className="w-2.5 h-2.5 rounded-full bg-[#BEFF0A]" /> Descargas
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.dailySeries} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradVisitas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#28E6FF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#28E6FF" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradDescargas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#BEFF0A" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#BEFF0A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="label" stroke="#9DB4B8" fontSize={11} tickLine={false} />
                <YAxis stroke="#9DB4B8" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#041B1F',
                    border: '1px solid rgba(40,230,255,0.3)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#fff'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="visitas"
                  name="Visitas"
                  stroke="#28E6FF"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#gradVisitas)"
                />
                <Area
                  type="monotone"
                  dataKey="descargas"
                  name="Descargas"
                  stroke="#BEFF0A"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#gradDescargas)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ranking de Descargas por Informe */}
        <div className="lg:col-span-5 p-6 rounded-2xl bg-[#072B30]/70 border border-white/10 flex flex-col">
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2 mb-1">
            <Download size={18} className="text-[var(--color-brand-lime)]" />
            Descargas por Informe
          </h3>
          <p className="text-xs text-white/50 mb-5">Rendimiento de cada recurso publicado</p>

          <div className="space-y-4 flex-1">
            {metrics.reportStats.length === 0 ? (
              <p className="text-xs text-white/40 py-6 text-center">Sin descargas registradas aún.</p>
            ) : (
              metrics.reportStats.map((rep) => {
                const pct = Math.round((rep.downloads / maxDownloads) * 100);
                return (
                  <div key={rep.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-white font-medium truncate">{rep.title}</span>
                      <div className="flex items-center gap-2 flex-shrink-0 font-mono">
                        <span className="text-[var(--color-brand-lime)] font-bold">{rep.downloads}</span>
                        <span className="text-white/40">/ {rep.previews} vistas</span>
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--color-brand-cyan)] to-[var(--color-brand-lime)] transition-all duration-500"
                        style={{ width: `${rep.downloads > 0 ? Math.max(8, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Fuentes de Tráfico, Páginas y Dispositivos */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Fuentes */}
        <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white mb-4 flex items-center gap-2">
            <Globe size={16} className="text-[var(--color-brand-cyan)]" />
            Fuentes de Tráfico
          </h3>
          {metrics.sources.length === 0 ? (
            <p className="text-xs text-white/40">Aún no hay visitas externas registradas.</p>
          ) : (
            <div className="space-y-2.5">
              {metrics.sources.slice(0, 6).map((s) => (
                <div key={s.name} className="flex items-center justify-between text-xs py-1.5 border-b border-white/5 last:border-0">
                  <span className="capitalize text-white/85">{s.name}</span>
                  <span className="font-mono font-bold text-[var(--color-brand-cyan)]">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Páginas más visitadas */}
        <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white mb-4 flex items-center gap-2">
            <Eye size={16} className="text-[var(--color-brand-cyan)]" />
            Páginas Más Visitadas
          </h3>
          {metrics.topPages.length === 0 ? (
            <p className="text-xs text-white/40">Sin datos de páginas aún.</p>
          ) : (
            <div className="space-y-2.5">
              {metrics.topPages.map((p) => (
                <div key={p.path} className="flex items-center justify-between text-xs py-1.5 border-b border-white/5 last:border-0">
                  <span className="font-mono text-white/80 truncate">{p.path}</span>
                  <span className="font-mono font-bold text-white">{p.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dispositivos */}
        <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
          <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white mb-4 flex items-center gap-2">
            <Smartphone size={16} className="text-[var(--color-brand-cyan)]" />
            Dispositivos
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-white/80">
                <Smartphone size={14} className="text-[var(--color-brand-cyan)]" /> Móvil
              </span>
              <span className="font-mono text-white font-bold">
                {metrics.devices.mobile}{' '}
                <span className="text-white/40">
                  ({totalDev > 0 ? Math.round((metrics.devices.mobile / totalDev) * 100) : 0}%)
                </span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-white/80">
                <Monitor size={14} className="text-[var(--color-brand-lime)]" /> Escritorio
              </span>
              <span className="font-mono text-white font-bold">
                {metrics.devices.desktop}{' '}
                <span className="text-white/40">
                  ({totalDev > 0 ? Math.round((metrics.devices.desktop / totalDev) * 100) : 0}%)
                </span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-white/80">
                <Tablet size={14} className="text-purple-300" /> Tablet
              </span>
              <span className="font-mono text-white font-bold">
                {metrics.devices.tablet}{' '}
                <span className="text-white/40">
                  ({totalDev > 0 ? Math.round((metrics.devices.tablet / totalDev) * 100) : 0}%)
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Generador de Enlaces UTM para Campañas */}
      <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-[var(--color-brand-cyan)]/25">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
              <Link2 size={18} className="text-[var(--color-brand-cyan)]" />
              Generador de Enlaces con Seguimiento (UTM)
            </h3>
            <p className="text-xs text-white/60 mt-0.5">
              Usá estos enlaces cuando compartas los informes en Instagram, LinkedIn, WhatsApp o pauta para medir exactamente qué canal trae más descargas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-[11px] uppercase font-display font-bold text-white/60 mb-1">Destino</label>
            <select
              value={utmPath}
              onChange={(e) => setUtmPath(e.target.value)}
              className="w-full bg-[#041B1F] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="/informes">Sección Informes (/informes)</option>
              <option value="/">Página Principal (/)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase font-display font-bold text-white/60 mb-1">Canal / Origen</label>
            <select
              value={utmSource}
              onChange={(e) => setUtmSource(e.target.value)}
              className="w-full bg-[#041B1F] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="instagram">Instagram</option>
              <option value="linkedin">LinkedIn</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="facebook">Facebook / Meta Ads</option>
              <option value="google_ads">Google Ads</option>
              <option value="email">Email / Newsletter</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] uppercase font-display font-bold text-white/60 mb-1">Nombre de Campaña</label>
            <input
              type="text"
              value={utmCampaign}
              onChange={(e) => setUtmCampaign(e.target.value)}
              placeholder="ej: informe_ia_dic"
              className="w-full bg-[#041B1F] border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#041B1F] border border-white/10 rounded-xl p-2.5">
          <code className="text-xs text-[var(--color-brand-cyan)] flex-1 truncate px-2">
            {generatedUtmUrl}
          </code>
          <button
            onClick={handleCopyUtm}
            className="px-4 py-2 rounded-lg bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--color-brand-lime)] transition-colors"
          >
            {copiedUtm ? <CheckCircle2 size={14} /> : <Copy size={14} />}
            <span>{copiedUtm ? 'Copiado' : 'Copiar Enlace'}</span>
          </button>
        </div>
      </div>

      {/* Gestión de Informes Públicos (/informes) */}
      <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
              <FileText size={18} className="text-[var(--color-brand-cyan)]" />
              Informes Publicados en la Web (/informes)
            </h3>
            <p className="text-xs text-white/60 mt-0.5">
              Estos son los informes públicos disponibles para descarga en el botón "Informes" del encabezado.
            </p>
          </div>
          <button
            onClick={() => setShowAddReport(true)}
            className="px-4 py-2.5 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 hover:bg-[var(--color-brand-lime)] transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus size={15} />
            <span>Publicar Informe</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {informes.map((inf) => (
            <div
              key={inf.id}
              className="p-4 rounded-xl bg-[#041B1F]/75 border border-white/10 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-display font-bold uppercase px-2 py-0.5 rounded-full bg-[var(--color-brand-cyan)]/15 text-[var(--color-brand-cyan)]">
                    {inf.category}
                  </span>
                  {inf.date && <span className="text-[11px] font-mono text-white/40">{inf.date}</span>}
                </div>
                <h4 className="text-sm font-display font-bold text-white truncate">{inf.title}</h4>
                <p className="text-xs text-white/50 truncate mt-0.5">{inf.sampleInfo}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <a
                  href={inf.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-white/5 text-white/70 hover:text-[var(--color-brand-cyan)] transition-colors"
                  title="Ver PDF"
                >
                  <ExternalLink size={14} />
                </a>
                <button
                  onClick={() => handleDeleteReport(inf.id, inf.title)}
                  className="p-2 rounded-lg bg-white/5 text-white/60 hover:text-rose-400 transition-colors cursor-pointer"
                  title="Quitar de /informes"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Registro de Actividad Reciente */}
      <div className="p-6 rounded-2xl bg-[#072B30]/70 border border-white/10">
        <h3 className="text-sm font-display font-bold uppercase tracking-wider text-white mb-4">
          Actividad Reciente en el Sitio
        </h3>
        {metrics.recentActivity.length === 0 ? (
          <p className="text-xs text-white/40">Aún no hay eventos registrados en el período seleccionado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50 font-display uppercase">
                  <th className="py-2 pr-4">Fecha / Hora</th>
                  <th className="py-2 pr-4">Evento</th>
                  <th className="py-2 pr-4">Detalle</th>
                  <th className="py-2 pr-4">Origen</th>
                  <th className="py-2">Dispositivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {metrics.recentActivity.map((ev, idx) => (
                  <tr key={ev.id || idx} className="text-white/80">
                    <td className="py-2.5 pr-4 font-mono text-white/50 whitespace-nowrap">
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {ev.type === 'resource_download' ? (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-brand-lime)]/15 text-[var(--color-brand-lime)] font-bold">
                          {ev.action === 'preview' ? 'Vista Previa' : 'Descarga PDF'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-brand-cyan)]/15 text-[var(--color-brand-cyan)] font-bold">
                          Visita
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 max-w-xs truncate">
                      {ev.type === 'resource_download' ? ev.reportTitle : ev.path}
                    </td>
                    <td className="py-2.5 pr-4 capitalize">{ev.source || 'directo'}</td>
                    <td className="py-2.5 capitalize text-white/60">{ev.device || 'desktop'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Publicar Nuevo Informe */}
      {showAddReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#072B30] border border-white/15 rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-display font-bold text-white mb-1">Publicar Nuevo Informe</h3>
            <p className="text-xs text-white/60 mb-5">
              Se mostrará inmediatamente en la sección pública <code className="text-[var(--color-brand-cyan)]">/informes</code> para descarga.
            </p>

            <form onSubmit={handleCreateReport} className="space-y-4">
              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Título del Informe *</label>
                <input
                  type="text"
                  required
                  value={reportForm.title}
                  onChange={(e) => setReportForm({ ...reportForm, title: e.target.value })}
                  placeholder="Ej: Encuesta Nacional de Coyuntura 2026"
                  className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Subtítulo</label>
                <input
                  type="text"
                  value={reportForm.subtitle}
                  onChange={(e) => setReportForm({ ...reportForm, subtitle: e.target.value })}
                  placeholder="Ej: Principales indicadores económicos y sociales"
                  className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Categoría</label>
                  <input
                    type="text"
                    value={reportForm.category}
                    onChange={(e) => setReportForm({ ...reportForm, category: e.target.value })}
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Fecha / Período</label>
                  <input
                    type="text"
                    value={reportForm.date}
                    onChange={(e) => setReportForm({ ...reportForm, date: e.target.value })}
                    placeholder="Ej: Diciembre 2026"
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Ficha Técnica</label>
                  <input
                    type="text"
                    value={reportForm.sampleInfo}
                    onChange={(e) => setReportForm({ ...reportForm, sampleInfo: e.target.value })}
                    placeholder="Ej: 1.200 casos · CAWI"
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Páginas</label>
                  <input
                    type="number"
                    value={reportForm.pages}
                    onChange={(e) => setReportForm({ ...reportForm, pages: e.target.value })}
                    placeholder="Ej: 12"
                    className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Descripción breve</label>
                <textarea
                  rows={2}
                  value={reportForm.description}
                  onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
                  placeholder="Resumen ejecutivo del informe..."
                  className="w-full bg-[#041B1F] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold uppercase text-white/70 mb-1">Subir Archivo PDF *</label>
                <label className="flex items-center justify-center gap-2 border-2 border-dashed border-white/20 rounded-xl p-4 cursor-pointer hover:border-[var(--color-brand-cyan)] transition-colors bg-[#041B1F]/60">
                  <Upload size={16} className="text-[var(--color-brand-cyan)]" />
                  <span className="text-xs text-white/80">
                    {reportFile ? reportFile.name : 'Seleccionar PDF desde tu computadora'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAddReport(false)}
                  className="px-4 py-2 text-xs font-display font-bold uppercase text-white/60 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReport}
                  className="px-5 py-2.5 rounded-full bg-[var(--color-brand-cyan)] text-[#041B1F] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {savingReport ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>{savingReport ? 'Publicando...' : 'Publicar Informe'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminStatsModule;

