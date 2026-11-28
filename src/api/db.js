// Live data layer (Supabase). Same job as mockApi.js, but shared between devices.
// Tables and rules are in supabase/schema.sql. Everything the UI needs from the
// server goes through this file, so adding a column means: SQL, the two mappers
// below, then the UI.

import { getClient } from './supabase';

const BUCKET = 'photos';

/* ---------- row <-> app shape ---------- */

const toEvent = (r) => ({
  id: r.id,
  code: r.code,
  name: r.name,
  host: r.host,
  type: r.type,
  date: r.date,
  location: r.location,
  description: r.description ?? '',
  status: r.status,
  requireName: r.require_name,
  autoApprove: r.auto_approve,
  slideSeconds: r.slide_seconds,
  demo: r.demo,
});

const EVENT_COLUMNS = {
  id: 'id', code: 'code', name: 'name', host: 'host', type: 'type', date: 'date', location: 'location',
  description: 'description', status: 'status', requireName: 'require_name', autoApprove: 'auto_approve',
  slideSeconds: 'slide_seconds', demo: 'demo',
};

// Only known columns are sent, so extra form fields (such as the host's email) never reach the database.
const fromEvent = (e) =>
  Object.fromEntries(Object.entries(EVENT_COLUMNS).filter(([k]) => e[k] !== undefined).map(([k, col]) => [col, e[k]]));

const toPhoto = (r) => ({
  id: r.id,
  eventId: r.event_id,
  srcs: [r.url],
  path: r.path ?? null,
  guest: r.guest,
  status: r.status,
  featured: r.featured,
  createdAt: Date.parse(r.created_at),
});

const fromPhoto = (p) => ({
  id: p.id,
  event_id: p.eventId,
  url: p.srcs[0],
  path: p.path ?? null,
  guest: p.guest,
  status: p.status,
  featured: p.featured,
  created_at: new Date(p.createdAt).toISOString(),
});

const check = ({ error }) => {
  if (error) throw error;
};

/* ---------- events ---------- */

export async function listEvents() {
  const sb = await getClient();
  const { data, error } = await sb.from('events').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(toEvent);
}

export async function getEvent(id) {
  const sb = await getClient();
  const { data, error } = await sb.from('events').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toEvent(data) : null;
}

export async function insertEvent(event) {
  const sb = await getClient();
  check(await sb.from('events').insert(fromEvent(event)));
}

export async function updateEvent(id, patch) {
  const sb = await getClient();
  check(await sb.from('events').update(fromEvent(patch)).eq('id', id));
}

/* ---------- photos ---------- */

export async function listPhotos(eventId) {
  const sb = await getClient();
  const { data, error } = await sb.from('photos').select('*').eq('event_id', eventId).order('created_at', { ascending: false }).limit(2000);
  if (error) throw error;
  return data.map(toPhoto);
}

// Used by the events list for covers and counts.
export async function listAllPhotos() {
  const sb = await getClient();
  const { data, error } = await sb.from('photos').select('*').order('created_at', { ascending: false }).limit(3000);
  if (error) throw error;
  return data.map(toPhoto);
}

export async function insertPhotos(photos) {
  if (!photos.length) return;
  const sb = await getClient();
  check(await sb.from('photos').insert(photos.map(fromPhoto)));
}

export async function updatePhotos(ids, patch) {
  if (!ids.length) return;
  const sb = await getClient();
  check(await sb.from('photos').update(patch).in('id', ids));
}

export async function deletePhotos(photos) {
  if (!photos.length) return;
  const sb = await getClient();
  const paths = photos.map((p) => p.path).filter(Boolean);
  if (paths.length) await sb.storage.from(BUCKET).remove(paths); // a leftover file is harmless, so errors are ignored
  check(await sb.from('photos').delete().in('id', photos.map((p) => p.id)));
}

/* ---------- file upload ---------- */

function toBlob(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('That file could not be read as an image.'))), 'image/jpeg', 0.86);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be read as an image.'));
    };
    img.src = url;
  });
}

const fileId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Resizes the photo, uploads it to storage and returns its public address.
export async function uploadFile(file, onProgress, eventId) {
  const blob = await toBlob(file);
  const sb = await getClient();
  const path = `${eventId}/${fileId()}.jpg`;

  // the storage client reports no progress, so move the ring while we wait
  let p = 5;
  onProgress?.(p);
  const tick = setInterval(() => {
    p = Math.min(90, p + 6 + Math.random() * 10);
    onProgress?.(Math.round(p));
  }, 250);
  try {
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
  } finally {
    clearInterval(tick);
  }
  onProgress?.(100);
  const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
  return { srcs: [data.publicUrl], path };
}

/* ---------- live updates ---------- */

function subscribe(table, filter, handler) {
  let channel = null;
  let closed = false;
  getClient()
    .then((sb) => {
      if (closed) return;
      channel = sb
        .channel(`${table}-${filter ?? 'all'}-${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, handler)
        .subscribe();
    })
    .catch(() => {});
  return () => {
    closed = true;
    if (channel) getClient().then((sb) => sb.removeChannel(channel)).catch(() => {});
  };
}

export const subscribeEvents = (handler) => subscribe('events', null, handler);
export const subscribePhotos = (eventId, handler) => subscribe('photos', `event_id=eq.${eventId}`, handler);
