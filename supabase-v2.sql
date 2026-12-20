-- v2 migration. Run after the v1 SQL (core tables + optional set columns). Safe to re-run.
create table if not exists templates (
  id uuid primary key,
  name text not null,
  payload jsonb not null,
  updated_at timestamptz default now()
);
alter table workouts add column if not exists duration_seconds int;
-- Titles, check-offs, distance blocks etc. live in workouts.notes (JSON), so no other columns are required.

-- v1 has no auth: allow the anon role on every table you use (tighten when you add auth).
do $$ declare t text; begin
  foreach t in array array['workouts','sets','personal_records','schedule','templates'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "anon all" on %I', t);
    execute format('create policy "anon all" on %I for all using (true) with check (true)', t);
  end loop; end $$;
