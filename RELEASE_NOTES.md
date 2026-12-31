# Workout OS v6.2 release notes
Newest release: section 28.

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

## 9. v4.1.4: calendar fix, exercise library, exercise records, calmer Home
**SQL:** nothing new. Pinned notes use the `exercise_notes` table already created by `supabase-v41.sql`; custom exercises are stored in the existing `profile` JSON.

**Replace:** `src/App.jsx`, `src/supabaseClient.js`, `src/components/WeeklyBodyCard.jsx`, `public/sw.js` (cache `athlete-os-v4.1.4`), `package.json`, `package-lock.json`, `README.md`, `RELEASE_NOTES.md`.
**Add:** `src/data/exercises.js`, `src/components/ExercisePickerModal.jsx`, `src/components/ExerciseDetailSheet.jsx`.

- Calendar: the day markers shared the class names `.dots` and `.ring` with other components, which stretched every cell. Markers have their own names now and both grids use `repeat(7, minmax(0, 1fr))`.
- Exercise library: 283 exercises. Every lookup (PREVIOUS, PRs, history, notes, charts) goes through a stable `exerciseId`. Clear older names such as "Bench press", "Squat" and "RDL" resolve to their catalog entry; ambiguous ones such as "Leg curl" keep their own separate history.
- Home: top bar, three metrics, quick start, Today's Goals and Weekly Muscle Map. Moved: readiness, bodyweight and recovery habits to Stats > Daily; the workout feed to Stats > Log; session mix to the This Week sheet and Stats > ACWR; today's scheduled workouts to the Workout tab.
- Home shows "Building" instead of a load warning until 3 weeks of history exist.
- Failure sets are now saved to `sets.set_type` as `failure` (v4.1.3 saved them as `working`).
- Sheets render at page level, so they are no longer trapped inside blurred cards.
- Limits: exercises tracked by distance (carries, sleds) log metres and seconds, not load.

## 10. v4.1.5: anatomical 3D muscle model
- The Weekly Muscle Map (Home and Stats > Heatmap) now uses a real anatomical mesh with separate muscles, adapted from BodyParts3D, instead of the body inflated from photos. Highlights and taps follow the actual muscle shapes.
- **Add:** `public/anatomy/body.bin` (1 MB, loaded once), `public/anatomy/LICENSE.md`. **Replace:** `src/components/BodyModel3D.jsx`, `src/App.jsx`, `public/sw.js` (cache `athlete-os-v4.1.5`), `package.json`, `package-lock.json`, `README.md`, `RELEASE_NOTES.md`. **Delete:** `src/components/bodyGeometry.js`. No SQL.
- Licence: the model is CC BY-SA 2.1 Japan. Keep the credit line at the bottom of Profile.
- Needs iOS 16.4 or later; older versions show the previous flat viewer. Muscle proportions are enlarged for readability, and the lumbar tendon area is shown as lower back.

## 11. v4.1.6: Pass 1 (data safety and workout flow)
**SQL (optional):** `supabase-v416.sql` adds `daily_metrics.resting_hr`. Nothing breaks without it.
**Replace:** `src/App.jsx`, `src/supabaseClient.js`, `src/data/exercises.js`, `public/sw.js` (cache `athlete-os-v4.1.6`), `package.json`, `package-lock.json`, `README.md`, `RELEASE_NOTES.md`. **Add:** `src/syncQueue.js`, `supabase-v416.sql`.
- C1: every cloud write is queued on the phone first and removed only after Supabase confirms it. Retries run when the signal returns, when the app is reopened, and every 30 seconds while it is open. The top bar shows "N waiting"; tap it for details. Workout saves are safe to repeat (no duplicate sets), and a late sync never lowers a record. On first launch, workouts stranded on the phone by earlier failed syncs are queued automatically. The app opens from the phone's copy, so weak signal no longer blocks launch.
- A1: previous numbers show as grey hints; ticking accepts them. A set without the numbers it needs cannot be ticked.
- A4: swipe left reveals Delete; deleting offers Undo. A5: Finish asks about unticked sets. A6: template edits are kept as a draft; Cancel asks only if something changed.
- C2: no bottom nav in a workout, review, summary or template editor. A Resume bar appears on every tab while a workout is collapsed. C4: toasts sit at the bottom and above the keyboard. C5: 16px note field.
- D2: summary screen after saving. D5: "Daily step target". D6: RPE and notes only in Review; resting HR is in the daily check-in (Stats > Daily) and is copied onto that day's workouts.
- B3: exercises complete automatically. B4: two-line names with a grey subtitle. B6: records appear only when earned.

