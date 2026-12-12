# Afterglow (folder: `memorywall`) — Project Handoff

Read this whole file before changing anything. It states what exists, what was verified, what is NOT built, and what is unknown. **Do not assume anything not written here; open the file and check.** Where something is unverified it is marked **[UNVERIFIED]**.

---

## 1. What this project is

A frontend-only, Kululu-style **event photo-sharing web app** with an original (non-Kululu) design. Hosts create an event, guests scan a QR code and upload photos, the host approves them, and approved photos appear on a live "photo wall" screen. Guests also have a "drive-like" gallery with an **in-browser AI face search** ("find my photos" using a selfie).

- App display name: **Afterglow** (folder/package name: `memorywall`).
- **Data:** demo mode (browser `localStorage`) by default, or a shared Supabase database when env vars are set. See section 7.
- Owner: abhi (Windows user, PowerShell; project at `C:\Users\LOQ\Downloads\afterglow\memorywall`). Deploys with GitHub + Vercel.

## 2. Tech stack (from `package.json`, verified)

| Thing | Version/notes |
|---|---|
| React / react-dom | ^19.3.1 |
| Vite | ^8.3.6 (`@vitejs/plugin-react` ^6.1.2) |
| Tailwind CSS | ^3.4.19 (+ postcss, autoprefixer). **v3, not v4.** |
| framer-motion | ^14.11.1 |
| react-router-dom | ^7.18.5 |
| lucide-react | ^1.71.0 |
| qrcode.react | ^4.2.0 (`QRCodeSVG`) |
| @vladmandic/face-api | ^1.7.15 (TensorFlow.js) |
| Lint | `oxlint` (`npm run lint`) |

Scripts: `npm run dev` (vite), `npm run build`, `npm run preview`. JavaScript only (`.jsx`), no TypeScript.

## 3. Design system (do not drift from this)

- Burgundy palette: `#5A1625` (wine), `#3B0D18` (maroon), `#7A2638` (burgundy), `#9B5361` (rosewood). Cream `#F8F1E5`, ivory `#FFF9EF`, gold `#C9A96E`, text ink `#24171A`.
- Fonts: **Cormorant Garamond** (serif headings), **DM Sans** (body), loaded via Google Fonts in `index.html`.
- Tailwind tokens live in `tailwind.config.js` (colors `maroon/wine/burgundy/rosewood/cream/ivory/gold/ink`, shadows `soft`/`lift`). `src/index.css` has `.field`, `.grain`, and Ken Burns keyframes `.kb-a/.kb-b`.
- Signature element: landing page hero where circular event photographs **orbit** and softly pop in (`HeroOrbit.jsx`, `EventCircle.jsx`). Honors reduced-motion (renders a static arrangement).

## 4. Routes (`src/App.jsx`, verified)

| Path | Page | Purpose |
|---|---|---|
| `/` | Landing | Marketing page + orbit hero |
| `/events` | Events | List of events |
| `/events/new` | NewEvent | Choose event type |
| `/events/register` | Register | 4-step creation wizard (`RegistrationWizard.jsx`) |
| `/events/:eventId` | Dashboard | Host overview, stats, QR, approval switch, queue |
| `/events/:eventId/guest` | Guest | Mobile upload page for guests |
| `/events/:eventId/gallery` | Gallery | Guest gallery + face search |
| `/events/:eventId/invite` | Invite | Public invitation page guests land on (details + buttons to upload, gallery, calendar) |
| `/events/:eventId/edit/:photoId` | Editor | Photo editor (sliders, looks, rotate/flip, download) |
| `/events/:eventId/collage` | Collage | Collage maker (formats, layouts, download) |
| `/events/:eventId/moderation` | Moderation | Host photo review |
| `/events/:eventId/display` | Display | Fullscreen live wall (10 photo slots) |
| `/signin` | SignIn | UI only |
| `*` | NotFound | |

`vercel.json` = `{ "rewrites": [{ "source": "/(.*)", "destination": "/" }] }` so deep links work on Vercel.

## 5. File map

