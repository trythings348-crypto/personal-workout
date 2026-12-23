# Athlete OS v4.1.2 release notes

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

## 6. v4.1.1 patch (nothing from v4.1 was removed)
- Run `supabase-v41-recovery.sql` after `supabase-v41.sql` (adds `recovery_templates` and `daily_goals`). The app works without it: recovery data stays on the device and a toast says so.
- New files: `src/components/AnatomyFigure.jsx`, `src/components/WeeklyBodyCard.jsx`, `public/anatomy/body-front.png`, `public/anatomy/body-back.png`, `supabase-v41-recovery.sql`. Replace `src/App.jsx`, `src/supabaseClient.js`, `public/sw.js` (cache key `athlete-os-v4.1.1`), `package.json`.
- Anatomy: all muscle thumbnails (pickers, feed, summaries, template chips) now use cropped anatomy images lit in blue, with an SVG fallback if the PNGs are missing. Standard muscle ids: chest, front_delts, side_delts, biceps, forearms, abs, obliques, quads, adductors, tibialis, traps, rear_delts, lats, lower_back, triceps, glutes, hamstrings, calves. Old names map automatically (Neck and Upper Back map to traps, Abductors to glutes); saved history is not rewritten.
- Home: rotatable Muscle map (drag, Front/Back/Flip, This Week or 14 Days, tap a muscle for sets, last trained, top exercises and recovery) and a Today's Goals recovery checklist. The earlier goals-from-templates card is now titled Today's workouts.
- Templates: Recovery Protocol tab with create, edit, reorder, duplicate, delete and Add to Today's Goals. The default Swim + Sauna + Mobility protocol is seeded once.
- Limits: the 3D effect is CSS (two faces), so it is a 2.5D flip, not a mesh; `Viewer` is a prop so a .glb viewer can replace it. Zones are ellipses calibrated to the supplied figure, so tune `FRONT_Z` and `BACK_Z` if you swap images. Safari can ignore blend modes inside 3D transforms, so keep the PNG backgrounds pure black (the included ones are).

## 7. v4.1.2: real 3D body model
- The Home and Stats muscle map is now a WebGL model (three.js, pinned at 0.160.0). The silhouette of your front and back photos is inflated into a closed 3D body, wrapped with both photos, and lit with key, fill and rim lights; photo shading becomes muscle relief. Drag rotates freely with inertia, then settles on front or back; vertical drag tilts; Front, Back and Flip animate. Weekly highlights are glowing textures on the body, and taps are ray-cast to muscles.
- New files: `src/components/BodyModel3D.jsx`, `src/components/bodyGeometry.js`. Replace `src/App.jsx`, `src/components/WeeklyBodyCard.jsx`, `public/sw.js` (cache `athlete-os-v4.1.2`), `package.json`, `package-lock.json`; run `npm install` (adds `three`).
- The model is built on the device from `public/anatomy/body-front.png` and `body-back.png`, so it is a sculpted relief of the photographed figure, not a hand-modelled mesh: side views are rounded and plausible but not anatomically exact. For a sculpted mesh, pass a different `Viewer` component to `WeeklyBodyCard`.
- If WebGL or the PNGs are unavailable, the previous CSS flip viewer is used automatically.

## 8. v4.1.3: set-by-set exercise cards (template builder and live workout)
- One shared exercise card for both screens: round muscle thumbnail, blue exercise name, a menu (Replace Exercise, Move Up and Down, Muscles, History, exercise type, superset label, Remove Exercise), `Rest` pill (OFF to 5 minutes or custom), `Note` pill, and a SET | PREVIOUS | KG | REPS table (plus a checkmark column in a live workout). Tap the SET badge to change a row to W (warm-up), numbered working, D (drop) or F (failure), or remove it; swipe a row left to delete. `+ Add Set` clones the last working set.
- Live workout: top bar with minimize chevron, blue duration, rest clock and Finish, then a Duration / Volume / Sets bar with a mini front and back body that lights the muscles trained so far. Checking a set starts that exercise's rest timer if Rest is on. Minimizing keeps the workout running behind a "Resume workout" bar on Home. Interval timer, blocks, notes and the review screen (sRPE, muscle split) are unchanged. Settings holds the default rest for new exercises, the manual rest length, and whether warm-ups count toward the Sets total (default: working sets only).
- Data: template exercises now store `restSeconds`, `note` and `sets: [{ id, type, kg, reps, ... }]` (`weight`, `warm`, `drop`, `fail` are kept in sync so history, PRs and sync keep working). Older templates in Supabase or localStorage with flat `sets: 3, reps: 10` are converted automatically on load and on save. No SQL changes are needed: structured sets live inside the existing template JSON, and `sets.set_type` now also records `failure`.
- Replace `src/App.jsx`, `src/supabaseClient.js`, `public/sw.js` (cache `athlete-os-v4.1.3`) and `package.json`.
