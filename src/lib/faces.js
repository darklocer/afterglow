// Face matching engine. Runs entirely in the browser (TensorFlow.js through
// face-api). Nothing is uploaded: the selfie and the photos are processed on
// the guest's own device, and the library is loaded only when it's needed.
//
// To move this server-side later, keep the same three exports the UI uses:
//   detectFaces(canvas)           -> [{ box, score, descriptor }]
//   scanPhotos(photos, options)   -> Map(photoId -> { faces: [descriptor], error? })
//   matchPhotos(selfies, scanned) -> Map(photoId -> best distance)

let enginePromise = null;

export function loadEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      const tf = faceapi.tf;
      let ok = false;
      try {
        ok = await tf.setBackend('webgl');
      } catch {
        ok = false;
      }
      if (!ok) await tf.setBackend('cpu');
      await tf.ready();
      const url = `${import.meta.env.BASE_URL}models`;
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(url),
        faceapi.nets.faceLandmark68Net.loadFromUri(url),
        faceapi.nets.faceRecognitionNet.loadFromUri(url),
      ]);
      return faceapi;
    })().catch((err) => {
      enginePromise = null; // allow a retry after a network failure
      throw err;
    });
  }
  return enginePromise;
}

export async function detectFaces(input, { inputSize = 608, minScore = 0.4 } = {}) {
  const faceapi = await loadEngine();
  const options = new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: minScore });
  const found = await faceapi.detectAllFaces(input, options).withFaceLandmarks().withFaceDescriptors();
  return found.map((f) => ({
    box: f.detection.box,
    score: f.detection.score,
    descriptor: Array.from(f.descriptor),
  }));
}

/* ---------- image helpers ---------- */

// Try each source in order. crossOrigin lets us read pixels from hosts that allow it.
export function loadImage(srcs) {
  const list = (Array.isArray(srcs) ? srcs : [srcs]).filter(Boolean);
  return new Promise((resolve, reject) => {
    let i = 0;
    const next = () => {
      if (i >= list.length) return reject(new Error('unreadable'));
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        i += 1;
        next();
      };
      img.src = list[i];
    };
    next();
  });
}

export function loadFileImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve(img);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad-image'));
    };
    img.src = url;
  });
}

// Draw any image/video/canvas into a canvas no larger than `max` px on its long side.
export function toCanvas(source, max = 1280) {
  const w = source.naturalWidth || source.videoWidth || source.width;
  const h = source.naturalHeight || source.videoHeight || source.height;
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Square crop around a face, for the little "you" avatar.
export function faceThumb(canvas, box, size = 160) {
  const side = Math.min(Math.max(box.width, box.height) * 1.7, canvas.width, canvas.height);
  const sx = Math.min(Math.max(0, box.x + box.width / 2 - side / 2), canvas.width - side);
  const sy = Math.min(Math.max(0, box.y + box.height / 2 - side / 2), canvas.height - side);
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  out.getContext('2d').drawImage(canvas, sx, sy, side, side, 0, 0, size, size);
  return out.toDataURL('image/jpeg', 0.82);
}

/* ---------- scanning the event's photos ---------- */

const STORE_KEY = 'afterglow:faces:v1';
const MIN_FACE_PX = 32; // ignore faces too small to identify reliably
const memory = new Map();
let hydrated = false;

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
    Object.entries(raw).forEach(([id, faces]) => memory.set(id, { faces }));
  } catch {
    /* no cache yet */
  }
}

function persist() {
  try {
    const out = {};
    memory.forEach((entry, id) => {
      out[id] = entry.faces.map((d) => d.map((n) => Math.round(n * 10000) / 10000));
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(out));
  } catch {
    /* storage full or blocked: scanning still works, it just isn't remembered */
  }
}

/**
 * Finds the faces in every photo. Photos scanned before are served from the
 * cache, so searching again (or after new photos arrive) only does new work.
 */
export async function scanPhotos(photos, { onProgress, signal } = {}) {
  hydrate();
  const results = new Map();
  for (let i = 0; i < photos.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const photo = photos[i];
    let entry = memory.get(photo.id);
    if (!entry) {
      try {
        const img = await loadImage(photo.srcs);
        const canvas = toCanvas(img, 1280);
        // A low score threshold catches the small faces in group shots. Stray detections
        // are harmless: they almost never come close enough to a selfie to match.
        const faces = await detectFaces(canvas, { inputSize: 608, minScore: 0.25 });
        entry = { faces: faces.filter((f) => f.box.width >= MIN_FACE_PX).map((f) => f.descriptor) };
        memory.set(photo.id, entry);
      } catch {
        entry = { faces: [], error: true }; // not cached, so a later search retries it
      }
    }
    results.set(photo.id, entry);
    onProgress?.(i + 1, photos.length);
    await new Promise((r) => setTimeout(r, 0)); // let the page paint between photos
  }
  persist();
  return results;
}

/* ---------- matching ---------- */

// Lower distance = more alike. 0.6 is the library's usual cut-off; stricter is safer.
export const STRICTNESS = {
  strict: { label: 'Strict', threshold: 0.45 },
  balanced: { label: 'Balanced', threshold: 0.52 },
  loose: { label: 'Loose', threshold: 0.6 },
};

export function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function matchPhotos(selfieDescriptors, scanned, threshold) {
  const matches = new Map();
  scanned.forEach((entry, id) => {
    let best = Infinity;
    for (const face of entry.faces) {
      for (const selfie of selfieDescriptors) best = Math.min(best, distance(face, selfie));
    }
    if (best <= threshold) matches.set(id, best);
  });
  return matches;
}