```
src/
  App.jsx, main.jsx, index.css
  api/
    mockApi.js        demo mode: load/save/reset/uploadPhoto (localStorage key `afterglow:v1`)
    realtime.js       demo mode: subscribe(handler) via window `storage` event (cross-TAB only)
    supabase.js       LIVE flag + lazy client
    db.js             live mode: events/photos CRUD, storage upload, realtime subscriptions
    upload.js         uploadPhoto(file, onProgress, eventId) picks demo or live
  store/EventStore.jsx   React context: state + actions; hooks useStore(), useEvent(eventId)
  data/
    eventTypes.js     EVENT_TYPES (9 types, per-type wizard wording), ORBIT_TYPES, typeById
    mock.js           seedState(): 4 sample events + photos
    photos.js         photoSrcs / eventPhotoSrcs (stock demo images, see 9)
  lib/
    faces.js          face engine (lazy-loaded face-api)
    useFaceSearch.js  React hook around faces.js
    mine.js           remembers which photo ids THIS browser uploaded
    format.js         formatDate, guestLink, etc.
    invite.js         invitation message text, invite link, copy helper, .ics calendar file
    imageEdit.js      photo editing engine (per-pixel canvas pipeline)
    collage.js        collage formats, layouts, canvas drawing
  pages/              Landing NewEvent Register Dashboard Guest Gallery Editor Collage Invite Moderation Display Events SignIn NotFound
  components/         Button EventCard EventCircle EventSelector FindMeSheet HeroOrbit HostShell Lightbox
                      LivePhotoWall Logo Photo PhotoGrid PhotoModeration PhotoQueue PhotoUploader
                      QRCodeCard InviteCard RegistrationWizard SiteFooter SiteNav StatsCard
    landing/          FinalCta HowItWorks Occasions StorySection WallSection
public/
  favicon.svg, icons.svg
  models/             6 face-api files (tiny_face_detector, face_landmark_68, face_recognition: manifest .json + .bin each)
supabase/schema.sql, SUPABASE_SETUP.md, .env.example, vercel.json, tailwind.config.js, postcss.config.js, vite.config.js, index.html, README.md
```

## 6. Data model and rules

**State shape** (localStorage key `afterglow:v1`): `{ events: Event[], photos: { [eventId]: Photo[] } }`.

**Event** fields known from code: `id` (slug), `code`, `name`, `host`, `type`, `date`, `location`, `status` (`live | upcoming | ended`), `requireName` (bool), `autoApprove` (bool), `slideSeconds` (default 6), `demo` (bool). New events default to `status: 'upcoming'`, `requireName: true`, `autoApprove: false`.

**Photo**: `{ id, eventId, srcs: string[], guest, status, featured, createdAt }`.
- `status` is `waiting | approved | rejected`.
- `srcs` is an ordered list of candidate image URLs; `<Photo>` tries each and falls back to a burgundy gradient so nothing shows broken. Uploaded photos use a single data-URL.

**Seed events** (`src/data/mock.js`): `ananya-rahul` (live, requireName true, **autoApprove false**), `arjun-21` (upcoming, requireName false, **autoApprove true**), `grad-night-2026` (ended, autoApprove false), `neha-vishal` (upcoming, requireName true, autoApprove false).

**Store actions** (`EventStore.jsx`): `createEvent`, `setEventStatus`, `setAutoApprove(eventId, bool)`, `addPhotos(eventId, items, guest)` (**returns the new ids**; status is `approved` if event.autoApprove else `waiting`), `setStatus(eventId, ids, status)`, `toggleFeature`, `deletePhotos`, `simulateGuestUpload` (random sample photo), `resetDemo`.

**Visibility rule (critical):** Gallery and Display show ONLY `approved` photos. `waiting` and `rejected` photos are hidden from guests and the screen. A guest sees their own waiting photos only as a notice (see 8.3).

**Upload processing** (`mockApi.uploadPhoto`): downscales the image to max 900px, JPEG quality 0.72, stores as a data-URL in localStorage, with simulated progress ticks.

