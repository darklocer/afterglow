import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FlipHorizontal2, RotateCcw, RotateCw, Share2, Undo2 } from 'lucide-react';
import Button from '../components/Button';
import NotFound from './NotFound';
import { useEvent } from '../store/EventStore';
import { loadImage, toCanvas } from '../lib/faces';
import { CONTROLS, DEFAULTS, PRESETS, canReadPixels, renderEdit } from '../lib/imageEdit';

const PREVIEW_MAX = 1000;
const EXPORT_MAX = 2400;

const sameValues = (p, values) => CONTROLS.every((c) => (p[c.key] ?? 0) === (values[c.key] ?? 0));

export default function Editor() {
  const { eventId, photoId } = useParams();
  const { event, photos } = useEvent(eventId);
  const photo = useMemo(() => photos.find((p) => p.id === photoId), [photos, photoId]);

  const [params, setParams] = useState(DEFAULTS);
  const [peek, setPeek] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | error | locked
  const canvasRef = useRef(null);
  const originalRef = useRef(null); // full image
  const previewRef = useRef(null); // downscaled copy used while dragging sliders
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.canShare);
  }, []);

  useEffect(() => {
    if (!photo) return undefined;
    let cancelled = false;
    setStatus('loading');
    loadImage(photo.srcs)
      .then((img) => {
        if (cancelled) return;
        if (!canReadPixels(img)) {
          setStatus('locked');
          return;
        }
        originalRef.current = img;
        previewRef.current = toCanvas(img, PREVIEW_MAX);
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => {
      cancelled = true;
    };
  }, [photo]);

  // redraw the preview whenever a setting changes
  useEffect(() => {
    if (status !== 'ready' || !canvasRef.current) return undefined;
    const id = requestAnimationFrame(() => renderEdit(previewRef.current, peek ? DEFAULTS : params, canvasRef.current));
    return () => cancelAnimationFrame(id);
  }, [params, peek, status]);

  if (!event || !photo) return <NotFound what="photo" />;

  const set = (key, value) => setParams((p) => ({ ...p, [key]: value }));
  const changed = JSON.stringify(params) !== JSON.stringify(DEFAULTS);

  const exportBlob = () =>
    new Promise((resolve) => {
      const source = toCanvas(originalRef.current, EXPORT_MAX);
      const out = document.createElement('canvas');
      renderEdit(source, params, out);
      out.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
    });

  const download = async () => {
    const blob = await exportBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.id}-edited-${photo.id}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const share = async () => {
    const blob = await exportBlob();
    const file = new File([blob], `${event.id}-edited.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    } catch {
      /* the guest closed the share sheet */
    }
  };

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-wine/10">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4 sm:px-8">
          <Link to={`/events/${event.id}/gallery`} className="inline-flex items-center gap-2 text-sm text-ink/70 hover:text-wine">
            <ArrowLeft size={16} /> Back to gallery
          </Link>
          <p className="font-display text-xl font-medium text-wine">Edit photo</p>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1180px] gap-8 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-[1fr_360px]">
        {/* picture */}
        <div>
          <div className="relative grid min-h-[320px] place-items-center overflow-hidden rounded-[28px] bg-maroon p-3 sm:p-5">
            {status === 'ready' && (
              <canvas ref={canvasRef} className="max-h-[70vh] max-w-full rounded-xl object-contain" aria-label="Photo preview" />
            )}
            {status === 'loading' && <p className="text-cream/70">Loading photo…</p>}
            {status === 'error' && <p className="max-w-sm px-4 text-center text-cream/80">This photo couldn’t be loaded for editing.</p>}
            {status === 'locked' && (
              <p className="max-w-sm px-4 text-center text-cream/80">
                This sample photo comes from an outside image site that doesn’t allow editing. Photos your guests upload can be edited.
              </p>
            )}
          </div>
          {status === 'ready' && (
            <p className="mt-3 text-sm text-ink/55">Press and hold “Compare” to see the original.</p>
          )}
        </div>

        {/* controls */}
        <aside className={`space-y-7 ${status === 'ready' ? '' : 'pointer-events-none opacity-45'}`} aria-label="Editing controls">
          <section aria-label="Looks">
            <h2 className="font-display text-2xl font-medium text-wine">Looks</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((pr) => {
                const active = sameValues(params, pr.values);
                return (
                  <button
                    key={pr.id}
                    aria-pressed={active}
                    onClick={() => setParams((p) => ({ ...p, ...Object.fromEntries(CONTROLS.map((c) => [c.key, 0])), ...pr.values }))}
                    className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                      active ? 'border-wine bg-wine text-cream' : 'border-wine/25 text-wine hover:border-wine hover:bg-wine/5'
                    }`}
                  >
                    {pr.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-label="Adjustments">
            <h2 className="font-display text-2xl font-medium text-wine">Adjust</h2>
            <div className="mt-3 space-y-4">
              {CONTROLS.map((c) => (
                <div key={c.key}>
                  <div className="flex items-baseline justify-between text-sm">
                    <label htmlFor={`adj-${c.key}`} className="text-ink/80">{c.label}</label>
                    <span className="tabular-nums text-ink/55">
                      {params[c.key]}
                      {c.unit ?? ''}
                    </span>
                  </div>
                  <input
                    id={`adj-${c.key}`}
                    type="range"
                    min={c.min}
                    max={c.max}
                    step={1}
                    value={params[c.key]}
                    onChange={(e) => set(c.key, Number(e.target.value))}
                    onDoubleClick={() => set(c.key, 0)}
                    className="mt-1 w-full accent-wine"
                  />
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Orientation" className="flex flex-wrap gap-2">
            <button
              onClick={() => set('rotate', (params.rotate + 270) % 360)}
              className="inline-flex items-center gap-2 rounded-full border border-wine/25 px-4 py-2 text-sm text-wine hover:border-wine hover:bg-wine/5"
            >
              <RotateCcw size={16} /> Rotate left
            </button>
            <button
              onClick={() => set('rotate', (params.rotate + 90) % 360)}
              className="inline-flex items-center gap-2 rounded-full border border-wine/25 px-4 py-2 text-sm text-wine hover:border-wine hover:bg-wine/5"
            >
              <RotateCw size={16} /> Rotate right
            </button>
            <button
              aria-pressed={params.flip}
              onClick={() => set('flip', !params.flip)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm ${
                params.flip ? 'border-wine bg-wine text-cream' : 'border-wine/25 text-wine hover:border-wine hover:bg-wine/5'
              }`}
            >
              <FlipHorizontal2 size={16} /> Flip
            </button>
          </section>

          <div className="flex flex-wrap items-center gap-3 border-t border-wine/10 pt-6">
            <Button onClick={download}>
              <Download size={18} /> Download
            </Button>
            {canShare && (
              <Button variant="secondary" onClick={share}>
                <Share2 size={18} /> Share
              </Button>
            )}
            <button
              onPointerDown={() => setPeek(true)}
              onPointerUp={() => setPeek(false)}
              onPointerLeave={() => setPeek(false)}
              onPointerCancel={() => setPeek(false)}
              className="rounded-full border border-wine/25 px-4 py-2 text-sm text-wine hover:border-wine hover:bg-wine/5"
            >
              Compare
            </button>
            <button
              onClick={() => setParams(DEFAULTS)}
              disabled={!changed}
              className="inline-flex items-center gap-1.5 text-sm text-ink/60 underline decoration-wine/25 underline-offset-4 hover:text-wine disabled:opacity-40"
            >
              <Undo2 size={14} /> Reset
            </button>
          </div>
          <p className="text-sm text-ink/55">Edits happen on your device and download as a new image. The original photo in the event stays unchanged.</p>
        </aside>
      </main>
    </div>
  );
}
