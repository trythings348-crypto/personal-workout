-- Athlete OS v4.1.1: strictly additive recovery tables. Run after supabase-v41.sql. Idempotent; touches no existing table.
create table if not exists recovery_templates (id uuid primary key, title text not null, description text, est_duration text, items jsonb not null default '[]'::jsonb, sort_order int default 0, updated_at timestamptz default now());
create table if not exists daily_goals (goal_date date primary key, protocol_title text, items jsonb not null default '[]'::jsonb, tpl_ids jsonb default '[]'::jsonb, logged boolean default false, updated_at timestamptz default now());

-- Same anon-role policy convention as supabase-v41.sql (no sign-in yet). Tighten when you add authentication.
do $$ declare t text; begin
  foreach t in array array['recovery_templates','daily_goals'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "anon all" on %I', t);
    execute format('create policy "anon all" on %I for all using (true) with check (true)', t);
  end loop; end $$;
