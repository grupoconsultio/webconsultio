import { collection, getDocs, addDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

const COLLECTION_NAME = 'public_reports';
const LOCAL_KEY = 'consultio_public_reports';
const DELETED_KEY = 'consultio_deleted_public_reports';

export const INITIAL_INFORMES = [
  {
    id: 'informe-uso-ia-2026',
    title: 'Inteligencia Artificial y Opinión Pública',
    subtitle: 'Uso, confianza e influencia en la decisión de voto',
    description:
      'Estudio nacional sobre la adopción cotidiana de herramientas de IA generativa, niveles de confianza ciudadana en la información automatizada y su incidencia en el escenario electoral argentino.',
    category: 'Opinión Pública',
    date: 'Noviembre - Diciembre 2026',
    pages: 9,
    fileSize: '1.21 MB',
    sampleInfo: '1.458 casos · Encuesta web · República Argentina (16+)',
    fileUrl: '/informes/uso-de-la-ia.pdf',
    downloadName: 'Grupo_Consultio_Informe_Uso_de_la_IA_2026.pdf',
    createdAt: '2026-12-01T12:00:00.000Z',
    isFeatured: true
  },
  {
    id: 'informe-visita-papal-2026',
    title: 'Expectativas ante la visita de León XIV a la Argentina',
    subtitle: 'Percepciones sobre su impacto religioso, social, político y económico',
    description:
      'Informe integral de opinión pública que analiza las expectativas sociales, la valoración institucional y el impacto proyectado en términos económicos, políticos y simbólicos ante la eventual visita papal.',
    category: 'Opinión Pública',
    date: 'Octubre 2026',
    pages: 18,
    fileSize: '5.26 MB',
    sampleInfo: 'Estudio Nacional · Análisis multidimensional',
    fileUrl: '/informes/visita-papal.pdf',
    downloadName: 'Grupo_Consultio_Informe_Visita_Papal_2026.pdf',
    createdAt: '2026-10-15T12:00:00.000Z',
    isFeatured: false
  }
];

function getDeletedIds() {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY) || '[]');
  } catch {
    return [];
  }
}

export async function fetchPublicInformes() {
  const deletedIds = getDeletedIds();
  let remoteList = [];

  try {
    const snap = await getDocs(collection(db, COLLECTION_NAME));
    remoteList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('No se pudieron cargar informes desde Firestore, usando caché/base:', err?.message || err);
    try {
      remoteList = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    } catch {
      remoteList = [];
    }
  }

  // Combinar informes iniciales con los cargados dinámicamente en Firestore
  const mergedMap = new Map();
  INITIAL_INFORMES.forEach(item => {
    if (!deletedIds.includes(item.id)) {
      mergedMap.set(item.id, item);
    }
  });
  remoteList.forEach(item => {
    if (!deletedIds.includes(item.id)) {
      mergedMap.set(item.id, item);
    }
  });

  const result = Array.from(mergedMap.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );

  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(result));
  } catch {
    // ignore
  }

  return result;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Error leyendo el archivo'));
    reader.readAsDataURL(file);
  });
}

export async function uploadInformePdf(file) {
  if (!file) return '';
  let dataUrl = '';
  try {
    dataUrl = await fileToDataUrl(file);
  } catch (e) {
    console.warn('No se pudo leer PDF:', e);
  }

  // 1. Intento principal: Servidor /api/upload
  if (dataUrl) {
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, dataUrl })
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.url) return json.url;
      }
    } catch (err) {
      console.warn('Fallo subida PDF a /api/upload, intentando Firebase Storage:', err?.message || err);
    }
  }

  // 2. Intento secundario: Firebase Storage
  try {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageRef = ref(storage, `public_reports/${Date.now()}_${cleanName}`);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch (err) {
    throw new Error('No se pudo subir el archivo PDF.');
  }
}

export async function createPublicInforme(reportData) {
  const newReport = {
    ...reportData,
    createdAt: new Date().toISOString()
  };

  try {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), newReport);
    const saved = { id: docRef.id, ...newReport };
    return saved;
  } catch (err) {
    console.warn('No se pudo guardar en Firestore, guardando localmente:', err?.message || err);
    const localId = 'informe_' + Date.now();
    const saved = { id: localId, ...newReport };
    try {
      const existing = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      existing.unshift(saved);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(existing));
    } catch {
      // ignore
    }
    return saved;
  }
}

export async function deletePublicInforme(id) {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  } catch {
    // ignore if initial static report or offline
  }

  try {
    const deleted = getDeletedIds();
    if (!deleted.includes(id)) {
      deleted.push(id);
      localStorage.setItem(DELETED_KEY, JSON.stringify(deleted));
    }
    const existing = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]').filter(r => r.id !== id);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

export async function restoreInitialInforme(report) {
  try {
    await setDoc(doc(db, COLLECTION_NAME, report.id), report);
  } catch {
    // ignore
  }
}

