# Turning on the shared database (Supabase)

Without these steps the app still works in **demo mode** (data stays in each browser).
With them, photos, approvals and events are shared between every phone and laptop.
Screens can change names slightly over time; the steps below describe what to look for.

## 1. Create the project (about 3 minutes)

1. Go to supabase.com and sign in (GitHub login is fine).
2. Click **New project**. Choose your organisation, then:
   - **Name:** afterglow
   - **Database password:** click Generate and save it somewhere. You won't need it for this app.
   - **Region:** the closest to your guests (for India, Mumbai).
   - **Plan:** Free.
3. Click **Create new project** and wait until the dashboard finishes loading.

## 2. Create the tables and photo storage

1. In the left menu open **SQL Editor** and click **New query**.
2. Open `supabase/schema.sql` from this project, copy everything, paste it in, click **Run**.
3. You should see "Success. No rows returned". Running it again is harmless.
4. Check: **Table Editor** lists `events` and `photos`; **Storage** lists a bucket called `photos`.

## 3. Copy two values

Open **Project Settings > API** (it may be labelled **API Keys** / **Data API**).
- **Project URL**, like `https://abcdxyz.supabase.co`
- **anon** key (the long one under "Project API keys"), or the **publishable** key (starts `sb_publishable_`). Never use the `service_role` / secret key.

## 4. Run it on your computer

1. In the project folder (next to `package.json`) create a file named exactly `.env.local`:
   ```
   VITE_SUPABASE_URL=https://abcdxyz.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key-here
   ```
   On Windows, make sure it is not saved as `.env.local.txt` (turn on "File name extensions" in File Explorer). The file is ignored by git on purpose.
2. Stop `npm run dev` if it is running and start it again. Changes to this file need a restart.
3. Open the site. The "Reset sample data" line on the Events page disappears, and the list starts empty. That means live mode is on.

## 5. Test it across two devices

1. Create an event on your laptop.
2. Open the guest link on your phone (the QR code on the dashboard). Camera on phones needs https, so test the camera on the hosted site; file upload works anywhere.
3. Upload a photo on the phone. On the laptop open the event: it shows as waiting. Click Approve.
4. Open the Display page on the laptop: the photo appears. Open the gallery on the phone: it is there too.

## 6. Put it on the hosted site (Vercel)

1. Vercel > your project > **Settings > Environment Variables**.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the same values (tick Production, Preview and Development).
3. **Deployments** > the latest one > **...** > **Redeploy**. These values are built into the site, so a new deployment is required after changing them.
4. Commit the new code as usual: `git add .`, `git commit -m "Add Supabase database"`, `git push`.

## Things to know

- **Not secure yet.** There are no host accounts. The anon key is visible in the website's code (that is normal), and the rules in `schema.sql` let anyone with it read, approve and delete. Fine for a demo and friends; add host sign-in and stricter rules before a real public event.
- **Every event is listed to everyone** on the Events page. The host's email is never stored in the database.
- **Free plan limits:** about 1 GB of photo storage, and projects pause after a week with no activity (you can resume them in the dashboard).
- **Live updates** use Supabase Realtime. As a safety net the app also refreshes every 20 seconds.
- To go back to demo mode, remove the two values and restart.