## 12. v5.0.0: Pass 2 and the new design system
**SQL:** nothing new to run. No table or column was changed. If you skipped `supabase-v416.sql` (optional resting heart rate column), it still applies.
**Install:** replace everything in the repo with this folder. Delete `public/anatomy/body-front.png`, `body-back.png` and `public/anatomy/README.md` if they remain. Keep your Vercel environment variables.
**Cache:** `workout-os-v5.0`, version 5.0.0.

New files: `src/styles/tokens.css`, `src/styles/app.css`, `src/version.js`, `src/lib/assets.js`, `src/lib/device.js`, `src/components/{icons,Sheet,RestBar,StepperBar,TrendChart}.jsx`, `public/anatomy/{thumbs/*,fig-*.webp,ids-*.png}`, `public/icon-maskable-512.png`.

- Design: all older theme layers were removed from `App.jsx` and replaced by one stylesheet built on tokens. System font (no Google Fonts request). One muscle color scale and one thumbnail style everywhere. One chart component.
- A2 rest bar: -15s, +15s, Skip, survives a reload, flash and beep at zero. A3 stepper bar above the keyboard. A8 screen stays on during a workout (Profile > Appearance).
- C6: a new version waits for "Update ready", which never shows while a workout is open.
- D1: Edit and Delete are in the three-dot menu of every saved workout (Calendar and Stats > History). Medals and records of the affected exercises are recalculated from your whole history. Works offline. Deleting needs a delete policy on `sets` and `workouts`; the policies in `supabase-v41.sql` include it.
- D3: Stats has History, Strength, Muscles, Load & Recovery. D4: the live workout opens over any tab. D7: Profile has Body, Integrations, Appearance, Backup. Import adds missing items and changes nothing that exists.
- Daily check-ins now send only the fields you changed, so an old step count on the phone cannot overwrite a newer one from the iPhone Shortcut. Cloud data also refreshes when the last load is more than 5 minutes old.

Known limits: iOS gives web apps no way to alert while the phone is locked, so the rest alert plays only with the app open, and the silent switch mutes it. A record that exists in Supabase without its workout is replaced when you edit or delete a workout with that exercise.

## 13. v5.0.1: Supabase URL fix
**SQL:** none. **Cache:** `workout-os-v5.0.1`.
**Changed:** `src/supabaseClient.js`, `src/App.jsx`, `src/version.js`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `README.md`, `RELEASE_NOTES.md`. **Added:** `src/lib/supabaseUrl.js`.
- Cause: `VITE_SUPABASE_URL` in Vercel contained `/rest/v1/`, and the Supabase client adds `/rest/v1` itself. The URL is now cleaned when the app starts, and every request path is checked before it is sent.
- The queue format is unchanged. Waiting items hold only data, never an address, so they sync as they are.
- On the first successful load from a project, everything that exists only on the phone (workouts, templates, records, notes, check-ins, goals, protocols, profile, weekly plan, muscle images) is queued before the cloud copy is used. The waiting count can rise briefly.
- Profile > Integrations: the Supabase URL and anon key are editable, tested before saving, and stored on the phone. They override the Vercel values on that phone only. Reset this phone keeps them.
- iPhone Shortcut: if its URL has `/rest/v1/` twice, copy the new one from the Apple Health card.

