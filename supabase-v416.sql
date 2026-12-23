-- Athlete OS v4.1.6 (optional, additive, safe to re-run): stores the resting heart rate from the daily check-in.
-- Without it the app still works; the value then stays on the phone and on each saved workout.
alter table daily_metrics add column if not exists resting_hr int;
