// Invitations: the message a host sends, the page it links to, and an add-to-calendar file.
import { formatDate } from './format';

// What the invitation link opens: a page with the event details and a button to the photo upload.
export const inviteLink = (eventId) => `${window.location.origin}/events/${eventId}/invite`;

export function inviteMessage(event) {
  const lines = [`You’re invited to ${event.name}!`, '', `Hosted by ${event.host}`];
  if (event.date) lines.push(`📅 ${formatDate(event.date)}`);
  if (event.location) lines.push(`📍 ${event.location}`);
  const note = (event.description || '').trim();
  if (note) lines.push('', note.length > 240 ? `${note.slice(0, 237)}…` : note);
  lines.push('', 'Open your invitation and share your photos from the day:', inviteLink(event.id));
  return lines.join('\n');
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/* ---------- add to calendar (.ics) ---------- */

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

export function icsFor(event) {
  if (!event.date) return null;
  const start = event.date.replaceAll('-', '');
  const next = new Date(`${event.date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const end = next.toISOString().slice(0, 10).replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Afterglow//Invitation//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@afterglow`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(event.name)}`,
    event.location ? `LOCATION:${esc(event.location)}` : null,
    `DESCRIPTION:${esc(`Hosted by ${event.host}. Share your photos: ${inviteLink(event.id)}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

export function downloadIcs(event) {
  const ics = icsFor(event);
  if (!ics) return;
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${event.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
