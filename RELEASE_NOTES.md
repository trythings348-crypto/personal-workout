# Athlete OS v4.1 release notes

## 1. Run in Supabase first
Run `supabase-v41.sql` once in the SQL editor. It is idempotent, includes everything from v1 to v4 (so earlier scripts are no longer needed), and adds `daily_metrics`, `muscle_media`, `sets.secondary_muscles`, the `muscle-media` storage bucket, and RLS policies for the anon role (needed for the iPhone Shortcut POST). It never changes or deletes existing rows.
Assumes `workouts.id` is a uuid and that `personal_records.exercise_name` and `schedule.day_of_week` are unique.

## 2. Files to replace or add in GitHub
Replace: `src/App.jsx`, `src/supabaseClient.js`, `src/main.jsx`, `index.html`, `package.json`, `package-lock.json`, `public/manifest.json`, `public/sw.js`, `README.md`.
Add: `supabase-v41.sql`, `RELEASE_NOTES.md`, `public/icon-180.png`, `public/icon-192.png`, `public/icon-512.png`, `vite.config.js` (if missing), `.env.example`, `.gitignore`.
Delete if present: `supabase-v4.sql`, `index.html.snippet`, `supabase/migration_v3_1.sql`, and the old `supabase*.sql` files.
Vercel: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, redeploy.

## 3. What is new
OLED black theme with a floating glass nav pill (Home, Workout, Calendar, Stats, Profile). Home: readiness ring with check-in sheet, steps card, bodyweight trend with quick weigh-in, weekly hybrid load bar with 4-week delta, today's goals from templates, recovery toggles, and a recent-workouts feed with muscle split. 21-muscle picker with primary (100%) and secondary (50%) attribution, stylized blue-highlight avatars, custom muscle images (Supabase Storage, local fallback), per-workout muscle split excluding warm-ups. Apple Health steps via an iPhone Shortcut (Profile > Apple Health sync). Garmin .tcx/.gpx/.csv import (Profile and the Conditioning tab). All v3.1 features are kept.

## 4. Known limits
- Search and notification icons in the top bar are not built.
- Avatars are stylized figures, not detailed anatomy; use Muscle images to replace them.
- Steps arrive only if you set up the Shortcut; the app cannot read Apple Health directly. Shortcut automations run on iOS's schedule.
- Garmin CSV distance is read as km; GPX has no calories. Heart-rate fields are stored on the Conditioning block.
- Readiness is a simple formula (sleep 40, energy 35, soreness 25), not a clinical score.
- The anon policies are open until you add sign-in. Do not store sensitive data.
- Legacy muscle names (Quads, Abs/Core, Back, Shoulders) are mapped to the new list when displayed; saved data is not rewritten.

## 5. v4.1 additions (nothing from v4 was removed)
- Interval timer in a session (work / rest / rounds, timestamp-based so it survives screen lock; completed rounds auto-log to Sprints and, on cloud sync, one `sets` row per round). Plyometric exercise modes Height (cm) and Broad (m) with Height and Distance PR medals. Session RPE 1 to 10 on the review screen; load = minutes x sRPE stored in `workouts.session_load`.
- Stats: Heatmap (front and back body, 7-day effective working sets, tap for count and last trained date; also on Home) and ACWR (gauge with zones plus a 28-day trend; pill on Home beside the weekly load bar).
- SQL: `supabase-v41.sql` (replaces `supabase-v4.sql`) adds `workouts.session_load`, `srpe`, `intervals` and `sets.height_cm`, `distance_m`, `work_sec`, `rest_sec`.
- Limits: ACWR uses duration x 5 (or volume/100) when no sRPE is set, and reads high until about 4 weeks of history exist. The body map is a stylized figure. Interval phase changes are visual only (iPhone Safari does not allow vibration or background audio from a web page). Plyo PRs are detected from history and not written to `personal_records`.
