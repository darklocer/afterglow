import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, Share2 } from 'lucide-react';
import Photo from '../components/Photo';
import Button from '../components/Button';
import NotFound from './NotFound';
import { useEvent } from '../store/EventStore';
import { loadImage } from '../lib/faces';
import { BACKGROUNDS, FORMATS, LAYOUTS, MAX_PHOTOS, drawCollage } from '../lib/collage';

const chip = (active) =>
  `rounded-full border px-4 py-2 text-sm transition-colors ${
    active ? 'border-wine bg-wine text-cream' : 'border-wine/25 text-wine hover:border-wine hover:bg-wine/5'
  }`;

export default function Collage() {
  const { eventId } = useParams();
  const { state } = useLocation();
  const { event, photos } = useEvent(eventId);
  const approved = useMemo(() => photos.filter((p) => p.status === 'approved'), [photos]);

  // ids of photos the guest's face search found, passed from the gallery
  const mineIds = useMemo(() => (Array.isArray(state?.mineIds) ? new Set(state.mineIds) : null), [state]);
  const [source, setSource] = useState(mineIds && mineIds.size ? 'mine' : 'all');
  const pool = source === 'mine' && mineIds ? approved.filter((p) => mineIds.has(p.id)) : approved;

  const [selected, setSelected] = useState([]); // photo ids, in pick order
  const [formatId, setFormatId] = useState('story');
  const [layoutIdx, setLayoutIdx] = useState(0);
  const [gap, setGap] = useState(16);
  const [radius, setRadius] = useState(24);
  const [bg, setBg] = useState(BACKGROUNDS[0].color);
  const [caption, setCaption] = useState('');
  const [safe, setSafe] = useState(true);
  const [loaded, setLoaded] = useState({}); // id -> image | null
  const [canShare, setCanShare] = useState(false);
  const canvasRef = useRef(null);
  const requested = useRef(new Set());

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.canShare);
  }, []);

  // start with the event name as the caption
  useEffect(() => {
    if (event) setCaption((c) => c || event.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id]);

  const format = FORMATS.find((f) => f.id === formatId);
  const layouts = LAYOUTS[selected.length] ?? [];
  const layout = layouts[Math.min(layoutIdx, Math.max(0, layouts.length - 1))];

  // load each chosen photo once
  useEffect(() => {
    selected.forEach((id) => {
      if (requested.current.has(id)) return;
      requested.current.add(id);
      const p = photos.find((x) => x.id === id);
      if (!p) return;
      loadImage(p.srcs)
        .then((img) => setLoaded((l) => ({ ...l, [id]: img })))
        .catch(() => setLoaded((l) => ({ ...l, [id]: null })));
    });
  }, [selected, photos]);

  const pending = selected.some((id) => !(id in loaded));
  const failed = selected.filter((id) => id in loaded && loaded[id] === null).length;

  // redraw when anything changes
  useEffect(() => {
    if (!layout || !canvasRef.current || pending) return undefined;
    let cancelled = false;
    (async () => {
      try {
        await document.fonts?.load('600 64px "Cormorant Garamond"');
      } catch {
        /* the fallback serif is used */
      }
      if (cancelled || !canvasRef.current) return;
      drawCollage(canvasRef.current, selected.map((id) => loaded[id] ?? null), { format, layout, gap, radius, bg, caption: caption.trim(), safe });
    })();
    return () => {
      cancelled = true;
    };
  }, [selected, loaded, layout, format, gap, radius, bg, caption, safe, pending]);

  if (!event) return <NotFound what="event" />;

  const toggle = (id) =>
    setSelected((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      if (s.length >= MAX_PHOTOS) return s;
      return [...s, id];
    });

  const toBlob = () => new Promise((resolve) => canvasRef.current.toBlob((b) => resolve(b), 'image/jpeg', 0.92));
  const download = async () => {
    const blob = await toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.id}-${format.id}-collage.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const share = async () => {
    const blob = await toBlob();
    const file = new File([blob], `${event.id}-collage.jpg`, { type: 'image/jpeg' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    } catch {
      /* the guest closed the share sheet */
    }
  };

  const ready = !!layout && !pending && failed < selected.length;

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-wine/10">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4 sm:px-8">
          <Link to={`/events/${event.id}/gallery`} className="inline-flex items-center gap-2 text-sm text-ink/70 hover:text-wine">
            <ArrowLeft size={16} /> Back to gallery
          </Link>
          <p className="font-display text-xl font-medium text-wine">Collage maker</p>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-5 pb-24 pt-8 sm:px-8">
        <h1 className="text-[clamp(2rem,5vw,3.2rem)] font-medium leading-[1] text-wine">Make a collage</h1>
        <p className="mt-3 max-w-xl text-ink/65">Pick up to {MAX_PHOTOS} photos, choose where you’ll post it, and download.</p>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
          {/* left: preview + picker */}
          <div className="space-y-8">
            <div className="grid min-h-[300px] place-items-center rounded-[28px] bg-maroon/95 p-4 sm:p-6">
              {selected.length === 0 ? (
                <p className="max-w-xs text-center text-cream/75">Choose photos below and your collage appears here.</p>
              ) : pending ? (
                <p className="text-cream/75">Preparing…</p>
              ) : (
                <canvas
                  ref={canvasRef}
                  aria-label="Collage preview"
                  className="max-h-[68vh] max-w-full rounded-xl shadow-lift"
                />
              )}
            </div>
            {failed > 0 && (
              <p role="status" className="text-sm text-burgundy">
                {failed} photo{failed === 1 ? '' : 's'} couldn’t be loaded and {failed === 1 ? 'shows' : 'show'} as grey. Sample photos from outside sites can be blocked; photos guests upload always work.
              </p>
            )}

            <section aria-label="Choose photos">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-medium text-wine">
                  Photos <span className="text-base text-ink/50">{selected.length} of {MAX_PHOTOS} chosen</span>
                </h2>
                {mineIds && mineIds.size > 0 && (
                  <div role="tablist" aria-label="Photo source" className="flex gap-1 rounded-full border border-wine/15 bg-ivory p-1">
                    {[['mine', 'My photos'], ['all', 'Everyone’s']].map(([id, label]) => (
                      <button
                        key={id}
                        role="tab"
                        aria-selected={source === id}
                        onClick={() => setSource(id)}
                        className={`rounded-full px-4 py-1.5 text-sm ${source === id ? 'bg-wine text-cream' : 'text-ink/70 hover:text-wine'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {pool.length === 0 ? (
                <p className="mt-4 rounded-[24px] border border-dashed border-wine/25 px-6 py-12 text-center text-ink/65">
                  No approved photos yet. They appear here once the host approves them.
                </p>
              ) : (
                <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                  {pool.map((p) => {
                    const order = selected.indexOf(p.id);
                    const on = order !== -1;
                    return (
                      <li key={p.id} className="relative aspect-square overflow-hidden rounded-2xl bg-ivory">
                        <Photo srcs={p.srcs} seed={p.id} alt="" className="h-full w-full" />
                        <button
                          onClick={() => toggle(p.id)}
                          aria-pressed={on}
                          aria-label={`${on ? 'Remove' : 'Add'} photo${p.guest ? ` from ${p.guest}` : ''}`}
                          className={`absolute inset-0 rounded-2xl transition-all ${on ? 'ring-4 ring-inset ring-gold' : 'hover:bg-maroon/10'}`}
                        />
                        {on && (
                          <span className="pointer-events-none absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-wine text-xs font-medium text-cream">
                            {order + 1}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* right: options */}
          <aside className="space-y-7" aria-label="Collage options">
            <section aria-label="Where will you post it?">
              <h2 className="font-display text-2xl font-medium text-wine">Where will you post it?</h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    aria-pressed={formatId === f.id}
                    onClick={() => setFormatId(f.id)}
                    className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                      formatId === f.id ? 'border-wine bg-wine text-cream' : 'border-wine/20 hover:border-wine hover:bg-wine/5'
                    }`}
                  >
                    <span className="block font-medium">{f.label}</span>
                    <span className={`block text-xs ${formatId === f.id ? 'text-cream/70' : 'text-ink/55'}`}>{f.sub}</span>
                  </button>
                ))}
              </div>
              {format.safe && (
                <label className="mt-3 flex items-center gap-2 text-sm text-ink/70">
                  <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} className="h-4 w-4 accent-wine" />
                  Keep clear of story buttons at the top and bottom
                </label>
              )}
            </section>

            <section aria-label="Layout">
              <h2 className="font-display text-2xl font-medium text-wine">Layout</h2>
              {layouts.length === 0 ? (
                <p className="mt-2 text-sm text-ink/60">Choose at least one photo to see layouts.</p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {layouts.map((l, i) => (
                    <button key={l.id} aria-pressed={layout?.id === l.id} onClick={() => setLayoutIdx(i)} className={chip(layout?.id === l.id)}>
                      {l.label}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section aria-label="Style" className="space-y-4">
              <h2 className="font-display text-2xl font-medium text-wine">Style</h2>
              <div>
                <p className="text-sm text-ink/80">Background</p>
                <div className="mt-2 flex flex-wrap gap-2.5">
                  {BACKGROUNDS.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => setBg(b.color)}
                      aria-label={b.label}
                      aria-pressed={bg === b.color}
                      style={{ backgroundColor: b.color }}
                      className="grid h-9 w-9 place-items-center rounded-full border border-wine/25 ring-offset-2 ring-offset-cream aria-pressed:ring-2 aria-pressed:ring-wine"
                    >
                      {bg === b.color && <Check size={16} className={b.id === 'cream' || b.id === 'white' || b.id === 'gold' ? 'text-wine' : 'text-cream'} />}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between text-sm">
                  <label htmlFor="col-gap" className="text-ink/80">Spacing</label>
                  <span className="tabular-nums text-ink/55">{gap}</span>
                </div>
                <input id="col-gap" type="range" min={0} max={48} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="mt-1 w-full accent-wine" />
              </div>
              <div>
                <div className="flex items-baseline justify-between text-sm">
                  <label htmlFor="col-radius" className="text-ink/80">Rounded corners</label>
                  <span className="tabular-nums text-ink/55">{radius}</span>
                </div>
                <input id="col-radius" type="range" min={0} max={80} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="mt-1 w-full accent-wine" />
              </div>
              <div>
                <label htmlFor="col-caption" className="text-sm text-ink/80">Caption (optional)</label>
                <input
                  id="col-caption"
                  className="field mt-1.5"
                  value={caption}
                  maxLength={60}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a few words"
                />
              </div>
            </section>

            <div className="flex flex-wrap gap-3 border-t border-wine/10 pt-6">
              <Button onClick={download} disabled={!ready}>
                <Download size={18} /> Download
              </Button>
              {canShare && (
                <Button variant="secondary" onClick={share} disabled={!ready}>
                  <Share2 size={18} /> Share
                </Button>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
