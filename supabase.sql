-- Core tables (skip any you already have)
create table if not exists workouts (id uuid primary key, workout_date date, session_type text, resting_hr int, rpe numeric, notes text, ai_feedback text, created_at timestamptz default now());
create table if not exists sets (id uuid primary key default gen_random_uuid(), workout_id uuid references workouts(id) on delete cascade, exercise_name text, set_number int, weight_kg numeric, reps int, volume numeric, is_pr boolean default false, created_at timestamptz default now());
create table if not exists personal_records (exercise_name text primary key, best_set_volume numeric, best_weight_kg numeric, best_reps int, achieved_at date);
create table if not exists schedule (day_of_week int primary key, title text, session_type text, reminder_note text);

-- Optional: extended set columns (app tries these first, falls back to core columns)
alter table sets add column if not exists muscle_group text, add column if not exists exercise_mode text,
  add column if not exists added_load_kg numeric, add column if not exists duration_sec int,
  add column if not exists is_drop_set boolean default false, add column if not exists superset_group text, add column if not exists image_url text;
-- Optional: workouts.duration_seconds (otherwise kept inside the JSON in notes)
alter table workouts add column if not exists duration_seconds int;

-- No auth in v1: enable RLS and add permissive policies for the anon role on all four tables
-- (e.g. create policy "anon all" on workouts for all using (true) with check (true);), or add auth later.