## 14. v5.1.0: visual redesign
**SQL:** none. **Cache:** `workout-os-v5.1`. No change to `src/supabaseClient.js`, `src/syncQueue.js`, `src/lib/supabaseUrl.js`, `src/lib/device.js` or `src/data/exercises.js`.

File manifest
- Batch 1, foundation: `src/styles/tokens.css`, `src/styles/app.css`, `src/lib/theme.js` (new), `src/data/anatomyPaths.js` (new), `src/components/ExerciseMuscleThumb.jsx` (new), `src/components/AnatomyFigure.jsx`, `src/components/icons.jsx`, `src/components/BodyModel3D.jsx`
- Batch 2, Home: `src/App.jsx`, `src/components/WeeklyBodyCard.jsx`
- Batch 3, workout and templates: `src/App.jsx`, `src/components/RestBar.jsx`
- Batch 4, everything else: `src/App.jsx`, `src/components/TrendChart.jsx`, `src/components/ExercisePickerModal.jsx`, `src/components/ExerciseDetailSheet.jsx`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`
- Delete: `public/anatomy/thumbs/`, `public/anatomy/fig-front.webp`, `fig-back.webp`, `ids-front.png`, `ids-back.png`

What moved
- The 3D muscle model opens from the 3D button on the Weekly Muscle Map. The 14-day range is in Stats > Muscles.
- In a workout, the manual rest timer is in each exercise's Rest pill and below the exercise list. The live muscle figure and PR count are below the exercise list.
- Readiness, body weight and recovery habits are at the bottom of Stats > Load. The ACWR gauge was replaced by the chart.
- Uploaded muscle images are kept but off by default: Profile > Appearance > Use my images.

## 15. v5.2.0: pro features and reliability
**SQL:** none. **Cache:** `workout-os-v5.2`. Known issues: `AUDIT-v5.2.md`.

Delta file manifest
- Batch 1, new: `src/lib/training.js`, `src/components/ErrorBoundary.jsx`, `LogSheet.jsx`, `PlateCalculatorSheet.jsx`, `TrainingBlock.jsx`
- Batch 2, edited: `src/App.jsx`, `src/styles/app.css`, `src/supabaseClient.js`, `src/main.jsx`, `src/components/icons.jsx`, `RestBar.jsx`, `ExercisePickerModal.jsx`
- Batch 3, version and docs: `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`, `README.md`, `RELEASE_NOTES.md`, `AUDIT-v5.2.md`

Where new data is stored (no new columns)
- Quick Log: a row in `workouts` with session_type `Conditioning`; activity and time slot in the notes JSON.
- Protocol schedule: one extra element inside `recovery_templates.items`.
- One-off and dated recovery: `daily_goals` for that date. Training block: `profile.payload`. Rest per exercise and plate settings: this phone only.

Behavior changes
- Recovery sessions without an effort score no longer add to ACWR. This also applies to old ones, so the ratio can shift.
- Record toasts during a workout were replaced by badges on the set row.
- Protocols never edited in v5.2 appear every day in Today's Goals until you edit and save them.
- Superset labels are now set with Link as Superset instead of typing a letter.

## 16. v5.2.1: audit fixes H1, H2 and H3
**SQL:** none. **Cache:** `workout-os-v5.2.1`. C1 (sign-in and access policies) is not part of this release.
**New:** `src/lib/number.js`, `src/lib/storage.js`, `src/lib/backup.js`, `src/components/StorageBanner.jsx`.
**Edited:** `src/App.jsx`, `src/syncQueue.js`, `src/supabaseClient.js`, `src/lib/training.js`, `src/components/{ExerciseDetailSheet,StepperBar,PlateCalculatorSheet,LogSheet,TrainingBlock}.jsx`, `src/styles/app.css`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`, `README.md`, `AUDIT-v5.2.md`.

