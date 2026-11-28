import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ImagePlus, Lock, ScanFace, X } from 'lucide-react';
import Button from './Button';
import { loadFileImage } from '../lib/faces';

const NO_FACE =
  'We couldn’t find a face in that photo. Face the light, keep your whole face in the frame and try again.';

/**
 * Selfie sheet: intro -> camera or upload -> review -> scanning.
 * `search` is the object returned by useFaceSearch.
 */
export default function FindMeSheet({ open, onClose, search, onFinished }) {
  const [step, setStep] = useState('intro');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const { prepare } = search;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  // Each time the sheet opens: start loading the model in the background.
  useEffect(() => {
    if (!open) return undefined;
    setMsg('');
    setBusy(false);
    setStep(search.selfies.length ? 'review' : 'intro');
    prepare();
    return stopCamera;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Attach the camera stream once the video element exists.
  useEffect(() => {
    if (step === 'camera' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
    if (step !== 'camera') stopCamera();
  }, [step]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  // Scan finished while this sheet was showing progress.
  useEffect(() => {
    if (open && step === 'scanning' && !search.scanning && search.scanned) {
      onFinished?.();
      onClose();
    }
  }, [open, step, search.scanning, search.scanned, onFinished, onClose]);

  const close = () => {
    if (step === 'scanning') search.cancel();
    stopCamera();
    onClose();
  };

  const useSource = async (source) => {
    setBusy(true);
    setMsg('');
    try {
      const { multiple } = await search.addSelfie(source);
      if (multiple) setMsg('More than one face was in that photo, so we used the largest one.');
      setStep('review');
    } catch (err) {
      setMsg(err.message === 'no-face' ? NO_FACE : 'Face matching couldn’t start. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    setMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setMsg('This browser can’t open the camera here. Upload a selfie instead.');
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      setStep('camera');
    } catch {
      setMsg('Camera access is blocked. Allow it in your browser settings, or upload a selfie instead.');
    }
  };

  const snap = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    await useSource(c);
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await useSource(await loadFileImage(file));
    } catch {
      setBusy(false);
      setMsg('That file couldn’t be read as an image. Try a JPG or PNG.');
    }
  };

  const find = () => {
    setStep('scanning');
    search.runScan();
  };

  const pct = search.progress.total ? Math.round((search.progress.done / search.progress.total) * 100) : 0;
  const engineFailed = search.engine === 'error';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <button aria-label="Close" onClick={close} className="absolute inset-0 cursor-default bg-maroon/60" tabIndex={-1} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="findme-title"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-[32px] bg-cream p-6 shadow-lift sm:max-w-[500px] sm:rounded-[32px] sm:p-8"
          >
            <button onClick={close} aria-label="Close" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full text-wine hover:bg-wine/5">
              <X size={20} />
            </button>

            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />

            {step === 'intro' && (
              <div>
                <span className="grid h-14 w-14 place-items-center rounded-full bg-wine text-cream">
                  <ScanFace size={26} strokeWidth={1.6} />
                </span>
                <h2 id="findme-title" className="mt-6 text-4xl font-medium leading-none text-wine">Find your photos</h2>
                <p className="mt-3 text-ink/75">Take a selfie and we’ll show only the photos you’re in.</p>
                <p className="mt-4 flex items-start gap-2.5 rounded-2xl border border-wine/15 bg-ivory p-3.5 text-sm text-ink/70">
                  <Lock size={16} className="mt-0.5 shrink-0 text-burgundy" />
                  Your selfie stays on this device. It isn’t uploaded or saved, and it’s gone when you close this page.
                </p>
                <div className="mt-6 grid gap-3">
                  <Button size="lg" onClick={startCamera} disabled={busy || engineFailed}>
                    <Camera size={18} /> Use camera
                  </Button>
                  <Button size="lg" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy || engineFailed}>
                    <ImagePlus size={18} /> Upload a selfie
                  </Button>
                </div>
                {busy && <p className="mt-4 text-sm text-ink/60" aria-live="polite">Looking for your face…</p>}
                {!busy && search.engine === 'loading' && <p className="mt-4 text-sm text-ink/50">Getting the face model ready in the background…</p>}
              </div>
            )}

            {step === 'camera' && (
              <div>
                <h2 id="findme-title" className="text-3xl font-medium text-wine">Centre your face</h2>
                <div className="relative mt-5 aspect-[3/4] overflow-hidden rounded-[28px] bg-maroon sm:aspect-[4/3]">
                  <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
                  <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[68%] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-cream/70" />
                </div>
                <div className="mt-5 flex gap-3">
                  <Button variant="secondary" className="flex-1" onClick={() => setStep(search.selfies.length ? 'review' : 'intro')}>
                    Cancel
                  </Button>
                  <Button className="flex-1" onClick={snap} disabled={busy}>
                    {busy ? 'Checking…' : 'Take photo'}
                  </Button>
                </div>
              </div>
            )}

            {step === 'review' && (
              <div>
                <h2 id="findme-title" className="text-3xl font-medium text-wine">
                  {search.selfies.length > 1 ? 'Your selfies' : 'Is this you?'}
                </h2>
                <ul className="mt-5 flex flex-wrap gap-4">
                  {search.selfies.map((s) => (
                    <li key={s.id} className="relative">
                      <img src={s.preview} alt="Your selfie" className="h-24 w-24 rounded-full border-[3px] border-ivory object-cover shadow-soft" />
                      <button
                        onClick={() => search.removeSelfie(s.id)}
                        aria-label="Remove this selfie"
                        className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-wine text-cream shadow-soft"
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>

                {search.selfies.length < 3 && (
                  <div className="mt-5">
                    <p className="text-sm text-ink/60">
                      {search.selfies.length ? 'Add a different angle or lighting to catch more photos.' : 'Add a selfie to continue.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={startCamera} disabled={busy}>
                        <Camera size={16} /> Camera
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
                        <ImagePlus size={16} /> Upload
                      </Button>
                    </div>
                  </div>
                )}

                <Button size="lg" className="mt-7 w-full" onClick={find} disabled={busy || !search.selfies.length}>
                  <ScanFace size={18} /> Find my photos
                </Button>
              </div>
            )}

            {step === 'scanning' && (
              <div className="py-4">
                <h2 id="findme-title" className="text-3xl font-medium text-wine">Looking through the photos</h2>
                <p className="mt-3 text-ink/70" aria-live="polite">
                  {search.progress.total ? `Checking photo ${Math.min(search.progress.done + 1, search.progress.total)} of ${search.progress.total}` : 'Getting started…'}
                </p>
                <div className="mt-6 h-2 overflow-hidden rounded-full bg-wine/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <motion.div className="h-full rounded-full bg-wine" animate={{ width: `${pct}%` }} transition={{ duration: 0.3 }} />
                </div>
                <p className="mt-4 text-sm text-ink/55">This happens on your device, so the first search takes a little while. Later searches are quick.</p>
                <Button variant="secondary" className="mt-6" onClick={() => { search.cancel(); setStep('review'); }}>
                  Cancel
                </Button>
              </div>
            )}

            {(msg || engineFailed) && (
              <p role="alert" className="mt-5 text-sm text-burgundy">
                {engineFailed ? 'Face matching couldn’t load. Check your connection and reload the page.' : msg}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
