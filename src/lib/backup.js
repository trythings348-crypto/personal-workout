// Backup file: build and merge. Pure functions, so every rule here can be tested without the app.
// Merge rule: what is on the phone wins. A backup only adds what is missing. Broken entries are skipped and counted.
import { exId } from '../data/exercises.js'
import { parseDecimal as n } from './number.js'
import { cleanPlan } from './schedule.js'
import { validActivity } from './garmin.js'

export const SCHEMA = 2
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), arr = (v) => (Array.isArray(v) ? v : []), blank = (v) => v === undefined || v === null || v === ''
const isDate = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(new Date(d + 'T12:00').getTime())

export const buildBackup = (data, extra) => ({ app: 'workout-os', schema: SCHEMA, exported_at: new Date().toISOString(), ...extra, profile: data.profile, workouts: data.workouts, personal_records: data.prs, templates: data.templates, schedule: data.schedule,
  exercise_notes: data.notes, recovery_templates: data.recoveryTemplates || [], daily_metrics: data.daily, garmin_activities: data.garminActivities || [], daily_goals: Object.fromEntries(Object.entries(data.dailyGoals || {}).map(([d, { plan, ...g }]) => [d, g])), dailyOverrides: Object.fromEntries(Object.entries(data.dailyGoals || {}).map(([d, g]) => [d, cleanPlan(g.plan)]).filter(([, p]) => p)), muscle_images: data.muscleMedia || {}, progressionPrefs: data.profile?.progressionPrefs || {} })

