# Afterglow

Event photo-sharing frontend: React + Vite + Tailwind + Framer Motion + Lucide.

    npm install
    npm run dev

Routes: `/`, `/events`, `/events/new`, `/events/register`, `/events/:id`,
`/events/:id/guest`, `/events/:id/moderation`, `/events/:id/display`, `/signin`.

Photos: drop your own images in `public/photos` named `<type>-1.jpg` ... `<type>-6.jpg`
(wedding, birthday, anniversary, graduation, babyshower, engagement, party, corporate,
other, festival). They take priority over the demo stock photos.

Data modes: with no environment values the app runs in demo mode (`src/api/mockApi.js`, `src/api/realtime.js`, data in the browser).
With `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set it uses Supabase (`src/api/db.js`, schema in `supabase/schema.sql`).
Setup steps: `SUPABASE_SETUP.md`.

## Find my photos (face matching)

Guests open `/events/:eventId/gallery`, take or upload a selfie, and see only the photos they appear in.

- Runs in the browser with face-api (TensorFlow.js). The selfie is never uploaded or stored.
- The model files live in `public/models` (about 7 MB) and the library loads only when a guest taps "Find my photos".
- Code: `src/lib/faces.js` (detection, scanning, matching), `src/lib/useFaceSearch.js` (state),
  `src/components/FindMeSheet.jsx` (selfie flow), `src/pages/Gallery.jsx` (page).
- Matching strictness (Strict / Balanced / Loose) is set in `STRICTNESS` in `faces.js`.
- To move matching to a server later, keep the three exports the UI uses: `detectFaces`, `scanPhotos`, `matchPhotos`.

## Photo editor and collage maker

Both run in the browser and download a JPEG. Nothing is uploaded.

- Editor: open a photo in the gallery, tap Edit (`/events/:eventId/edit/:photoId`). Code: `src/pages/Editor.jsx`, `src/lib/imageEdit.js` (add a slider by adding an entry to `CONTROLS` and handling it in `applyAdjust`).
- Collage: "Make a collage" in the gallery (`/events/:eventId/collage`). Code: `src/pages/Collage.jsx`, `src/lib/collage.js` (formats in `FORMATS`, layouts in `LAYOUTS`).
- Sample stock photos from outside sites may be blocked from editing; photos guests upload always work.

## Invitations

The host dashboard sends guests an invitation (WhatsApp, email, text or copy), which opens `/events/:eventId/invite` with the event details and a button to the photo upload page. The QR code is kept for the venue. Code: `src/components/InviteCard.jsx`, `src/pages/Invite.jsx`, `src/lib/invite.js`.
