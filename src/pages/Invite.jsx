import { Link, useParams } from 'react-router-dom';
import { CalendarDays, CalendarPlus, Camera, Images, MapPin } from 'lucide-react';
import Photo from '../components/Photo';
import Button from '../components/Button';
import { LogoMark } from '../components/Logo';
import NotFound from './NotFound';
import { useEvent } from '../store/EventStore';
import { typeById } from '../data/eventTypes';
import { photoSrcs } from '../data/photos';
import { formatDate } from '../lib/format';
import { downloadIcs } from '../lib/invite';

// The page an invitation link opens. Public: guests land here first, then go on to the photo upload.
export default function Invite() {
  const { eventId } = useParams();
  const { event } = useEvent(eventId);
  if (!event) return <NotFound what="invitation" />;
  const type = typeById(event.type);
  const ended = event.status === 'ended';

  return (
    <div className="min-h-screen bg-cream">
      <div className="relative h-[280px] sm:h-[360px]">
        <Photo srcs={photoSrcs(type.id, type.keywords, 44, 1200, 700)} seed={`${type.id}-invite`} className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-b from-maroon/30 via-maroon/20 to-cream" />
        <div className="relative mx-auto flex max-w-[640px] items-center justify-between px-5 pt-5">
          <LogoMark className="h-9 w-9" />
        </div>
      </div>

      <main className="mx-auto max-w-[640px] px-5 pb-20">
        <div className="relative z-10 -mt-16 rounded-[32px] border border-wine/15 bg-ivory p-7 text-center shadow-lift sm:-mt-20 sm:p-11">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-gold">You’re invited</p>
          <h1 className="mt-3 text-[clamp(2.4rem,9vw,3.8rem)] font-medium leading-[1] text-wine">{event.name}</h1>
          <p className="mt-4 text-lg text-ink/70">Hosted by {event.host}</p>

          <div className="mx-auto mt-7 flex max-w-sm flex-col gap-3 text-left text-[15px] text-ink/80">
            {event.date && (
              <p className="flex items-start gap-3">
                <CalendarDays size={18} className="mt-0.5 shrink-0 text-burgundy" />
                {formatDate(event.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            )}
            {event.location && (
              <p className="flex items-start gap-3">
                <MapPin size={18} className="mt-0.5 shrink-0 text-burgundy" />
                {event.location}
              </p>
            )}
          </div>

          {event.description && <p className="mx-auto mt-7 max-w-md whitespace-pre-line text-ink/75">{event.description}</p>}

          <div className="mt-9 border-t border-wine/10 pt-8">
            <p className="font-display text-2xl font-medium text-wine">{ended ? 'Relive the day' : 'Share your photos'}</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink/65">
              {ended
                ? 'This event has ended. You can still look through the photos.'
                : `${type.guestPrompt} No app or account needed.`}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              {!ended && (
                <Button to={`/events/${event.id}/guest`} size="lg">
                  <Camera size={18} /> Add your photos
                </Button>
              )}
              <Button to={`/events/${event.id}/gallery`} variant={ended ? 'primary' : 'secondary'} size="lg">
                <Images size={18} /> See the photos
              </Button>
            </div>
            {event.date && !ended && (
              <button
                onClick={() => downloadIcs(event)}
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-wine underline decoration-gold decoration-2 underline-offset-4"
              >
                <CalendarPlus size={16} /> Add to my calendar
              </button>
            )}
          </div>
        </div>
        <p className="mt-8 text-center text-sm text-ink/45">
          Photos go to {event.host}. <Link to="/" className="underline decoration-wine/25 underline-offset-4 hover:text-wine">About Afterglow</Link>
        </p>
      </main>
    </div>
  );
}
