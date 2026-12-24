# Workout OS v5.2: read-only audit
Status: H1, H2 and H3 were fixed in v5.2.1. All other findings are still open. "Reproduced" means I triggered it in a test. The rest come from reading the code.

## Critical
**C1. Anyone with the app address can read, change or delete all your data**
- File: `supabase-v41.sql`, `supabase-v41-recovery.sql` (policies "anon all")
- Issue: every table and the image bucket allow all actions for the public anon key. That key is inside the public JavaScript, so anyone who opens the site can use it.
- Suggested fix: add Supabase sign-in and limit every policy to your user id. Give the iPhone Shortcut its own narrow insert path for `daily_metrics`.

## High
**H1. When phone storage is full, a save is lost while the app says "Waiting to sync"** (reproduced)
- File: `src/syncQueue.js` `write`, `addToQueue`; `src/supabaseClient.js` `saveLocal`
- Issue: storage errors are ignored, and the queue only sends what it can read back from storage. In the test the item never reached the cloud, even online, and the pill stayed on "Synced".
- Suggested fix: keep a copy of the queue in memory and send from it. Show a clear error when storage fails.

**H2. A backup import skips the profile and weekly plan** (reproduced)
- File: `src/App.jsx` `restore`
- Issue: the file contains the profile (custom exercises, training block, body weight), weekly plan and records, but import never reads them. Without Supabase, a lost phone means losing them.
- Suggested fix: merge missing custom exercises, training block, plan days and records, and list what was restored.

**H3. Comma decimals are cut off** (reproduced)
- File: `src/App.jsx` helper `n`; same helper in `ExerciseDetailSheet.jsx`, `training.js`
- Issue: if the iPhone keypad types a comma, `62,5` is counted as 62. Volume and records are then wrong. The new Quick Log and plate calculator already accept commas; set, weight and check-in fields do not.
- Suggested fix: convert commas to dots when a number field changes.

## Medium
**M1. Workouts past midnight get the next day's date**
- File: `src/App.jsx` `finish`
- Issue: the date is taken when you finish, not when you start.
- Suggested fix: store the start date in the session and use it.

**M2. The last device to save wins on whole rows**
- File: `src/supabaseClient.js` senders for `goals`, `profile`, `template`, `schedule`, `rec`
- Issue: a phone that was offline can overwrite newer goals, profile or template changes made on another device.
- Suggested fix: compare `updated_at` before writing, or merge by item.

**M3. A save can briefly disappear when syncing overlaps a reload from the cloud**
- File: `src/App.jsx` `pull`; `src/supabaseClient.js` `withPending`
- Issue: if a queued item finishes syncing after the cloud was read but before the result is applied, the phone shows the older copy until the next refresh (about 5 minutes). The cloud copy is correct.
- Suggested fix: remember items that finished during a load and apply them on top.

**M4. The Profile form can bring back old values**
- File: `src/App.jsx` `Profile`
- Issue: it saves a full copy of the profile taken when the tab opened, so custom exercises or weight that arrived meanwhile are reverted. The training block is protected.
- Suggested fix: send only the fields on the form.

**M5. One malformed workout row can take down several screens**
- File: `src/supabaseClient.js` `loadCloud`; `src/App.jsx` `muscleWeek`, `wVol`
- Issue: an exercise saved without `sets` throws on Home and Stats. The new error card contains it, but it returns on each open.
- Suggested fix: clean rows when loading and skip broken ones.

**M6. Garmin imports: wrong day and duplicates**
- File: `src/App.jsx` `parseGarmin`, `importWorkouts`
- Issue: TCX and GPX dates are read in UTC, so activities shortly after midnight in Israel land on the previous day. Importing the same file twice creates duplicates, which inflates ACWR.
- Suggested fix: convert to local dates and skip activities with the same start time and duration.

**M7. Calendar export can have the wrong time**
- File: `src/App.jsx` `icsFor`
- Issue: it uses the time the row was created. Imported workouts and workouts whose date you edited export at that moment instead.
- Suggested fix: store a start time and build the event from it and the workout date.

