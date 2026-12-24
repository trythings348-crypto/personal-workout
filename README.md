# Workout OS v5.2.1
Mobile-first iPhone PWA (React + Vite + Recharts + Supabase) with a localStorage fallback when Supabase is not configured.
```
npm install
cp .env.example .env    # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (optional)
npm run dev
```
Deploy on Vercel: set the two env vars, run `supabase-v41.sql` once in the Supabase SQL editor, build `npm run build`, output `dist`. See RELEASE_NOTES.md.
Design tokens live in `src/styles/tokens.css`. For the next release, change the version in `package.json`, `public/manifest.json`, `src/version.js` and `public/sw.js` (VERSION and CACHE) together.