- H3: one parser, `parseDecimal`, reads every typed number. Fields turn a comma into a dot; reps, steps and heart rate accept whole numbers. A comma weight used to reach Supabase as 0. To repair an old workout, open it with Edit and tap Save: its volume and records are recalculated.
- H2: the backup holds the whole app, plus a workout in progress. Import adds only what is missing and shows a count per section.
  - Same id or same day entry: the phone wins. Check-ins: only empty fields are filled. Profile: only empty fields, except on a phone without workouts, where the starting values are replaced too.
  - Records are recalculated from workouts. A saved record is used only when it is better and its workout is not in the app.
- H1: when the phone cannot store something, the change stays in memory, still syncs, and is marked "Only in memory". A warning with Sync now and Export backup stays visible until a write succeeds.
- Profile > Backup shows the approximate storage used and lists unusually large items by name.

## 17. v5.3: progression targets and session modes
**SQL:** none. **Cache:** `workout-os-v5.3`. C1 (sign-in and access policies) is not part of this release.
**New:** `src/utils/progression.js`, `src/components/Progression.jsx`.
**Edited:** `src/App.jsx`, `src/components/{ExerciseDetailSheet,Sheet}.jsx`, `src/lib/backup.js`, `src/supabaseClient.js`, `src/styles/app.css`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`, `README.md`.

- Double progression: a rule per exercise (rep range, step, plateau window) gives one target on standard sessions. Default range 8-10 for compound lifts, 8-12 for the rest. Incomplete sets give no target. Timed, distance and jump exercises have none.
- Compound lifts are recognized by name, because the exercise library has no such field.
- Plateau: `STALLED` appears when estimated 1RM and reps at similar weight both failed to rise over the last 3, 4 or 5 standard sessions. Dismiss restarts the count.
- Session modes: Standard, Low Energy, Time-Crunched, Deload. The mode locks at the first ticked working set. Optional exercises that are not restored are not saved.
- Deload also lowers the grey suggested weights, because ticking an empty row accepts them. The PREVIOUS column still shows the real numbers.
- PREVIOUS, targets and plateaus use standard sessions only. Records, volume and ACWR count every session.
- After a changed session the template stays as it is. Updating it takes a separate tap.
- Storage: rules live in `profile.payload.progressionPrefs`; the mode lives in the JSON in `workouts.notes`. Backups hold both, and older backups still import.

## 18. v5.3.1: one plan for templates, weekdays, Home and Calendar
**SQL:** none. **Cache:** `workout-os-v5.3.1`. C1 (sign-in and access policies) is not part of this release.
**New:** `src/lib/schedule.js`, `src/components/TodayPlan.jsx`.
**Edited:** `src/App.jsx`, `src/lib/{training,backup}.js`, `src/supabaseClient.js`, `src/styles/app.css`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`, `README.md`.

**What was wrong**
1. Saved workouts never stored their template. Completion compared titles, so a rename or an edited title broke the link.
2. There were two weekly plans: weekdays on templates, and typed titles in Calendar. Calendar ignored template weekdays.
3. The Workout tab kept its own manual ticks on the phone. Home did not know them, and they could mark a workout done without one.
4. Any strength session ticked any typed strength day.
5. The weekly ring compared all workouts, recovery included, with the number of planned weekdays. The training block counted differently.
6. A workout that ended after midnight was saved on the next day. Garmin files used the UTC date. Date math skipped a day after a clock change. Home kept yesterday's plan when left open past midnight.
7. Copy also copied the weekdays, so the day was planned twice. A template with several weekdays was listed several times.
8. Starting a typed activity named the workout "Quick session", so it never matched the plan.
9. A deleted recovery session still showed as logged.

**How it works now**
- `template.days` is the only weekday plan. Typed titles that name a template are moved there once; other typed activities and reminders stay.
- `workout.templateId` is saved with every workout. Older workouts match by title, also after a rename from now on.
- Completion is never stored. Home, Calendar, Workout and the weekly ring ask the same function. One workout completes one item; anything else is listed as Extra.
- Changes for one day (swap, add, skip) live in that day's `daily_goals.items`. Backups hold them as `dailyOverrides`.
- A workout belongs to the day it was started. If it was left open for more than 12 hours, it belongs to the day it is finished.
- The weekly ring and the training block count every session except recovery.