## 7. Data layer: demo mode and live mode (Supabase)

Two modes, chosen at build time by env vars (`src/api/supabase.js` exports `LIVE`):
- **Demo mode** (no env vars): no server. `src/api/mockApi.js` + `realtime.js` keep data in `localStorage` (`afterglow:v1`); real-time only between tabs of the same browser. Each visitor has a private copy of the seed data.
- **Live mode** (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` set): data in Supabase. `src/api/db.js` does all calls; `@supabase/supabase-js` is loaded lazily. Photos go to the public Storage bucket `photos` at `<eventId>/<uuid>.jpg` (resized to max 1600 px, JPEG 0.86). Tables `events` and `photos` are defined in `supabase/schema.sql` (snake_case columns; `db.js` maps to/from the camelCase app shape; only columns listed in `EVENT_COLUMNS` are sent). Setup guide for the user: `SUPABASE_SETUP.md`.

How the store works (`src/store/EventStore.jsx`): every action updates the screen immediately (optimistic), then saves in the background; a failure shows a dismissable banner ("couldn't save your last change"). The provider shows a splash until the events list has loaded in live mode. `useEvent(eventId)` calls `watch(eventId)`, which fetches that event's photos, subscribes to Supabase Realtime for it, and also re-fetches every 20 s as a safety net (reference-counted so several components share one subscription). The Events page calls `ensureAll()` to load every event's photos for covers/counts. `resetDemo` does nothing in live mode. Photo ids are UUIDs in live mode (short random strings in demo mode). The host's email is NOT stored in live mode.
`simulateGuestUpload` in live mode stores only the online sample image URL.

**Security status (important, not solved):** no auth. RLS policies in `schema.sql` allow the anon key to read/insert/update/delete everything in `events`, `photos` and the storage bucket. Anyone can approve/delete via the API, and all events are listed to everyone. Fine for demos; before real events add host sign-in (Supabase Auth), a per-event host secret or owner column, and tighten policies (guests: insert photos and read approved ones only; hosts: moderate their own events). Hosts' dashboard/moderation routes are currently unprotected.

**Testing status:** the live path was tested only against a **stand-in server** (a Playwright route handler imitating PostgREST and Storage, shared by two browser contexts as "two devices"): 18/18 checks passed (event creation, column mapping, upload to storage, waiting then approve, gallery and display read from storage URLs, auto-approve switch, delete removes row and file, events page, not-found, no page errors). It was **never run against a real Supabase project**, and the Realtime websocket was not exercised (only the 20 s refresh and refetch-on-load paths). **[UNVERIFIED]** against real Supabase: policies, Realtime, CORS for face scanning of storage images (public bucket images normally allow it), RLS/Realtime interplay. Demo mode regressions passed (approval flow 12/12, editor+collage 18/18).

## 8. Features built and how they work

### 8.1 Landing, wizard, dashboard, guest, moderation, display
Built and visually checked with headless Chrome during development. Landing has orbit hero, story, how-it-works, occasions grid, live wall section, final CTA. Registration wizard step 3 copy says approval can be switched later from the dashboard.

### 8.2 Face search (in-browser AI)
- Library: `@vladmandic/face-api`, lazy-loaded (`import()`) only when needed (~330 KB gzipped chunk). Backend `webgl`, falls back to `cpu`.
- Models: TinyFaceDetector (detect), FaceLandmark68 (align), FaceRecognition (128-d descriptor). Served from `public/models`, loaded from `${import.meta.env.BASE_URL}models`.
- Matching = Euclidean distance between descriptors; lower is more alike. Thresholds (`STRICTNESS` in `faces.js`): **strict 0.45, balanced 0.52, loose 0.60**.
- Selfie detection: inputSize 416, minScore 0.5. Event-photo scan: inputSize 608, minScore **0.25** (lowered from 0.4 because a small second face in a group photo was missed), minimum face width 32 px.
- Descriptors of event photos are cached in memory and in localStorage `afterglow:faces:v1`. **Selfies are kept in memory only** (privacy claim shown to users: "Your selfie stays on your device"; true for this implementation, nothing is uploaded).
- UI: `Gallery.jsx` banner "Find your photos" → `FindMeSheet.jsx` (steps: intro → camera/file → review → scanning) → tabs "Everyone's photos" / "My photos", Strict/Balanced/Loose radiogroup, Clear, "Add or change selfies". `Lightbox.jsx` for viewing/downloading.
- Camera needs **https or localhost** (Vercel gives https). File-upload selfie works regardless.
- Exports `faces.js` exposes (keep if moving server-side): `loadEngine`, `detectFaces`, `scanPhotos`, `matchPhotos`, `distance`, `STRICTNESS`, `loadFileImage`, `toCanvas`, `faceThumb`, `loadImage`.

### 8.3 Approval handling (latest work; the bug the user reported)
**User report:** they uploaded their own photo as a guest in the demo; it did not appear on the screen or in the guest gallery.
**Root cause (reproduced):** not an upload failure. The event they used (`ananya-rahul`) has `autoApprove: false`, so the photo got status `waiting`, which is hidden from Gallery/Display by design. Also the wizard copy was misleading and the guest got no feedback about pending photos.
**Fixes implemented:**
1. `src/lib/mine.js` (new): `readUploads(eventId)` → Set of ids from localStorage `afterglow:mine:<eventId>`; `rememberUploads(eventId, ids)` (keeps last 200).
2. `EventStore.addPhotos` returns ids; `Guest.jsx` calls `rememberUploads` after upload.
3. `Gallery.jsx`: shows a `role="status"` notice "Your photo is / N of your photos are waiting for {host} to approve…" with thumbnails, for this browser's own `waiting` photos.
4. `Dashboard.jsx`: `role="switch"` toggle (aria-label "Show new photos straight away") calling `setAutoApprove`, status text, and an "Approve all N waiting" button calling `setStatus(event.id, waiting ids, 'approved')`. Turning the switch on only affects photos uploaded afterwards.
5. `RegistrationWizard.jsx`: step 3 copy updated.

**Verification:** `npm run build` passes. A Playwright (headless Chrome) script `approval_flow.py` passed **12/12**: manual-approval upload is `waiting`; absent from gallery; notice shown; "Approve all 10 waiting" appears; approve-all clears queue; photo then in gallery (count 20→30) and on `/display`; switch off→on; new upload with switch on is `approved` immediately and appears in gallery with no notice; no page errors.

### 8.4 Photo editor and collage maker (added after 8.3)
Both run fully in the browser on `<canvas>`. **No backend, nothing uploaded; results are downloaded as JPEG** (`Share` button appears only where `navigator.canShare` exists). They do not save anything back to the event.
- **Editor** (`pages/Editor.jsx`, `lib/imageEdit.js`): opened from the gallery lightbox "Edit" button (`Lightbox` prop `editBase`). Controls: looks (Original, Warm, Golden, Cool, Vivid, Soft, Vintage, Noir), sliders for brightness, contrast, saturation, hue, warmth, fade, vignette (double-click a slider to zero it), rotate left/right, flip, press-and-hold Compare, Reset, Download. Pipeline is a manual per-pixel loop (hue matrix, saturation, brightness/contrast, warmth, fade, vignette), not CSS/canvas `filter`, for Safari consistency. Preview uses a 1000 px copy; export renders up to 2400 px at JPEG 0.92. **No crop, no text, no stickers.**
- **Collage** (`pages/Collage.jsx`, `lib/collage.js`): opened from the gallery "Make a collage" button, which passes `state.mineIds` (face-search matches) so a "My photos" tab appears. Pick up to 6 photos (pick order = cell order). Formats: Story 1080x1920, Post 1080x1350, Square 1080x1080, Wide 1920x1080. Layouts depend on photo count (1-6; defined in `LAYOUTS` in normalized 0..1 cells). Options: background colour (6), spacing, rounded corners, optional caption (prefilled with event name, Cormorant Garamond), and a Story "keep clear of story buttons" safe-area toggle (210 px top, 280 px bottom). Crops lean toward the top of each photo (faces).
- **Image loading limit:** both use `loadImage` from `lib/faces.js` (crossOrigin=anonymous). Remote stock demo photos (loremflickr) may be blocked by CORS; the editor then shows "can't be edited" and the collage shows grey cells with a notice. Guest-uploaded photos (data-URLs) always work. **[UNVERIFIED]** how many stock demo photos load online.
- **Verification:** headless Chrome script passed 18/18 (editor sliders change pixels as expected, saturation -100 is grey, rotate swaps dimensions, download is a JPEG, reset restores; collage picker, all 4 format sizes, layout switching, JPEG download, no page errors). **Not tested:** real phones, Safari, very large photos, the Share button.
- `npm run lint` shows 2 pre-existing errors in `FindMeSheet.jsx` (rules-of-hooks, `useSource`) and several warnings; build passes. Not introduced by this work, not yet investigated.

### 8.5 Invitations (replaces "QR code first" on the host dashboard)
**Why:** hosts (and people trying the demo) were confused by a QR code on the host page. The primary way to reach guests is now an invitation they receive as a message; the QR code is only for guests already at the venue.
- **Dashboard** (`components/InviteCard.jsx`, used by `Dashboard.jsx` instead of the old QR card): shows a preview of the invitation, an editable message (built by `inviteMessage(event)` in `lib/invite.js`: name, host, date, location, description up to 240 chars, and the link), buttons for WhatsApp (`https://wa.me/?text=`), Email (`mailto:`), Text message (`sms:`), and "More apps" (Web Share API, shown only where `navigator.share` exists; otherwise "Copy message"), plus Copy link. The message follows event edits until the host edits the text by hand. The QR code (`QRCodeCard` with the new `bare` prop) sits in a collapsed "QR code for the venue" section and still points to the **guest upload page**, not the invitation.
- **Invitation page** (`pages/Invite.jsx`, `/events/:eventId/invite`): public, no site navigation. Shows "You're invited", name, host, date, location, description, then "Add your photos" (to `/guest`), "See the photos" (to `/gallery`) and "Add to my calendar" (downloads an all-day `.ics` made by `icsFor`, no time-of-day field exists on events). For `status: 'ended'` events the upload button and calendar link are hidden. Unknown id shows NotFound ("invitation").
- **Known limit:** the site is a single-page app, so a link pasted into WhatsApp shows the site's generic title/image preview, not the event's. That is why the message text itself carries the event details. Per-event link previews would need server-side rendering or a Vercel edge function (not built).
- **Verification:** headless Chrome script passed 15/15 in demo mode (message contents, WhatsApp/Email/SMS links, QR collapsed then opens, editing the message changes the sent text, invitation page content on a phone-sized screen, calendar file valid, both buttons lead to the right pages, ended event, unknown id, no page errors). **Not tested:** real WhatsApp/Email/SMS apps opening, the native share sheet, live mode (Supabase) for this page, importing the .ics into an actual calendar.
- Fixed during build: the invitation card was hidden under the header photo because positioned elements paint above non-positioned ones; the card has `relative z-10`.

## 9. Known limitations / honesty list

1. Demo mode has no shared backend; cross-device flows only work in live mode (section 7), which is untested against real Supabase.
2. Demo/stock photos come from `loremflickr.com` (keyword images) with an optional local override `public/photos/<type>-<1..6>.jpg` (the app does NOT ship a `public/photos` folder; `README.md` explains naming). **[UNVERIFIED]** that the remote images load offline or on every network; fallback gradient covers failures.
3. Face accuracy was verified only on test images (scikit-image `astronaut`/`camera`, a synthetic group photo). **Not** tested on diverse real faces, skin tones, masks, low light, or large events. Speed on real phones with hundreds of photos is **unmeasured**.
4. Face matching cannot be perfect; the UI says so. Cross-origin remote images may block pixel reads for scanning; unreadable photos are counted ("N photos couldn't be checked").
5. Face recognition = biometric processing. Before a public launch with real guests consider consent, privacy policy, and laws (e.g., India DPDP Act, GDPR). Currently nothing leaves the device.
6. Sign-in page is UI only; there is no real auth. Anyone with the URL can open any host page.
7. The latest approval changes (section 8.3) are in `afterglow-v3.zip`; the user was told to copy the changed files over their folder, test with `npm run dev`, then commit and push. **[UNVERIFIED]** whether they have done so.

## 10. History of notable bugs and fixes (so they are not reintroduced)

- `Photo` with an `absolute` className was overridden by an added `relative` → `Photo.jsx` now skips `relative` if className contains `absolute`/`fixed`; also has a `fit` prop; gradient fallback uses unsigned shifts (`>>>`) to avoid negative palette index.
- Landing: headline overlapped by orbit photos (hero content z-index raised, headline widened); Occasions grid misaligned (rewritten, wedding card 2×2); WallSection collapsed height (LivePhotoWall wrapped in absolute inset-0 container); mobile guest header overlap (no negative margin on Guest `main`, uses `pt-2`).
- `LivePhotoWall` could pick duplicates on refill → slots refilled one at a time.
- `HeroOrbit` restarted on resize → dimensions moved into refs.
- `useEvent` uses module constant `NO_PHOTOS = []` to avoid a new array every render.
- Git: a `vercel.json` placed under the wrong name caused "nothing to commit"; fixed on the user's side with PowerShell rename.
- Face scan threshold lowered 0.4 → 0.25 for small faces (verified all faces found in test group).

## 11. How to run, build, deploy

```
npm install
npm run dev        # http://localhost:5173 (port may differ)
npm run build      # output in dist/
npm run preview
```
Deploy: push to GitHub; in Vercel import the repo, Framework preset **Vite**, build command `npm run build`, output `dist`, root directory = the folder containing `package.json` (`memorywall` if the repo root is its parent). `vercel.json` must sit next to `package.json`. Vercel redeploys automatically on each push.

Git commit hygiene: `git add .`, `git commit -m "<msg>"`, `git push`.

## 12. Testing approach used (reproducible)

Playwright (Python) with system Chrome (`/usr/bin/google-chrome`, `--no-sandbox`) against `vite preview` on port 4173 (or dev on 5174). Use `localStorage` keys above to inspect state (`afterglow:v1`). Guest selector notes: file input is `input[type=file]:not([capture])`; name field placeholder "Your name"; buttons "Continue", "Share Memories"; success text "Thank you". These scripts live only in the original sandbox's scratchpad (not in the project). **[UNVERIFIED]** they exist on another machine; recreate if needed.

## 13. Roadmap / ideas (none of these are built)

1. **Host authentication and tighter database rules** (Supabase Auth); the Supabase data layer itself is built (section 7).
2. Host toggle to disable guest gallery / face search per event.
3. Possible extras for editor/collage (not requested yet): crop, text/stickers, saving edits/collages back to the event (needs the backend), "AI auto-collage" that picks photos for you.
4. Reference-video-style editing (mentioned in the user's project notes; not specified in this build).
5. Server-side face matching (keep the `faces.js` export signatures).
6. Real auth for host pages.

## 14. Rules for the next LLM (anti-hallucination checklist)

- **Open files before editing; never invent paths, components or props.** The file map in section 5 is complete as of this handoff.
- Tailwind is **v3** (config in `tailwind.config.js`); do not use v4-only syntax.
- Keep the burgundy/cream/gold design tokens and fonts; reuse `Button`, `Photo`, existing tokens.
- Do not claim live mode works against real Supabase until it has been tested there. Do not claim face search was tested on real-world data.
- If you change data shape, update `mock.js` seed, `EventStore.jsx`, and any page reading it. `localStorage` holds old shapes for existing users: bump the key (`afterglow:v1` → v2) or migrate.
- After changes: run `npm run build` and `npm run lint` and report actual output; say "not tested" when you did not test.
- Ask the user before large changes (e.g., adopting a backend), since the user is learning and pushes via GitHub + Vercel manually.