**M8. Closing a sheet discards typed text without asking**
- File: `src/components/Sheet.jsx`; affects `RecoveryEditor`, `LogSheet`, `TrainingBlock`
- Issue: a tap outside or a short drag loses everything typed, for example a long protocol.
- Suggested fix: ask before closing when something changed.

**M9. The whole app redraws twice a second during a workout**
- File: `src/App.jsx` `useTimer`, `Session`
- Issue: each tick also recomputes hints, records and badges from history. With hundreds of workouts this may cost battery and smoothness. I did not measure it.
- Suggested fix: move the clock into its own small component and cache the calculations.

**M10. Large histories are cut off**
- File: `src/supabaseClient.js` `loadCloud`
- Issue: workouts load in one request, and Supabase normally returns at most 1,000 rows. Beyond that, old workouts vanish from the phone and record recalculation ignores them. Everything is also downloaded again every 5 minutes.
- Suggested fix: load in pages and fetch only rows changed since the last load.

## Low / Polish
**L1. CSV export and Hebrew** (`App.jsx` `csv`). No text marker at the start of the file, so Excel may show Hebrew names as symbols. Fix: add a UTF-8 marker (BOM).
**L2. Changing duration in a saved Quick Log** (`App.jsx` `saveWorkout`). Load updates, but the conditioning minutes in Stats keep the old value. Fix: update both together.
**L3. "Offline" is shown for any sync error** (`App.jsx` status handling). A permission error looks like a connection problem and is retried every 30 seconds. Fix: use a separate "Sync error" state.
**L4. Connections slower than 8 seconds never finish loading** (`supabaseClient.js` `load`). The result is ignored and the app starts over. Fix: use the late result when it arrives.
**L5. Clock changes** (`App.jsx` `dayStr`). It subtracts 24-hour blocks, so ranges can be one day off within an hour of midnight around daylight saving changes. Fix: use calendar-day arithmetic, as the new code does.
**L6. Week labels** (`App.jsx` `weekNo`). Weeks start on Sunday but use ISO week numbers, which start on Monday. Fix: label bars by date.
**L7. Contrast** (`tokens.css`, `app.css`). White check on green is 1.8:1, white on the red Delete button 3.6:1, and "Low" muscle blue against the body 1.6:1. The first follows your spec. Fix: dark check, darker red, lighter low step.
**L8. Screen readers and keyboards** (`Sheet.jsx`, menus). Focus is not moved into sheets or returned after closing, and Escape does nothing. Fix: add focus handling.
**L9. File downloads in the installed app** (`App.jsx` `dlFile`, `downloadIcs`). Download links can behave poorly in iPhone home-screen apps; not verified. Temporary file addresses are also never released. Fix: use the iOS share sheet.
**L10. Sound after a reload** (`device.js`). iOS blocks audio until the next tap, so a rest timer that survives a reload can end silently. Fix: unlock audio on the first touch anywhere.
**L11. Template question is lost on reload** (`App.jsx` `tplDiff`). Closing the app on the summary screen drops the "Update template?" card. Fix: store it until answered.
**L12. Empty tables in Test Connection** (`supabaseClient.js` `checkTables`). Data kept only on the phone can cause a false "No rows visible" warning. Fix: compare with rows known to be synced.
**L13. Two open tabs** (`syncQueue.js`). Two tabs can send the same workout at once and duplicate rows in `sets`. Fix: use a browser lock while syncing.
**L14. Outdated library** (`package.json`). `npm audit` reports two low-severity items in the Supabase login module, which this app does not use. Fix: update `@supabase/supabase-js`.
**L15. Code structure.** `App.jsx` holds most of the app in about 1,250 dense lines, the main bundle is about 930 KB, and there is a little unused code (`setTxt`, five CSS classes). Fix: split by screen and load Stats on demand.

No code was changed for the open findings.
