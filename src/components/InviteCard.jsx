import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Copy, ExternalLink, Mail, MessageCircle, MessageSquareText, Share2 } from 'lucide-react';
import QRCodeCard from './QRCodeCard';
import { formatDate } from '../lib/format';
import { copyText, inviteLink, inviteMessage } from '../lib/invite';

const action =
  'inline-flex items-center justify-center gap-2 rounded-full border border-wine/25 px-4 py-2.5 text-sm font-medium text-wine transition-colors hover:border-wine hover:bg-wine/5';

export default function InviteCard({ event }) {
  const link = inviteLink(event.id);
  const [message, setMessage] = useState(() => inviteMessage(event));
  const edited = useRef(false);
  const [copied, setCopied] = useState('');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.share);
  }, []);

  // keep the text in step with the event details until the host edits it by hand
  useEffect(() => {
    if (!edited.current) setMessage(inviteMessage(event));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.name, event.host, event.date, event.location, event.description]);

  const flash = (what) => {
    setCopied(what);
    setTimeout(() => setCopied(''), 1800);
  };
  const subject = `You’re invited to ${event.name}`;

  return (
    <section aria-label="Invite your guests" className="rounded-[28px] border border-wine/15 bg-ivory p-6">
      <h2 className="font-display text-3xl font-medium leading-tight text-wine">Invite your guests</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/65">
        Send this invitation on WhatsApp, email or text. It shows your event details and a button that takes guests to the photo page.
      </p>

      {/* what guests will see */}
      <div className="mt-5 rounded-2xl border border-gold/50 bg-cream p-4">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-gold">You’re invited</p>
        <p className="mt-1 font-display text-2xl font-medium leading-tight text-wine">{event.name}</p>
        <p className="mt-1 text-sm text-ink/65">
          Hosted by {event.host}
          {event.date ? ` · ${formatDate(event.date, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
          {event.location ? ` · ${event.location}` : ''}
        </p>
        <Link
          to={`/events/${event.id}/invite`}
          target="_blank"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-wine underline decoration-gold decoration-2 underline-offset-4"
        >
          Preview the invitation page <ExternalLink size={14} />
        </Link>
      </div>

      <label htmlFor="invite-message" className="mt-5 block text-sm text-ink/80">Message (you can edit it)</label>
      <textarea
        id="invite-message"
        value={message}
        onChange={(e) => {
          edited.current = true;
          setMessage(e.target.value);
        }}
        rows={9}
        className="field mt-1.5 resize-y text-[15px] leading-relaxed"
      />

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <a className={action} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> WhatsApp
        </a>
        <a className={action} href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`}>
          <Mail size={16} /> Email
        </a>
        <a className={action} href={`sms:?&body=${encodeURIComponent(message)}`}>
          <MessageSquareText size={16} /> Text message
        </a>
        {canShare ? (
          <button className={action} onClick={() => navigator.share({ title: subject, text: message }).catch(() => {})}>
            <Share2 size={16} /> More apps
          </button>
        ) : (
          <button
            className={action}
            onClick={async () => {
              await copyText(message);
              flash('message');
            }}
            aria-live="polite"
          >
            {copied === 'message' ? <Check size={16} /> : <Copy size={16} />} {copied === 'message' ? 'Copied' : 'Copy message'}
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-2xl border border-wine/15 bg-cream px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-sm text-ink/70" title={link}>{link.replace(/^https?:\/\//, '')}</p>
        <button
          onClick={async () => {
            await copyText(link);
            flash('link');
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-wine hover:bg-wine/5"
          aria-live="polite"
        >
          {copied === 'link' ? <Check size={16} /> : <Copy size={16} />}
          {copied === 'link' ? 'Copied' : 'Copy link'}
        </button>
      </div>

      {/* the QR code is for guests who are already at the venue */}
      <details className="group mt-6 border-t border-wine/10 pt-5">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-medium text-wine">
          QR code for the venue
          <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <p className="mb-4 mt-2 text-sm leading-relaxed text-ink/65">
          Print or show this at the event. Guests who are there scan it with their phone camera and go straight to the photo upload page, with no invitation needed.
        </p>
        <QRCodeCard event={event} bare />
      </details>
    </section>
  );
}