## 19. v5.4: number, duration and keyboard handling on iPhone
**SQL:** none. **Cache:** `workout-os-v5.4`. C1 (sign-in and access policies) is not part of this release.
**New:** `src/components/NumericInput.jsx`, `src/components/DurationInput.jsx`.
**Edited:** `src/App.jsx`, `src/components/{LogSheet,Progression,PlateCalculatorSheet,TrainingBlock,Sheet}.jsx`, `src/lib/{number,device}.js`, `src/styles/app.css`, `public/sw.js`, `public/manifest.json`, `package.json`, `package-lock.json`, `src/version.js`, `README.md`.

- `NumericInput` is the only number field. It keeps what is typed (`62,` or empty) and hands over a clean, clamped number on every keystroke, so Save works while the keyboard is open. It never selects text.
- `DurationInput` replaces the typed `MM:SS` boxes on Workout review and Edit workout. The exact seconds stay until the duration is changed. Edits made there are whole minutes, 1 to 600.
- `PaceInput` replaces the typed running pace with two boxes. It is still stored as `4:50`.
- `useKeyboard` keeps the focused field and the Save bar above the keyboard. A tap beside the fields closes the keyboard; with a sheet open, the first tap outside closes only the keyboard.
- Estimated duration and step duration of a recovery protocol stay free text, because they hold ranges such as `20-30 min`.

## 20. v5.5: Garmin Connect sync
**SQL:** run `supabase-garmin.sql` once. Additive only. **Cache:** `workout-os-v5.5`. C1 (sign-in and access policies) is not part of this release.
**New:** `supabase-garmin.sql`, `vercel.json`, `api/garmin-sync.js`, `src/lib/garmin.js`, `src/components/Garmin.jsx`.
**Edited:** `src/App.jsx`, `src/supabaseClient.js`, `src/lib/{backup,device}.js`, `src/components/{Progression,Sheet,icons,NumericInput}.jsx`, `src/styles/app.css`, `public/sw.js`, `.env.example`, `README.md` and the version files.

- The server function reads Garmin's Personal API and writes `daily_metrics` and `garmin_activities`. It runs daily (05:00 UTC hour), and from the app at most once a minute.
- The app asks for a light sync (2 days, 10 activities) on open when the last one is 2 hours old, and waits 15 minutes after a failure.
- Known values are never replaced by empty ones. An activity id is stored once. `linked_workout_id` is never written, so later links survive.
- Garmin's step count wins over the Apple Health Shortcut. Steps can be typed only until the first Garmin sync.
- Garmin activities do not touch workouts, Today's Plan, templates, PREVIOUS, records or ACWR.
- Coordinates, owner names and pictures are not stored. `garmin_raw` stays in Supabase and is not kept on the phone.
- The app can read `garmin_activities` but not write to it.
- Resting heart rate comes from the daily summary. The separate heart rate request is made only when it is missing there.
- Weekly and ACWR moved to a row below the Garmin tiles.

## 21. v5.5.1: Garmin sync, Supabase keys
**SQL:** nothing new to run, unless the app says the key may not use a table. **Cache:** `workout-os-v5.5.1`.
**Edited:** `api/garmin-sync.js`, `src/lib/garmin.js`, `src/components/Garmin.jsx`, `src/App.jsx`, `src/styles/app.css`, `supabase-garmin.sql` and the version files.

- New `sb_secret_` keys are sent as `apikey` only. Legacy `service_role` keys are also sent as the bearer token.
- Quotes, spaces and line breaks around the Vercel values are removed. `VITE_SUPABASE_URL` is used when `SUPABASE_URL` is missing.
- A failed sync shows the Supabase status, its message, the host and the key type. The key itself is never shown or logged.
- A missing table permission is no longer reported as a rejected key.

## 22. v5.6: Dark Smoked Glass

Visual change only. No screen, text, feature, data or sync logic changed. No SQL and no new environment variables.

