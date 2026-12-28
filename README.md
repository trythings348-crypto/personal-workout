# Workout OS v5.5.1
Mobile-first iPhone PWA (React + Vite + Recharts + Supabase) with a localStorage fallback when Supabase is not configured.
```
npm install
cp .env.example .env    # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (optional)
npm run dev
```
Deploy on Vercel: set the two env vars, run `supabase-v41.sql` once in the Supabase SQL editor, build `npm run build`, output `dist`. See RELEASE_NOTES.md.
Design tokens live in `src/styles/tokens.css`. For the next release, change the version in `package.json`, `public/manifest.json`, `src/version.js` and `public/sw.js` (VERSION and CACHE) together.

## Garmin sync
1. Run `supabase-garmin.sql` once in the Supabase SQL editor.
2. In Garmin Connect on the web, create a Personal API key (Settings, Personal API Key). It is shown once and it expires.
3. In Vercel, add `GARMIN_PERSONAL_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `CRON_SECRET`. Never start these names with `VITE_`. Then redeploy.
4. In the app: Profile, Integrations, Sync Garmin Now.

`api/garmin-sync.js` runs on Vercel only, so `npm run dev` has no Garmin sync.
