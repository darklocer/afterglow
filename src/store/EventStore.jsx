import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as mock from '../api/mockApi';
import { subscribe as subscribeTabs } from '../api/realtime';
import * as db from '../api/db';
import { LIVE } from '../api/supabase';
import { eventPhotoSrcs } from '../data/photos';
import { GUEST_NAMES } from '../data/mock';

// Two modes, same interface for every page:
//   demo  (no Supabase keys): data lives in this browser (mockApi.js)
//   live  (keys set):         data lives in Supabase (db.js) and is shared between devices
// Every action updates the screen immediately, then saves in the background.

const Ctx = createContext(null);

const uuid = () =>
  globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
const uid = () => (LIVE ? uuid() : Math.random().toString(36).slice(2, 9));
const NO_PHOTOS = [];
const REFRESH_MS = 20000; // safety net in case a live update is missed

function makeCode(name) {
  const initials = name
    .replace(/[^A-Za-z& ]/g, '')
    .split(/[\s&]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return `${initials || 'EV'}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function slugify(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
  return `${base || 'event'}-${uid().slice(0, LIVE ? 5 : 3)}`;
}

export function EventStoreProvider({ children }) {
  const [state, setState] = useState(() => (LIVE ? { events: [], photos: {} } : mock.load()));
  const [ready, setReady] = useState(!LIVE);
  const [syncError, setSyncError] = useState('');
  const stateRef = useRef(state);
  const pendingEvents = useRef(new Set()); // events created here that aren't saved yet
  const watchers = useRef(new Map());

  // Update the screen now; in demo mode also persist to this browser.
  const commit = useCallback((next) => {
    stateRef.current = next;
    setState(next);
    if (!LIVE) mock.save(next);
  }, []);

  // `what` finishes the sentence "We couldn't ..."; the server's own message is shown so a wrong key or URL is easy to spot.
  const report = useCallback((err, what = 'save your last change') => {
    console.error(err);
    const detail = err?.message || err?.error_description || '';
    setSyncError(`We couldn’t ${what}.${detail ? ` Supabase said: “${detail}”.` : ''} Check your connection and your Supabase keys.`);
  }, []);

  const mergeEvents = useCallback(
    (remote) => {
      const local = stateRef.current.events.filter((e) => pendingEvents.current.has(e.id) && !remote.some((r) => r.id === e.id));
      commit({ ...stateRef.current, events: [...local, ...remote] });
    },
    [commit],
  );

  // demo mode: other tabs in this browser
  useEffect(() => {
    if (LIVE) return undefined;
    return subscribeTabs(() => {
      const fresh = mock.load();
      stateRef.current = fresh;
      setState(fresh);
    });
  }, []);

  // live mode: events list, then keep it current
  useEffect(() => {
    if (!LIVE) return undefined;
    let off = false;
    db.listEvents()
      .then((events) => {
        if (off) return;
        mergeEvents(events);
        setReady(true);
      })
      .catch((err) => {
        if (off) return;
        report(err, 'load your events');
        setReady(true);
      });
    const unsub = db.subscribeEvents(() => db.listEvents().then(mergeEvents).catch(() => {}));
    return () => {
      off = true;
      unsub();
    };
  }, [mergeEvents, report]);

  const setPhotosFor = useCallback(
    (eventId, list) => commit({ ...stateRef.current, photos: { ...stateRef.current.photos, [eventId]: list } }),
    [commit],
  );

  // Start following one event's photos (live mode). Returns a function that stops.
  const watch = useCallback(
    (eventId) => {
      if (!LIVE || !eventId) return () => {};
      let w = watchers.current.get(eventId);
      if (!w) {
        const load = () => db.listPhotos(eventId).then((list) => setPhotosFor(eventId, list)).catch(() => {});
        load();
        if (!stateRef.current.events.some((e) => e.id === eventId)) {
          db.getEvent(eventId)
            .then((ev) => {
              if (ev && !stateRef.current.events.some((e) => e.id === ev.id)) commit({ ...stateRef.current, events: [ev, ...stateRef.current.events] });
            })
            .catch(() => {});
        }
        const off = db.subscribePhotos(eventId, load);
        const timer = setInterval(load, REFRESH_MS);
        w = { count: 0, stop: () => { off(); clearInterval(timer); } };
        watchers.current.set(eventId, w);
      }
      w.count += 1;
      return () => {
        w.count -= 1;
        if (w.count === 0) {
          w.stop();
          watchers.current.delete(eventId);
        }
      };
    },
    [commit, setPhotosFor],
  );

  // events page: covers and counts for every event
  const ensureAll = useCallback(() => {
    if (!LIVE) return;
    db.listAllPhotos()
      .then((rows) => {
        const grouped = {};
        rows.forEach((p) => (grouped[p.eventId] ??= []).push(p));
        const photos = { ...stateRef.current.photos };
        stateRef.current.events.forEach((e) => (photos[e.id] = grouped[e.id] ?? photos[e.id] ?? []));
        commit({ ...stateRef.current, photos });
      })
      .catch(() => {});
  }, [commit]);

  const actions = useMemo(() => {
    const patchEvent = (eventId, patch) => {
      const s = stateRef.current;
      commit({ ...s, events: s.events.map((e) => (e.id === eventId ? { ...e, ...patch } : e)) });
      if (LIVE) db.updateEvent(eventId, patch).catch(report);
    };
    const mapPhotos = (eventId, fn) => {
      const s = stateRef.current;
      commit({ ...s, photos: { ...s.photos, [eventId]: (s.photos[eventId] ?? []).map(fn) } });
    };

    return {
      createEvent(data) {
        const id = slugify(data.name);
        const { email, ...rest } = data; // the host's email is not stored in live mode: the table is readable by anyone with the link
        const event = {
          id,
          code: makeCode(data.name),
          status: 'upcoming',
          requireName: true,
          autoApprove: false,
          slideSeconds: 6,
          demo: false,
          ...(LIVE ? rest : data),
        };
        const s = stateRef.current;
        commit({ events: [event, ...s.events], photos: { ...s.photos, [id]: [] } });
        if (LIVE) {
          pendingEvents.current.add(id);
          db.insertEvent(event)
            .catch(report)
            .finally(() => pendingEvents.current.delete(id));
        }
        return id;
      },

      setEventStatus(eventId, status) {
        patchEvent(eventId, { status });
      },

      setAutoApprove(eventId, autoApprove) {
        patchEvent(eventId, { autoApprove });
      },

      // Returns the new photo ids so the uploader can remember them.
      addPhotos(eventId, items, guest) {
        const s = stateRef.current;
        const ev = s.events.find((e) => e.id === eventId);
        const status = ev?.autoApprove ? 'approved' : 'waiting';
        const fresh = items.map((it) => ({
          id: uid(),
          eventId,
          srcs: it.srcs,
          path: it.path ?? null,
          guest: guest || 'Guest',
          status,
          featured: false,
          createdAt: Date.now(),
        }));
        setPhotosFor(eventId, [...fresh, ...(s.photos[eventId] ?? [])]);
        if (LIVE) db.insertPhotos(fresh).catch(report);
        return fresh.map((p) => p.id);
      },

      setStatus(eventId, ids, status) {
        const set = new Set(ids);
        mapPhotos(eventId, (p) => (set.has(p.id) ? { ...p, status } : p));
        if (LIVE) db.updatePhotos(ids, { status }).catch(report);
      },

      toggleFeature(eventId, id) {
        const p = (stateRef.current.photos[eventId] ?? []).find((x) => x.id === id);
        if (!p) return;
        const featured = !p.featured;
        const status = featured ? 'approved' : p.status;
        mapPhotos(eventId, (x) => (x.id === id ? { ...x, featured, status } : x));
        if (LIVE) db.updatePhotos([id], { featured, status }).catch(report);
      },

      deletePhotos(eventId, ids) {
        const set = new Set(ids);
        const s = stateRef.current;
        const list = s.photos[eventId] ?? [];
        const gone = list.filter((p) => set.has(p.id));
        setPhotosFor(eventId, list.filter((p) => !set.has(p.id)));
        if (LIVE) db.deletePhotos(gone).catch(report);
      },

      // Stand-in for a guest elsewhere in the room sending a photo.
      simulateGuestUpload(eventId) {
        const s = stateRef.current;
        const ev = s.events.find((e) => e.id === eventId);
        if (!ev) return;
        const seed = Math.floor(Math.random() * 900) + 200;
        const srcs = eventPhotoSrcs(ev.type, seed);
        const photo = {
          id: uid(),
          eventId,
          srcs: LIVE ? [srcs[srcs.length - 1]] : srcs, // live mode keeps the online sample photo only
          path: null,
          guest: GUEST_NAMES[Math.floor(Math.random() * GUEST_NAMES.length)],
          status: ev.autoApprove ? 'approved' : 'waiting',
          featured: false,
          createdAt: Date.now(),
        };
        setPhotosFor(eventId, [photo, ...(s.photos[eventId] ?? [])]);
        if (LIVE) db.insertPhotos([photo]).catch(report);
      },

      resetDemo() {
        if (LIVE) return; // never wipe shared data from a button
        const fresh = mock.reset();
        stateRef.current = fresh;
        setState(fresh);
      },
    };
  }, [commit, report, setPhotosFor]);

  const value = useMemo(
    () => ({ ...state, ...actions, ready, live: LIVE, syncError, watch, ensureAll }),
    [state, actions, ready, syncError, watch, ensureAll],
  );

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-cream">
        <p className="font-display text-3xl text-wine">Afterglow</p>
      </div>
    );
  }

  return (
    <Ctx.Provider value={value}>
      {children}
      {syncError && (
        <div role="alert" className="fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md items-center justify-between gap-4 rounded-2xl bg-wine px-5 py-3 text-sm text-cream shadow-lift">
          <span>{syncError}</span>
          <button onClick={() => setSyncError('')} className="shrink-0 underline underline-offset-4">Dismiss</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useStore = () => useContext(Ctx);

export function useEvent(eventId) {
  const { events, photos, watch } = useStore();
  useEffect(() => watch(eventId), [watch, eventId]);
  const event = events.find((e) => e.id === eventId);
  const list = photos[eventId] ?? NO_PHOTOS;
  const stats = useMemo(() => {
    const approved = list.filter((p) => p.status === 'approved');
    return {
      uploaded: list.length,
      approved: approved.length,
      waiting: list.filter((p) => p.status === 'waiting').length,
      rejected: list.filter((p) => p.status === 'rejected').length,
      featured: list.filter((p) => p.featured && p.status === 'approved').length,
      guests: new Set(list.map((p) => p.guest)).size,
      displayed: Math.min(10, approved.length),
    };
  }, [list]);
  return { event, photos: list, stats };
}
