// Supabase connection. Live mode switches on when both env values are set
// (.env.local locally, Environment Variables on Vercel). Otherwise the app uses
// the browser-only demo store in mockApi.js.
//
// The library is loaded on demand, so demo mode doesn't download it.

export const LIVE = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

let clientPromise = null;

export function getClient() {
  if (!LIVE) return Promise.reject(new Error('Supabase is not configured.'));
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    );
  }
  return clientPromise;
}
