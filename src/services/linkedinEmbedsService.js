import { collection, getDocs, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';

const COLLECTION_NAME = 'linkedin_embeds';
const LOCAL_KEY = 'consultio_linkedin_embeds';

/**
 * Extrae y valida la URL de embed oficial de LinkedIn a partir de:
 * - Un código <iframe src="https://www.linkedin.com/embed/feed/update/..."></iframe>
 * - Una URL directa https://www.linkedin.com/embed/feed/update/...
 * - Una URL normal de post de LinkedIn que contenga activity-XXXXX o urn:li:...
 */
export function extractLinkedinEmbedUrl(rawInput = '') {
  const text = String(rawInput || '').trim();
  if (!text) return '';

  // 1. Buscar atributo src="..." dentro de un <iframe>
  const srcMatch = text.match(/src=["']([^"']+)["']/i);
  const candidate = srcMatch ? srcMatch[1].trim() : text;

  // 2. Si ya es una URL oficial de embed de LinkedIn
  if (/^https:\/\/(www\.)?linkedin\.com\/embed\/feed\/update\//i.test(candidate)) {
    return candidate;
  }

  // 3. Si pegaron un URN directo (urn:li:share:... / urn:li:activity:... / urn:li:ugcPost:...)
  const urnMatch = candidate.match(/urn:li:(share|activity|ugcPost):\d+/i);
  if (urnMatch) {
    return `https://www.linkedin.com/embed/feed/update/${urnMatch[0]}`;
  }

  // 4. Si pegaron la URL normal del post (ej. .../posts/...-activity-7278123456789012345-...)
  const activityMatch = candidate.match(/activity-(\d{15,25})/i);
  if (activityMatch) {
    return `https://www.linkedin.com/embed/feed/update/urn:li:activity:${activityMatch[1]}`;
  }

  return '';
}

export async function fetchLinkedinEmbeds() {
  try {
    const snap = await getDocs(collection(db, COLLECTION_NAME));
    const list = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((item) => item.embedUrl)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
    return list;
  } catch (err) {
    console.warn('No se pudieron cargar embeds de LinkedIn desde Firestore:', err?.message || err);
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    } catch {
      return [];
    }
  }
}

export async function createLinkedinEmbed({ title, embedUrl }) {
  const newItem = {
    platform: 'linkedin',
    title: (title || '').trim() || 'Publicación en LinkedIn',
    embedUrl,
    createdAt: new Date().toISOString()
  };

  try {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), newItem);
    return { id: docRef.id, ...newItem };
  } catch (err) {
    console.warn('Error guardando en Firestore, guardando localmente:', err?.message || err);
    const saved = { id: 'li_' + Date.now(), ...newItem };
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

export async function deleteLinkedinEmbed(id) {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  } catch {
    // ignore
  }

  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]').filter((i) => i.id !== id);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}