- **Backdrop:** one fixed dusk layer (sky, horizon glow, ridge silhouettes, lake) drawn in CSS. No image is loaded.
- **Glass cards:** the glass is a `::before` layer, so exercise menus still open over the next card. History cards, cards in full-screen pages and cards in sheets use no blur of their own, to keep scrolling light.
- **Dock:** the tab bar floats above the home indicator. Page padding, the resume bar and messages use the new height (`--nav-h`).
- **Telemetry:** the same four Garmin values in a 2 x 2 grid.
- **Fields:** recessed dark fields with a cyan focus ring. Font size, `dir` and keyboard handling are unchanged.
- **Charts:** faint horizontal lines were added.
- **Active workout header:** the empty space above it on phones with a notch was counted twice. It is now counted once.
- **Reduce Transparency** on iPhone makes the cards, dock and sheets nearly solid.
- Cache: `workout-os-v5.6`.

## 23. v5.7: Live targets, Quick Fill, records

No SQL, no new environment variables. The Garmin sync files, routes, tables and queries are unchanged. The feature only reads daily metrics the app has already loaded.

- **Engine:** `src/lib/progressionEngine.js`, built on `src/utils/progression.js`. Checks: `npm run check:progression`.
- **Targets:** level up (green) when every working set reached the top of the range, otherwise one more rep (cyan). Hold (amber) after two sessions without progress or on low readiness: HRV status low or poor, sleep score under 65, or HRV more than 12% under the average of the 14 days before (at least 5 nights needed). Advice only.
- **Settings:** `repMin`, `repMax`, `incrementKg` and `loadMode` are optional fields on a template exercise. Order: template, then the exercise's general rule, then defaults (2.5 kg for compounds, 1.25 kg for isolations, which was 2.5 kg).
- **Step:** a level up now adds exactly one step. Before, the result was also rounded to a multiple of the step.
- **Quick Fill:** one tap on the pill fills weight and reps. It never moves the focus.
- **BW + Load:** adds body weight to e1RM and records. On by default for pull-ups, chin-ups and dips of the type Bodyweight. Older workouts use the body weight saved with them.
- **Records:** a ticked set gets PR for best e1RM (1 to 15 reps), heaviest weight, or most reps at that weight or more. Volume records are no longer marked on the set. They stay in the review under Other records.
- Cache: `workout-os-v5.7`. `/api/` is still never cached.

## 24. v5.7.1: New app icon

New icon files (180, 192, 512 and maskable). Icon links use `?v=6` so browsers load the new files. iPhone keeps the old icon until the app is removed from the Home Screen and added again. Export a backup and wait for "Synced" first.

## 25. v6: Pin stacks, set types, back-offs, weight check

No SQL, no new environment variables. The Garmin sync files, routes, tables and queries are unchanged, and so is `src/supabaseClient.js`.

- **Weight progression** (`weightMode` on a template exercise): Numeric, Pin Stack or Reps / Time. Clear cable and stack names start as Pin Stack, timed exercises and plain body weight lifts as Reps / Time, everything else as Numeric.
- **Pin Stack:** when every working set reached the top of the range the target is "Next Pin", never an invented weight. The weight entered in set 1 then sets the targets of the other sets. Extra reps on the same pin count as progress.
- **Reps / Time:** one more rep, or 5 seconds more.
- **Set types:** tap the set number for working set, W, D. Hold it for all options, including failure and remove. W and D are left out of targets, stalls, e1RM and records.
- **Top set and back-offs:** with more than 10% between the heaviest and the lightest set, each set is compared with the same set last time.
- **Deload / Skip progression:** in the session mode sheet, in the review and when editing a saved workout (stored in `overrideMeta.skipProgression`). One exercise can be skipped from its menu (`skipProgression` on the exercise).
- **Setup note:** `setupNote` on a template exercise, shown under the title. Edits during a workout are saved to the template.
- **Records:** e1RM records need 1 to 12 reps. Above 12 reps only a rep record is possible. The list under Stats, Strength is worked out from the workouts.
- **Weight check:** more than 2.2 times the best so far, with at least 2 earlier sessions, asks for confirmation. Until then the set is saved with `unchecked` and is not used for records or targets.
- Checks: `npm run check:progression`. Cache: `workout-os-v6`. `/api/` is still never cached.

