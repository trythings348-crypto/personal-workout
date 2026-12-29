-- Workout OS v5.5: Garmin sync. Strictly additive and safe to run again. No existing row is changed or removed.
-- Run once in the Supabase SQL editor, before the first Garmin sync.

-- 1. Garmin values for each day
alter table daily_metrics
  add column if not exists hrv_ms integer,
  add column if not exists hrv_status text,
  add column if not exists resting_hr integer,
  add column if not exists sleep_score integer,
  add column if not exists sleep_minutes integer,
  add column if not exists body_battery_high integer,
  add column if not exists body_battery_low integer,
  add column if not exists stress_avg integer,
  add column if not exists garmin_synced_at timestamptz,
  add column if not exists garmin_raw jsonb;

-- 2. Garmin activities, kept apart from the app's own workouts
create table if not exists garmin_activities (
  garmin_activity_id text primary key,
  activity_date date not null,
  start_time_local text,
  name text,
  activity_type text,
  duration_sec integer,
  distance_m numeric,
  avg_hr integer,
  max_hr integer,
  calories integer,
  aerobic_te numeric,
  anaerobic_te numeric,
  linked_workout_id text,
  garmin_raw jsonb,
  synced_at timestamptz default now()
);
create index if not exists garmin_activities_date_idx on garmin_activities (activity_date desc);

-- 3. The app (anon key) can read this table, like daily_metrics. Only the sync function writes to it, with the service role key, which is not limited by policies.
alter table garmin_activities enable row level security;
drop policy if exists "anon read" on garmin_activities;
create policy "anon read" on garmin_activities for select using (true);
grant select on garmin_activities to anon, authenticated;
grant all on garmin_activities to service_role;
grant select, insert, update on daily_metrics to service_role;

-- 4. Let the Supabase API see the new columns right away
notify pgrst, 'reload schema';
