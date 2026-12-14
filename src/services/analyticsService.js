import { collection, addDoc, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { logEvent } from 'firebase/analytics';
import { db, analytics } from '../firebase';

const COLLECTION_NAME = 'site_analytics_events';
const LOCAL_KEY = 'consultio_analytics_events';

function getSessionId() {
  try {
    let sid = sessionStorage.getItem('consultio_sid');
    if (!sid) {
      sid = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      sessionStorage.setItem('consultio_sid', sid);
    }
    return sid;
  } catch {
    return 'sess_' + Date.now();
  }
}

function getVisitorId() {
  try {
    let vid = localStorage.getItem('consultio_vid');
    if (!vid) {
      vid = 'vis_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
      localStorage.setItem('consultio_vid', vid);
    }
    return vid;
  } catch {
    return 'vis_' + Date.now();
  }
}

function detectDevice() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/tablet|ipad|playbook|silk/i.test(ua)) return 'tablet';
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function parseTrafficSource(search = '') {
  try {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const utmSource = params.get('utm_source');
    const utmMedium = params.get('utm_medium');
    const utmCampaign = params.get('utm_campaign');

    if (utmSource) {
      return {
        source: utmSource.toLowerCase(),
        medium: (utmMedium || 'utm').toLowerCase(),
        campaign: utmCampaign || ''
      };
    }

    const ref = typeof document !== 'undefined' ? document.referrer : '';
    if (!ref) {
      return { source: 'directo', medium: 'directo', campaign: '' };
    }

    const refLower = ref.toLowerCase();
    if (refLower.includes(window.location.hostname)) {
      return { source: 'interno', medium: 'navegacion', campaign: '' };
    }
    if (refLower.includes('instagram.com') || refLower.includes('l.instagram.com')) {
      return { source: 'instagram', medium: 'social', campaign: '' };
    }
    if (refLower.includes('linkedin.com') || refLower.includes('lnkd.in')) {
      return { source: 'linkedin', medium: 'social', campaign: '' };
    }
    if (refLower.includes('facebook.com') || refLower.includes('fb.com') || refLower.includes('l.facebook.com')) {
      return { source: 'facebook', medium: 'social', campaign: '' };
    }
    if (refLower.includes('t.co') || refLower.includes('twitter.com') || refLower.includes('x.com')) {
      return { source: 'x / twitter', medium: 'social', campaign: '' };
    }
    if (refLower.includes('wa.me') || refLower.includes('whatsapp.com')) {
      return { source: 'whatsapp', medium: 'mensajeria', campaign: '' };
    }
    if (refLower.includes('google.')) {
      return { source: 'google', medium: 'organico', campaign: '' };
    }

    try {
      const host = new URL(ref).hostname.replace(/^www\./, '');
      return { source: host, medium: 'referido', campaign: '' };
    } catch {
      return { source: 'otro', medium: 'referido', campaign: '' };
    }
  } catch {
    return { source: 'directo', medium: 'directo', campaign: '' };
  }
}

function saveLocalEvent(eventObj) {
  try {
    const existing = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    existing.unshift(eventObj);
    // Keep up to 1000 local events as cache
    localStorage.setItem(LOCAL_KEY, JSON.stringify(existing.slice(0, 1000)));
  } catch {
    // ignore storage quota errors
  }
}

async function persistEvent(eventObj) {
  saveLocalEvent(eventObj);
  try {
    await addDoc(collection(db, COLLECTION_NAME), eventObj);
  } catch (err) {
    console.warn('No se pudo registrar evento en Firestore:', err?.message || err);
  }
}

export async function trackPageView(pathname, search = '') {
  // No contaminar métricas públicas con navegación interna del panel admin o login
  if (!pathname || pathname.startsWith('/admin') || pathname.startsWith('/login')) {
    return;
  }

  const now = new Date();
  const { source, medium, campaign } = parseTrafficSource(search);
  const eventObj = {
    type: 'page_view',
    path: pathname,
    source,
    medium,
    campaign,
    device: detectDevice(),
    sessionId: getSessionId(),
    visitorId: getVisitorId(),
    date: now.toISOString().slice(0, 10),
    timestamp: now.toISOString()
  };

  try {
    if (analytics) {
      logEvent(analytics, 'page_view', {
        page_path: pathname,
        traffic_source: source
      });
    }
  } catch {
    // ignore GA4 block
  }

  await persistEvent(eventObj);
}

export async function trackResourceDownload(report, actionType = 'download') {
  const now = new Date();
  const { source, medium, campaign } = parseTrafficSource(
    typeof window !== 'undefined' ? window.location.search : ''
  );

  const eventObj = {
    type: 'resource_download',
    action: actionType, // 'download' | 'preview'
    reportId: report.id,
    reportTitle: report.title,
    fileName: report.downloadName || report.fileName || report.title,
    category: report.category || 'Informe',
    path: typeof window !== 'undefined' ? window.location.pathname : '/informes',
    source,
    medium,
    campaign,
    device: detectDevice(),
    sessionId: getSessionId(),
    visitorId: getVisitorId(),
    date: now.toISOString().slice(0, 10),
    timestamp: now.toISOString()
  };

  try {
    if (analytics) {
      logEvent(analytics, 'file_download', {
        file_name: eventObj.fileName,
        content_type: 'application/pdf',
        item_id: report.id,
        item_name: report.title
      });
    }
  } catch {
    // ignore GA4 block
  }

  await persistEvent(eventObj);
}

export async function fetchAnalyticsEvents() {
  try {
    const q = query(collection(db, COLLECTION_NAME), orderBy('timestamp', 'desc'), limit(2500));
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (list.length > 0) {
      return list;
    }
  } catch (err) {
    console.warn('Error consultando analíticas en Firestore, intentando sin orden o cache local:', err?.message || err);
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      if (list.length > 0) return list;
    } catch {
      // fallback to localStorage below
    }
  }

  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
  } catch {
    return [];
  }
}

