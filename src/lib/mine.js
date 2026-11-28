// Remembers which photos this browser uploaded, so a guest can see their own
// photos that are still waiting for the host. Only photo ids are stored.

const key = (eventId) => `afterglow:mine:${eventId}`;

export function readUploads(eventId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key(eventId)) ?? '[]'));
  } catch {
    return new Set();
  }
}

export function rememberUploads(eventId, ids) {
  try {
    const all = [...readUploads(eventId), ...ids];
    localStorage.setItem(key(eventId), JSON.stringify(all.slice(-200)));
  } catch {
    /* storage blocked: the guest just won't see the waiting notice */
  }
}
