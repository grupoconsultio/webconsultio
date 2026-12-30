import { collection, getDocs, addDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

const COLLECTION_NAME = 'social_posts';
const LOCAL_KEY = 'consultio_social_posts';
const DELETED_KEY = 'consultio_deleted_social_posts';

export const INSTAGRAM_URL = 'https://www.instagram.com/grupoconsultio?igsh=MTF0OGQ4a2lxc3FwZw==';
export const LINKEDIN_URL = 'https://www.linkedin.com/company/grupo-consultio/';

export const INITIAL_SOCIAL_POSTS = [
  {
    id: 'social-ia-2026',
    platform: 'linkedin',
    title: 'Inteligencia Artificial y Opinión Pública en Argentina',
    caption:
      'Publicamos los resultados de nuestro estudio nacional sobre adopción de IA generativa, niveles de confianza ciudadana y su impacto en la conversación pública. Descargá el informe completo en nuestra web.',
    postUrl: LINKEDIN_URL,
    imageUrl: '/brand/fondo-1.png',
    date: 'Diciembre 2026',
    tag: 'Nuevo Informe',
    createdAt: '2026-12-15T12:00:00.000Z'
  },
  {
    id: 'social-papa-2026',
    platform: 'instagram',
    title: 'Expectativas ante la visita de León XIV',
    caption:
      '¿Cómo perciben los argentinos el impacto social, económico y simbólico de la eventual visita papal? Repasamos los principales hallazgos de nuestro relevamiento nacional.',
    postUrl: INSTAGRAM_URL,
    imageUrl: '/brand/fondo-2.png',
    date: 'Octubre 2026',
    tag: 'Opinión Pública',
    createdAt: '2026-10-20T12:00:00.000Z'
  },
  {
    id: 'social-sistemas-2026',
    platform: 'linkedin',
    title: 'Tableros de control y sistemas a medida para gestión',
    caption:
      'Decidir sin datos es adivinar. Diseñamos observatorios territoriales, sistemas de gestión y tableros en tiempo real para gobiernos locales y organizaciones privadas.',
    postUrl: LINKEDIN_URL,
    imageUrl: '/brand/fondo-7.png',
    date: 'Noviembre 2026',
    tag: 'Tecnología & Datos',
    createdAt: '2026-11-18T12:00:00.000Z'
  }
];

function getDeletedIds() {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY) || '[]');
  } catch {
    return [];
  }
}

export async function fetchSocialPosts() {
  const deletedIds = getDeletedIds();
  let remoteList = [];

  try {
    const snap = await getDocs(collection(db, COLLECTION_NAME));
    remoteList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('No se pudieron cargar posteos sociales desde Firestore:', err?.message || err);
    try {
      remoteList = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    } catch {
      remoteList = [];
    }
  }

  const mergedMap = new Map();
  INITIAL_SOCIAL_POSTS.forEach((item) => {
    if (!deletedIds.includes(item.id)) {
      mergedMap.set(item.id, item);
    }
  });
  remoteList.forEach((item) => {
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

export async function uploadSocialMedia(file) {
  if (!file) return null;
  const isVideo = (file.type || '').startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name || '');
  const mediaType = isVideo ? 'video' : 'image';

  try {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageRef = ref(storage, `social_posts/${Date.now()}_${cleanName}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    return { url, type: mediaType };
  } catch (err) {
    console.warn('Fallo subida a Firebase Storage, intentando /api/upload:', err?.message || err);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folderId', 'social_posts');
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    if (!res.ok) throw new Error('No se pudo subir el archivo multimedia.');
    const data = await res.json();
    return { url: data.url || data.fileUrl, type: mediaType };
  }
}

export async function uploadSocialImage(file) {
  const res = await uploadSocialMedia(file);
  return res ? res.url : '';
}

export function normalizePostMedia(post) {
  if (Array.isArray(post?.media) && post.media.length > 0) {
    return post.media.filter((m) => m && m.url);
  }
  if (post?.imageUrl) {
    return [{ url: post.imageUrl, type: 'image' }];
  }
  return [];
}

export async function createSocialPost(postData) {
  const newPost = {
    ...postData,
    createdAt: new Date().toISOString()
  };

  try {
    const docRef = await addDoc(collection(db, COLLECTION_NAME), newPost);
    return { id: docRef.id, ...newPost };
  } catch (err) {
    console.warn('No se pudo guardar en Firestore, guardando localmente:', err?.message || err);
    const saved = { id: 'social_' + Date.now(), ...newPost };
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

export async function updateSocialPost(id, postData) {
  try {
    await setDoc(doc(db, COLLECTION_NAME, id), postData, { merge: true });
  } catch (err) {
    console.warn('Error actualizando posteo en Firestore:', err?.message || err);
  }
}

export async function deleteSocialPost(id) {
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, id));
  } catch {
    // ignore if static or offline
  }

  try {
    const deleted = getDeletedIds();
    if (!deleted.includes(id)) {
      deleted.push(id);
      localStorage.setItem(DELETED_KEY, JSON.stringify(deleted));
    }
    const existing = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]').filter((p) => p.id !== id);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