const RULE_KEYS = ['enabled', 'repRangeMin', 'repRangeMax', 'incrementKg', 'plateauWindow', 'plateauDismissedAt', 'loadMode', 'weightMode', 'weightModeOverride'] // values are checked when they are used
const DEFAULTS = { weight_kg: 80, units: 'kg', bw_in_volume: true }
// Returns null for a file that is not a backup. Otherwise the missing pieces, plus one report row per section.
export const mergeBackup = (data, file, phone = {}) => {
  const j = obj(file); if (![j.workouts, j.templates, j.recovery_templates].some(Array.isArray)) return null
  const report = [], add = (name, source, added, kept = 0, invalid = 0, extra = '') => report.push({ name, added, kept, invalid, extra, absent: source === undefined })
  const byId = (name, source, have, fix) => { const ids = new Set(arr(have).map((x) => x.id)), out = []; let kept = 0, bad = 0
    arr(source).forEach((x) => { const v = x && x.id ? fix(x) : null; if (!v) return bad++; if (ids.has(v.id)) return kept++; ids.add(v.id); out.push(v) })
    add(name, source, out.length, kept, bad); return out }
  const exercises = (l) => arr(l).filter((e) => e && e.name && Array.isArray(e.sets)).map((e) => ({ ...e, sets: e.sets.filter((s) => s && typeof s === 'object') }))
  const workouts = byId('Workouts', j.workouts, data.workouts, (w) => (isDate(w.workout_date) ? { medals: [], conditioning: {}, created_at: w.workout_date + 'T12:00:00Z', ...w, exercises: exercises(w.exercises) } : null))
  const templates = byId('Templates', j.templates, data.templates, (t) => (t.name ? { ...t, exercises: arr(t.exercises).filter((e) => e && e.name) } : null))
  const recovery = byId('Recovery protocols', j.recovery_templates, data.recoveryTemplates, (t) => (t.title ? { ...t, items: arr(t.items).filter((i) => i && typeof i === 'object') } : null))

  // Check-ins: new days are added, and empty fields of existing days are filled
  const daily = {}; { let added = 0, filled = 0, kept = 0, bad = 0
    Object.entries(obj(j.daily_metrics)).forEach(([d, r]) => { if (!isDate(d) || !r || typeof r !== 'object') return bad++; const cur = data.daily?.[d]; if (!cur) { daily[d] = { ...r, date: d }; return added++ }
      const p = Object.fromEntries(Object.entries(r).filter(([k, v]) => !blank(v) && blank(cur[k]) && !['id', 'source', 'updated_at'].includes(k))); if (Object.keys(p).length) { daily[d] = { ...p, date: d }; filled++ } else kept++ })
    add('Daily check-ins', j.daily_metrics, added, kept, bad, filled ? `${filled} completed` : '') }

  const seen = new Set(arr(data.garminActivities).map((a) => String(a.garmin_activity_id))), garmin = arr(j.garmin_activities).filter((a) => validActivity(a) && !seen.has(String(a.garmin_activity_id)))
  add('Garmin activities', j.garmin_activities, garmin.length, arr(j.garmin_activities).filter((a) => validActivity(a) && seen.has(String(a.garmin_activity_id))).length, arr(j.garmin_activities).filter((a) => !validActivity(a)).length)

  // Goals and dated recovery: merged entry by entry inside each day
  const goals = {}; { let added = 0, kept = 0, bad = 0
    Object.entries(obj(j.daily_goals)).forEach(([d, r]) => { if (!isDate(d) || !Array.isArray(r?.items)) return bad++; const cur = data.dailyGoals?.[d], ids = new Set(arr(cur?.items).flatMap((i) => [i.id, i.pid]).filter(Boolean))
      const fresh = r.items.filter((i) => i && i.id && !ids.has(i.id) && !(i.pid && ids.has(i.pid))); if (!fresh.length) return kept += r.items.length ? 1 : 0; added += fresh.length; kept += r.items.length > fresh.length ? 1 : 0
      goals[d] = { ...r, ...(cur || {}), goal_date: d, protocol_title: cur?.protocol_title || r.protocol_title || '', logged: !!(cur?.logged || r.logged), items: [...arr(cur?.items), ...fresh], tpl_ids: [...new Set([...arr(cur?.tpl_ids), ...arr(r.tpl_ids)])] } })
    add('Goals and dated recovery', j.daily_goals, added, kept, bad, added ? 'entries' : '') }

  // One-day changes to the workout plan: a date that was already changed on the phone stays as it is
  { let added = 0, kept = 0, bad = 0
    Object.entries(obj(j.dailyOverrides)).forEach(([d, v]) => { const p = cleanPlan(v), cur = data.dailyGoals?.[d]; if (!isDate(d) || !p) return bad++; if (cleanPlan(cur?.plan)) return kept++; goals[d] = { protocol_title: '', items: [], tpl_ids: [], logged: false, ...(cur || {}), ...(goals[d] || {}), goal_date: d, plan: p }; added++ })
    add('One-day plan changes', j.dailyOverrides, added, kept, bad) }

  const notes = []; { let kept = 0; Object.entries(obj(j.exercise_notes)).forEach(([k, v]) => { const id = exId(k); if (!id || typeof v !== 'string' || !v) return; if (data.notes?.[id]) return kept++; notes.push([id, v]) }); add('Exercise notes', j.exercise_notes, notes.length, kept) }

  // Profile: empty fields are filled. On a phone without workouts the starting values (80 kg, kg) count as empty.
  const fp = obj(j.profile), cur = data.profile || {}, isNew = !(data.workouts || []).length, profile = { ...cur }; let filled = 0
  Object.entries(fp).forEach(([k, v]) => { if (['custom_exercises', 'training_block', 'progressionPrefs'].includes(k) || blank(v)) return; if (blank(cur[k]) || (isNew && k in DEFAULTS && cur[k] === DEFAULTS[k])) { if (cur[k] !== v) { profile[k] = v; filled++ } } })
  add('Profile fields', j.profile, filled)
  const have = new Set(arr(cur.custom_exercises).map((x) => x.id)), custom = arr(fp.custom_exercises).filter((x) => x && x.id && x.name && x.primaryMuscle && !have.has(x.id)); if (custom.length) profile.custom_exercises = [...arr(cur.custom_exercises), ...custom]
  add('Custom exercises', j.profile && (fp.custom_exercises || []), custom.length, arr(fp.custom_exercises).filter((x) => have.has(x?.id)).length)
  // Progression rules: one per exercise, the phone's rule wins. Older files have none, and the app then uses its defaults.
  const rulesIn = j.progressionPrefs ?? fp.progressionPrefs, rules = {}; { let kept = 0, bad = 0
    Object.entries(obj(rulesIn)).forEach(([k, v]) => { const id = exId(k); if (!id || !v || typeof v !== 'object' || Array.isArray(v)) return bad++; if (cur.progressionPrefs?.[id]) return kept++; rules[id] = Object.fromEntries(RULE_KEYS.filter((f) => v[f] !== undefined).map((f) => [f, v[f]])) })
    if (Object.keys(rules).length) profile.progressionPrefs = { ...obj(cur.progressionPrefs), ...rules }
    add('Progression rules', rulesIn, Object.keys(rules).length, kept, bad) }
  const block = fp.training_block && isDate(fp.training_block.start) && !cur.training_block; if (block) profile.training_block = { ...fp.training_block, deload: arr(fp.training_block.deload) }
  add('Training block', fp.training_block || undefined, block ? 1 : 0, fp.training_block && cur.training_block ? 1 : 0, fp.training_block && !block && !cur.training_block ? 1 : 0)

  // Weekly plan: only empty days are filled
  const known = new Set(arr(data.templates).map((t) => String(t.name || '').trim().toLowerCase())) // older files repeat template names here. The phone's own weekdays win.
  const planned = (d) => d && (d.title || d.session_type || d.reminder_note); let days = 0, daysKept = 0
  const schedule = data.schedule.map((d) => { const b = arr(j.schedule).find((x) => x?.day_of_week === d.day_of_week); if (!planned(b)) return d; if (planned(d) || (b.title && known.has(String(b.title).trim().toLowerCase()))) { daysKept++; return d } days++; return { ...d, title: b.title || '', session_type: b.session_type || '', reminder_note: b.reminder_note || '' } })
  add('Weekly plan days', j.schedule, days, daysKept)

  const images = Object.entries(obj(j.muscle_images)).filter(([m, u]) => typeof u === 'string' && /^(data:image\/|https:\/\/)/.test(u) && !data.muscleMedia?.[m]); add('Muscle images', j.muscle_images, images.length)
  const pr = obj(j.phone), rest = Object.fromEntries(Object.entries(obj(pr.rest_by_exercise)).filter(([k, v]) => k && Number.isFinite(v) && v >= 0 && !(k in obj(phone.rest_by_exercise)))); add('Rest times', pr.rest_by_exercise, Object.keys(rest).length)
  const settings = Object.fromEntries(['default_rest', 'warmups_in_count', 'preferences', 'plates'].filter((k) => !blank(pr[k]) && blank(phone[k])).map((k) => [k, pr[k]])); add('App settings', j.phone, Object.keys(settings).length)
  return { workouts, garmin, templates, recovery, daily, goals, notes, profile, profileChanged: filled > 0 || custom.length > 0 || !!block || Object.keys(rules).length > 0, schedule, scheduleChanged: days > 0, images, rest, settings, name: phone.name ? '' : typeof j.name === 'string' ? j.name : '', records: obj(j.personal_records), hasRecords: j.personal_records !== undefined, report } }

// Records are first recalculated from workouts. A saved record is used only when it is better and its workout is not in the app, so an old backup cannot undo a correction.
export const mergeRecords = (records, prs, workouts) => { const out = {}; let kept = 0, bad = 0
  Object.entries(records).forEach(([k, r]) => { const id = exId(r?.exercise_name || k); if (!id || !(n(r?.best_set_volume) > 0)) return bad++
    const known = workouts.some((w) => w.workout_date === r.achieved_at && (w.exercises || []).some((e) => exId(e.name) === id)), cur = out[id] || prs[id]
    if (known || n(cur?.best_set_volume) >= n(r.best_set_volume)) return kept++; out[id] = { ...r, exercise_name: r.exercise_name || k } })
  return { records: out, kept, bad } }
