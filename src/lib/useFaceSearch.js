import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STRICTNESS, detectFaces, faceThumb, loadEngine, matchPhotos, scanPhotos, toCanvas } from './faces';

const MAX_SELFIES = 3;
const uid = () => Math.random().toString(36).slice(2, 9);

/**
 * All state for "find my photos". Selfies live only in memory: they are never
 * written to storage or sent anywhere, and disappear when the page closes.
 */
export function useFaceSearch(photos) {
  const [engine, setEngine] = useState('idle'); // idle | loading | ready | error
  const [selfies, setSelfies] = useState([]);
  const [scanned, setScanned] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [strictness, setStrictness] = useState('balanced');

  const abortRef = useRef(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const lastAuto = useRef('');

  const prepare = useCallback(async () => {
    setEngine('loading');
    try {
      await loadEngine();
      setEngine('ready');
      return true;
    } catch {
      setEngine('error');
      return false;
    }
  }, []);

  const addSelfie = useCallback(async (source) => {
    await loadEngine();
    const canvas = toCanvas(source, 1024);
    const faces = await detectFaces(canvas, { inputSize: 416, minScore: 0.5 });
    if (!faces.length) throw new Error('no-face');
    const main = faces.reduce((a, b) => (a.box.width * a.box.height >= b.box.width * b.box.height ? a : b));
    const selfie = { id: uid(), preview: faceThumb(canvas, main.box), descriptor: main.descriptor };
    setSelfies((prev) => [...prev, selfie].slice(-MAX_SELFIES));
    return { multiple: faces.length > 1 };
  }, []);

  const removeSelfie = useCallback((id) => setSelfies((prev) => prev.filter((s) => s.id !== id)), []);

  const runScan = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setScanning(true);
    try {
      await loadEngine();
      const results = await scanPhotos(photosRef.current, {
        signal: ctrl.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (!ctrl.signal.aborted) setScanned(results);
    } catch {
      /* cancelled or failed: the previous results stay on screen */
    } finally {
      if (abortRef.current === ctrl) setScanning(false);
    }
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setScanning(false);
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setScanning(false);
    setSelfies([]);
    setScanned(null);
    lastAuto.current = '';
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Photos approved after the search are checked automatically (once per batch).
  useEffect(() => {
    if (!scanned || scanning || !selfies.length) return;
    const fresh = photos.filter((p) => !scanned.has(p.id)).map((p) => p.id).join(',');
    if (fresh && fresh !== lastAuto.current) {
      lastAuto.current = fresh;
      runScan();
    }
  }, [photos, scanned, scanning, selfies.length, runScan]);

  const matches = useMemo(() => {
    if (!scanned || !selfies.length) return null;
    return matchPhotos(
      selfies.map((s) => s.descriptor),
      scanned,
      STRICTNESS[strictness].threshold,
    );
  }, [scanned, selfies, strictness]);

  const unreadable = useMemo(
    () => (scanned ? photos.filter((p) => scanned.get(p.id)?.error).length : 0),
    [scanned, photos],
  );

  return {
    engine,
    prepare,
    selfies,
    addSelfie,
    removeSelfie,
    scanned,
    scanning,
    progress,
    runScan,
    cancel,
    reset,
    strictness,
    setStrictness,
    matches,
    unreadable,
  };
}
