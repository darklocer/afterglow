import { useCallback, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ArrowLeft, LayoutGrid, Plus, ScanFace } from 'lucide-react';
import { LogoMark } from '../components/Logo';
import PhotoGrid from '../components/PhotoGrid';
import FindMeSheet from '../components/FindMeSheet';
import Lightbox from '../components/Lightbox';
import Button from '../components/Button';
import NotFound from './NotFound';
import { useEvent } from '../store/EventStore';
import { useFaceSearch } from '../lib/useFaceSearch';
import { STRICTNESS } from '../lib/faces';
import { readUploads } from '../lib/mine';
import Photo from '../components/Photo';

const tabCls = (active) =>
  `rounded-full px-4 py-2 text-[15px] transition-colors ${active ? 'bg-wine text-cream' : 'text-ink/70 hover:text-wine'}`;

export default function Gallery() {
  const { eventId } = useParams();
  const { event, photos } = useEvent(eventId);
  const approved = useMemo(() => photos.filter((p) => p.status === 'approved'), [photos]);

  const search = useFaceSearch(approved);
  const [tab, setTab] = useState('all');
  const [sheet, setSheet] = useState(false);
  const [viewer, setViewer] = useState(null); // index into `shown`

  const mine = useMemo(() => (search.matches ? approved.filter((p) => search.matches.has(p.id)) : []), [approved, search.matches]);
  const shown = tab === 'mine' ? mine : approved;

  // this guest's own uploads that the host hasn't approved yet
  const waitingMine = useMemo(() => {
    const ids = readUploads(eventId);
    return photos.filter((p) => ids.has(p.id) && p.status === 'waiting');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, photos]);
  const hasSearch = search.selfies.length > 0 && search.scanned;

  const onFinished = useCallback(() => setTab('mine'), []);
  const closeSheet = useCallback(() => setSheet(false), []);

  if (!event) return <NotFound what="event" />;
  const guests = new Set(approved.map((p) => p.guest)).size;

  const chooseMine = () => {
    if (hasSearch) setTab('mine');
    else setSheet(true);
  };

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-wine/10">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-4 sm:px-8">
          <Link to={`/events/${event.id}/guest`} className="inline-flex items-center gap-2 text-sm text-ink/70 hover:text-wine">
            <ArrowLeft size={16} /> Add photos
          </Link>
          <LogoMark className="h-8 w-8" />
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-5 pb-24 pt-10 sm:px-8">
        <h1 className="text-[clamp(2.4rem,6vw,4.2rem)] font-medium leading-[1] text-wine">{event.name}</h1>
        <p className="mt-3 text-ink/65">
          {approved.length} photo{approved.length === 1 ? '' : 's'} from {guests} guest{guests === 1 ? '' : 's'}
        </p>

        {/* find yourself */}
        <section aria-label="Find your photos" className="mt-8">
          {hasSearch ? (
            <div className="flex flex-col gap-4 rounded-[28px] border border-wine/15 bg-ivory p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-center gap-4">
                <div className="flex -space-x-3">
                  {search.selfies.map((s) => (
                    <img key={s.id} src={s.preview} alt="" className="h-12 w-12 rounded-full border-2 border-ivory object-cover" />
                  ))}
                </div>
                <div>
                  <p className="font-display text-2xl font-medium leading-tight text-wine">
                    {mine.length} photo{mine.length === 1 ? '' : 's'} of you
                  </p>
                  <button onClick={() => setSheet(true)} className="text-sm text-ink/60 underline decoration-wine/25 underline-offset-4 hover:text-wine">
                    Add or change selfies
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div role="radiogroup" aria-label="Match strictness" className="inline-flex rounded-full border border-wine/20 bg-cream p-1">
                  {Object.entries(STRICTNESS).map(([key, s]) => (
                    <button
                      key={key}
                      role="radio"
                      aria-checked={search.strictness === key}
                      onClick={() => search.setStrictness(key)}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${search.strictness === key ? 'bg-wine text-cream' : 'text-ink/70 hover:text-wine'}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => { search.reset(); setTab('all'); }}
                  className="text-sm text-ink/55 underline decoration-wine/25 underline-offset-4 hover:text-wine"
                >
                  Clear
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5 rounded-[28px] bg-wine p-6 text-cream sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div className="flex items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-gold/60 text-gold">
                  <ScanFace size={22} strokeWidth={1.5} />
                </span>
                <div>
                  <h2 className="text-3xl font-medium leading-tight">Find your photos</h2>
                  <p className="mt-1 max-w-md text-cream/75">Take a selfie and see only the photos you’re in. Your selfie stays on your device.</p>
                </div>
              </div>
              <Button variant="light" size="lg" onClick={() => setSheet(true)} disabled={approved.length === 0}>
                <ScanFace size={18} /> Find my photos
              </Button>
            </div>
          )}
        </section>

        {waitingMine.length > 0 && (
          <div role="status" className="mt-6 flex items-center gap-4 rounded-[24px] border border-gold/50 bg-ivory p-3 pr-5">
            <div className="flex -space-x-3">
              {waitingMine.slice(0, 3).map((p) => (
                <Photo key={p.id} srcs={p.srcs} seed={p.id} className="h-12 w-12 rounded-xl border-2 border-ivory" />
              ))}
            </div>
            <p className="text-[15px] text-ink/80">
              {waitingMine.length === 1 ? 'Your photo is' : `${waitingMine.length} of your photos are`} waiting for {event.host} to approve.{' '}
              {waitingMine.length === 1 ? 'It’ll' : 'They’ll'} appear here once approved.
            </p>
          </div>
        )}

        {/* tabs */}
        <div className="mt-10 flex items-center justify-between gap-4">
          <div role="tablist" aria-label="Photos" className="flex w-fit gap-1 rounded-full border border-wine/15 bg-ivory p-1">
            <button role="tab" aria-selected={tab === 'all'} className={tabCls(tab === 'all')} onClick={() => setTab('all')}>
              Everyone’s photos <span className={tab === 'all' ? 'text-cream/70' : 'text-ink/45'}>{approved.length}</span>
            </button>
            <button role="tab" aria-selected={tab === 'mine'} className={tabCls(tab === 'mine')} onClick={chooseMine}>
              My photos {hasSearch && <span className={tab === 'mine' ? 'text-cream/70' : 'text-ink/45'}>{mine.length}</span>}
            </button>
          </div>
          <Button
            to={`/events/${event.id}/collage`}
            state={{ mineIds: hasSearch ? mine.map((p) => p.id) : [] }}
            variant="secondary"
            size="sm"
            className="shrink-0"
            aria-disabled={approved.length === 0}
          >
            <LayoutGrid size={16} /> Make a collage
          </Button>
        </div>

        <div className="mt-6">
          {shown.length === 0 ? (
            <div className="rounded-[28px] border border-dashed border-wine/25 px-6 py-20 text-center">
              {tab === 'mine' ? (
                <>
                  <p className="mx-auto max-w-md text-ink/65">
                    We didn’t find you in any photos yet. Try Loose matching, add a selfie with different lighting, or check back as more photos are added. New photos are checked automatically.
                  </p>
                  <Button variant="secondary" className="mt-6" onClick={() => search.setStrictness('loose')} disabled={search.strictness === 'loose'}>
                    Use Loose matching
                  </Button>
                </>
              ) : (
                <>
                  <p className="mx-auto max-w-sm text-ink/65">No photos yet. They appear here once the host approves them.</p>
                  <Button to={`/events/${event.id}/guest`} className="mt-6">
                    <Plus size={18} /> Add photos
                  </Button>
                </>
              )}
            </div>
          ) : (
            <PhotoGrid
              photos={shown}
              cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
              renderOverlay={(p) => (
                <button
                  onClick={() => setViewer(shown.findIndex((x) => x.id === p.id))}
                  aria-label={`Open photo${p.guest ? ` from ${p.guest}` : ''}`}
                  className="absolute inset-0"
                />
              )}
            />
          )}
        </div>

        {tab === 'mine' && hasSearch && (
          <p className="mt-6 max-w-xl text-sm text-ink/55">
            Face matching isn’t perfect. If you’re missing from a photo, try Loose matching. If someone else shows up, try Strict.
            {search.unreadable > 0 && ` ${search.unreadable} photo${search.unreadable === 1 ? '' : 's'} couldn’t be checked.`}
          </p>
        )}
      </main>

      <FindMeSheet open={sheet} onClose={closeSheet} search={search} onFinished={onFinished} />

      <AnimatePresence>
        {viewer !== null && shown[viewer] && (
          <Lightbox photos={shown} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} fileBase={event.id} editBase={`/events/${event.id}/edit`} />
        )}
      </AnimatePresence>
    </div>
  );
}