## 26. v6.1: Stronger level ups, failure sets, set colors

No SQL, no new environment variables. The Garmin and Supabase sync files are unchanged.

- **Level up (Numeric):** the target is always worth at least 1% more estimated 1RM than the same set last time. Example: 37.5 x 12 gives 40 x 10. If one step would need more reps than the range allows, it goes up two steps, never more. Pin Stack, Reps / Time, Hold, back-offs and Skip work as before.
- **Straight sets** share one weight, chosen by set 1. Each set gets its own reps. The pill at the top shows set 1.
- **Failure sets:** tap order is now working set, W, D, F. F counts for targets, volume, e1RM and records, and keeps its place in the numbering (1, F, 3).
- **Storage of F:** same fields as D, in `sets.set_type` (plain text, `failure`) and in the workout JSON. Nothing changed there.
- **Colors:** W yellow, D blue, F red, in the workout, the editors and the exercise history.
- Checks: `npm run check:progression`. Cache: `workout-os-v6.1`. `/api/` is still never cached.

## 27. v6.1.1: Pin Stack found by exercise name

No SQL, no new environment variables. The Garmin and Supabase sync files, numeric level ups and set badges are unchanged.

- **Cause:** names with "Iso-Lateral" were kept on Numeric, so "Lat Pulldown (Machine / Iso-Lateral)" never became a pin stack.
- **One resolver:** `resolveWeightMode` in `src/lib/progressionEngine.js`. Order: the user's choice, free weight and plate-loaded words, then cable and stack exercise names, then Numeric. The equipment label no longer matters.
- **Old values:** a saved `weightMode: "numeric"` is ignored. A saved `pin_stack` or `reps_or_time` is kept, because only the user could have set it.
- **Weight Mode in the exercise menu** (workout and template editor): one tap, stored as `weightModeOverride` on the exercise and in its template.
- Nordic curls, jump rope and band exercises are never pin stacks. Hip abduction and adduction machines are.
- Checks: `npm run check:progression`. Cache: `workout-os-v6.1.1`. `/api/` is still never cached.

## 28. v6.2: New Stats screen

No SQL, no new environment variables. The Garmin and Supabase sync files, `src/lib/progressionEngine.js` and the running workout are unchanged.

- **Tabs:** Strength (first), Muscles, Load, History.
- **Numbers:** `src/lib/statsAnalytics.js`, built on the set rules, e1RM and record check of the progression engine. Checks: `npm run check:stats`.
- **Strength:** one chart per exercise (Est. 1RM, Top Set, Volume; 1M, 3M, All) and the Key lifts list. Replaces Last 4 weeks, Volume over time, By exercise and the progress list. Personal records stays.
- **Muscles:** weekly hard sets (working and F sets, primary muscle only) against a target range. Targets: 10 to 16 for chest, back, quads, hamstrings and glutes, 8 to 12 for the rest. Replaces the weighted set list and the volume trend.
- **Load:** daily load with HRV, sleep score, resting heart rate or ACWR. ACWR is the same number as on Home (logged workouts only). Daily check-in, body weight and Training block stay. The older ACWR and sessions cards are still on Home.
- **Garmin load is an estimate:** minutes x effort, with effort from Training Effect, else heart rate, else 4 of 10. An activity counts once when the same kind of training is logged at the same time on that day. `linked_workout_id` is respected when present, but the app does not load that column today.
- **Limit:** the phone keeps the latest 30 Garmin activities, so 90D can miss older ones. The screen says so.
- **History:** time, hard sets and PRs, plus View sets with set colors. PRs: at most one per exercise and workout, none in the first workout with an exercise. Saved data is not changed.
- Cache: `workout-os-v6.2`. `/api/` is still never cached.
