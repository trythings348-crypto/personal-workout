import { createClient } from '@supabase/supabase-js'
import { addToQueue, queueInfo, send, setSenders } from './syncQueue.js'
import { exId } from './data/exercises.js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloudUrl = import.meta.env.VITE_SUPABASE_URL
export const cloudKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isCloud = Boolean(url && key)
// Weak gym signal can leave a request hanging forever, so give up after 15 seconds and let the queue retry
const timedFetch = (u, o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); return fetch(u, { ...o, signal: c.signal }).finally(() => clearTimeout(t)) }
const sb = isCloud ? createClient(url, key, { global: { fetch: timedFetch } }) : null
export { flushQueue, onQueue, queueInfo } from './syncQueue.js'

const LS = 'workout-os-v1'
const blank = () => ({
  workouts: [], prs: {}, templates: [], notes: {}, daily: {}, muscleMedia: {}, recoveryTemplates: [], dailyGoals: {}, recSeeded: false, bodyweight: 80, profile: { weight_kg: 80, height_cm: '', resting_hr: '', step_target: '', units: 'kg', bw_in_volume: true, name: '' },
  schedule: Array.from({ length: 7 }, (_, d) => ({ day_of_week: d, title: '', session_type: '', reminder_note: '' })),
})
export const hasLocal = () => { try { return !!localStorage.getItem(LS) } catch { return false } }
export const readLocal = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return blank() } }
export const saveLocal = (d) => { try { localStorage.setItem(LS, JSON.stringify(d)) } catch {} }
const parse = (s) => { try { return JSON.parse(s) || {} } catch { return { text: s || '' } } }

// Writes still waiting on this phone are laid over what the cloud returned, so nothing unsynced ever disappears
function withPending(d) {
  queueInfo().items.forEach(({ type, args }) => { const [a, b] = args, put = (l, x) => [...l.filter((y) => y.id !== x.id), x]
    if (type === 'workout') { d.workouts = [a, ...d.workouts.filter((w) => w.id !== a.id)].sort((x, y) => String(y.workout_date).localeCompare(String(x.workout_date)) || String(y.created_at).localeCompare(String(x.created_at))); Object.entries(b || {}).forEach(([k, r]) => { d.prs['queued:' + k] = r }) }
    else if (type === 'workoutDel') d.workouts = d.workouts.filter((w) => w.id !== a)
    else if (type === 'record') { Object.keys(d.prs).forEach((k) => { if (exId(d.prs[k]?.exercise_name || k) === a) delete d.prs[k] }); if (b) d.prs['queued:' + a] = b }
    else if (type === 'schedule') d.schedule = a
    else if (type === 'template') d.templates = put(d.templates, a)
    else if (type === 'templateDel') d.templates = d.templates.filter((x) => x.id !== a)
    else if (type === 'note') d.notes = { ...d.notes, [a.exercise_name.toLowerCase()]: a.note }
    else if (type === 'profile') { d.profile = { ...d.profile, ...a }; d.bodyweight = Number(a.weight_kg) || d.bodyweight }
    else if (type === 'daily') d.daily = { ...d.daily, [a.date]: { ...d.daily[a.date], ...a } }
    else if (type === 'media') { d.muscleMedia = { ...d.muscleMedia }; if (b) d.muscleMedia[a] = b; else delete d.muscleMedia[a] }
    else if (type === 'rec') d.recoveryTemplates = put(d.recoveryTemplates, a)
    else if (type === 'recDel') d.recoveryTemplates = d.recoveryTemplates.filter((x) => x.id !== a)
    else if (type === 'goals') d.dailyGoals = { ...d.dailyGoals, [a.goal_date]: a } })
  d.workouts = [...d.workouts].sort((x, y) => String(y.workout_date).localeCompare(String(x.workout_date)) || String(y.created_at).localeCompare(String(x.created_at)))
  return d
}
// One time, when updating from v4.1.5 or older: queue workouts that exist only on this phone (failed syncs were not tracked before)
function rescueUnsynced(local, cloud) {
  try { if (localStorage.getItem('wos-rescued')) return; localStorage.setItem('wos-rescued', '1') } catch { return }
  const have = new Set(cloud.map((w) => w.id))
  local.workouts.filter((w) => w.id && !have.has(w.id)).forEach((w) => addToQueue('workout', 'workout:' + w.id, workoutLabel(w), [w, {}]))
}
const workoutLabel = (w) => `Workout: ${w.title || w.session_type}, ${w.workout_date}`

// Extended v1 metadata lives as JSON in workouts.notes, so core columns stay untouched.
export async function load() {
  if (!sb) return { data: readLocal(), status: 'local' }
  const slow = new Promise((res) => setTimeout(() => res({ data: readLocal(), status: 'offline' }), 8000))
  return Promise.race([loadCloud(), slow])
}
async function loadCloud() {
  const local = readLocal()
  if (!sb) return { data: local, status: 'local' }
  try {
    const [w, p, s] = await Promise.all([
      sb.from('workouts').select('*').order('created_at', { ascending: false }),
      sb.from('personal_records').select('*'),
      sb.from('schedule').select('*'),
    ])
    if (w.error || p.error || s.error) throw new Error('read failed')
    const workouts = w.data.map((r) => {
      const m = parse(r.notes)
      return { ...r, notes: m.text || '', duration_seconds: r.duration_seconds ?? m.duration_seconds ?? 0,
        exercises: m.exercises || [], conditioning: m.conditioning || {}, mobility: m.mobility || null,
        sauna: m.sauna || null, pr_count: m.pr_count || 0, title: m.title || '', session_load: r.session_load ?? m.session_load ?? null, intervals: m.intervals || null, medals: m.medals || [], bw_kg: m.bw_kg ?? null, bw_counted: m.bw_counted ?? null }
    })
    const prs = {}
    p.data.forEach((r) => { prs[r.exercise_name.toLowerCase()] = r })
    const schedule = local.schedule.map((d) => s.data.find((x) => x.day_of_week === d.day_of_week) || d)
    const t = await sb.from('templates').select('*')
    const templates = t.error ? local.templates : t.data.map((r) => ({ ...r.payload, id: r.id, name: r.name }))
    const nq = await sb.from('exercise_notes').select('*').order('updated_at', { ascending: true })
    const notes = nq.error ? local.notes : Object.fromEntries(nq.data.map((r) => [r.exercise_name.toLowerCase(), r.note]))
    const pq = await sb.from('profile').select('*').eq('id', 'me').maybeSingle()
    const profile = pq.error || !pq.data ? local.profile : { ...local.profile, ...pq.data.payload }
    const rq = await sb.from('recovery_templates').select('*').order('sort_order', { ascending: true })
    const recoveryTemplates = rq.error || !rq.data.length ? local.recoveryTemplates : rq.data.map((r) => ({ id: r.id, title: r.title, description: r.description || '', est_duration: r.est_duration || '', items: r.items || [] }))
    const gq = await sb.from('daily_goals').select('*').order('goal_date', { ascending: false }).limit(60)
    const dailyGoals = gq.error ? local.dailyGoals : { ...local.dailyGoals, ...Object.fromEntries(gq.data.map((r) => [r.goal_date, { ...r }])) }
    const dq = await sb.from('daily_metrics').select('*').order('date', { ascending: false }).limit(120)
    const daily = dq.error ? local.daily : { ...local.daily, ...Object.fromEntries(dq.data.map((r) => [r.date, { ...local.daily[r.date], ...r }])) }
    const mq = await sb.from('muscle_media').select('*')
    const muscleMedia = mq.error ? local.muscleMedia : { ...local.muscleMedia, ...Object.fromEntries(mq.data.map((r) => [r.muscle, r.image_url])) }
    rescueUnsynced(local, workouts)
    const data = withPending({ ...local, workouts, prs, schedule, templates, notes, profile, daily, muscleMedia, recoveryTemplates, dailyGoals, bodyweight: Number(profile.weight_kg) || local.bodyweight })
    return { data, status: 'cloud' }
  } catch { return { data: readLocal(), status: 'offline' } }
}

// ---------- senders: run by the queue. They throw to stay queued, and must be safe to repeat. ----------
const check = ({ error }) => { if (error) throw error }
const noTable = (e) => ['42P01', 'PGRST205'].includes(e?.code)
const noColumn = (e) => ['42703', 'PGRST204'].includes(e?.code)
// Optional tables: if the SQL has not been run yet, keep the data on the phone instead of retrying forever
const optional = (fn) => async (args) => { const { error } = await fn(...args); if (noTable(error)) return 'device'; if (error) throw error; return true }

async function sendWorkout([w, prs, replace], tries) {
  const meta = { text: w.notes, duration_seconds: w.duration_seconds, exercises: w.exercises,
    conditioning: w.conditioning, mobility: w.mobility, sauna: w.sauna, pr_count: w.pr_count, title: w.title, session_load: w.session_load, intervals: w.intervals, medals: w.medals || [], bw_kg: w.bw_kg, bw_counted: w.bw_counted }
  const base = { id: w.id, workout_date: w.workout_date, session_type: w.session_type, resting_hr: w.resting_hr, rpe: w.rpe, notes: JSON.stringify(meta), created_at: w.created_at }
  const put = (row) => sb.from('workouts').upsert(row, { onConflict: 'id' })
  const r = await put({ ...base, duration_seconds: w.duration_seconds, medal_count: w.medals?.length || 0, session_load: w.session_load, srpe: w.rpe, intervals: w.intervals })
  if (r.error) { if (!noColumn(r.error)) throw r.error; check(await put(base)) }

  const core = [], ext = []
  w.exercises.forEach((e) => e.sets.forEach((s, i) => {
    const row = { workout_id: w.id, exercise_name: e.name, set_number: i + 1, weight_kg: Number(s.weight) || 0, reps: Number(s.reps) || null, volume: s.volume, is_pr: s.is_pr }
    core.push(row)
    ext.push({ ...row, muscle_group: e.muscle, secondary_muscles: e.secondary || [], height_cm: Number(s.height) || null, distance_m: Number(s.dist) || null, exercise_mode: e.mode, added_load_kg: e.mode === 'weight' ? 0 : Number(s.weight) || 0,
      duration_sec: Number(s.sec) || null, is_drop_set: !!s.drop, superset_group: e.superset || null, image_url: null, is_warmup: !!s.warm, set_type: s.warm ? 'warmup' : s.drop ? 'drop' : s.type === 'failure' ? 'failure' : 'working' })
  }))
  if (w.intervals?.done) for (let i = 1; i <= w.intervals.done; i++) { // one set row per completed interval round
    const row = { workout_id: w.id, exercise_name: 'Interval rounds', set_number: i, weight_kg: 0, reps: 1, volume: 0, is_pr: false }
    core.push(row); ext.push({ ...row, exercise_mode: 'interval', work_sec: w.intervals.work, rest_sec: w.intervals.rest, duration_sec: w.intervals.work })
  }
  if (tries || replace) check(await sb.from('sets').delete().eq('workout_id', w.id)) // an edit, or an earlier attempt that saved some sets
  if (core.length) {
    const s = await sb.from('sets').insert(ext)
    if (s.error) { if (!noColumn(s.error)) throw s.error; check(await sb.from('sets').insert(core)) }
  }

  let rows = Object.values(prs || {})
  if (rows.length) { // a workout that syncs late must not replace a better record saved since
    const now = await sb.from('personal_records').select('exercise_name,best_set_volume').in('exercise_name', rows.map((x) => x.exercise_name)); check(now)
    const best = Object.fromEntries(now.data.map((x) => [x.exercise_name, Number(x.best_set_volume) || 0])); rows = rows.filter((x) => !(best[x.exercise_name] > x.best_set_volume))
  }
  if (rows.length) {
    const p = await sb.from('personal_records').upsert(rows, { onConflict: 'exercise_name' })
    if (p.error) { if (!noColumn(p.error)) throw p.error
      check(await sb.from('personal_records').upsert(rows.map(({ exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at }) => ({ exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at })), { onConflict: 'exercise_name' })) }
  }
  return true
}

async function sendWorkoutDel([id]) {
  check(await sb.from('sets').delete().eq('workout_id', id)); check(await sb.from('workouts').delete().eq('id', id))
  const left = await sb.from('workouts').select('id').eq('id', id); check(left)
  if (left.data.length) throw new Error('Supabase did not allow the delete. Check the delete policy on the workouts table.')
  return true
}
// Sets one exercise's record exactly, even if it went down after an edit. Older rows saved under another name for the same exercise are removed.
async function sendRecord([id, row]) {
  const all = await sb.from('personal_records').select('exercise_name'); check(all)
  const old = all.data.map((x) => x.exercise_name).filter((x) => exId(x) === id && x !== row?.exercise_name)
  if (old.length) check(await sb.from('personal_records').delete().in('exercise_name', old))
  if (row) { const { error } = await sb.from('personal_records').upsert(row, { onConflict: 'exercise_name' })
    if (error) { if (!noColumn(error)) throw error; const { exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at } = row; check(await sb.from('personal_records').upsert({ exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at }, { onConflict: 'exercise_name' })) } }
  return true
}

const DCOLS = ['date', 'steps', 'bodyweight_kg', 'sleep_hours', 'energy_score', 'soreness_score', 'readiness_score', 'recovery_checks', 'resting_hr', 'source', 'updated_at']
async function sendDaily([row]) {
  const r = Object.fromEntries(DCOLS.filter((k) => row[k] !== undefined).map((k) => [k, row[k]])), put = (x) => sb.from('daily_metrics').upsert(x, { onConflict: 'date' })
  let { error } = await put(r)
  if (noColumn(error)) { delete r.resting_hr; ({ error } = await put(r)) } // supabase-v416.sql not run yet
  if (noTable(error)) return 'device'
  if (error) throw error
  return true
}
async function sendMedia([muscle, dataUrl]) {
  if (!dataUrl) return optional(() => sb.from('muscle_media').delete().eq('muscle', muscle))([])
  const blob = await (await fetch(dataUrl)).blob(), path = muscle.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.jpg'
  check(await sb.storage.from('muscle-media').upload(path, blob, { upsert: true, contentType: 'image/jpeg' }))
  const image_url = sb.storage.from('muscle-media').getPublicUrl(path).data.publicUrl + '?v=' + Date.now()
  return optional(() => sb.from('muscle_media').upsert({ muscle, image_url, updated_at: stamp() }, { onConflict: 'muscle' }))([])
}
const stamp = () => new Date().toISOString()
setSenders({
  workout: sendWorkout, workoutDel: sendWorkoutDel, record: sendRecord, daily: sendDaily, media: sendMedia,
  schedule: async ([s]) => { check(await sb.from('schedule').upsert(s, { onConflict: 'day_of_week' })); return true },
  template: optional((t) => sb.from('templates').upsert({ id: t.id, name: t.name, payload: t, updated_at: stamp() })),
  templateDel: optional((id) => sb.from('templates').delete().eq('id', id)),
  note: optional((r) => sb.from('exercise_notes').upsert({ ...r, updated_at: stamp() }, { onConflict: 'exercise_name' })),
  profile: optional((p) => sb.from('profile').upsert({ id: 'me', payload: p, updated_at: stamp() })),
  rec: optional((t) => sb.from('recovery_templates').upsert({ id: t.id, title: t.title, description: t.description || '', est_duration: t.est_duration || '', items: t.items || [], sort_order: t.sort_order || 0, updated_at: stamp() })),
  recDel: optional((id) => sb.from('recovery_templates').delete().eq('id', id)),
  goals: optional((g) => sb.from('daily_goals').upsert({ goal_date: g.goal_date, protocol_title: g.protocol_title, items: g.items, tpl_ids: g.tpl_ids, logged: !!g.logged, updated_at: stamp() }, { onConflict: 'goal_date' })),
})

// ---------- what the app calls: true = synced, 'device' = phone only (optional SQL not run), text = queued for retry ----------
const out = (type, key, label, ...args) => (sb ? send(type, key, label, args) : Promise.resolve(true))
export const pushWorkout = (w, prs) => out('workout', 'workout:' + w.id, workoutLabel(w), w, prs)
export const replaceWorkout = (w) => out('workout', 'workout:' + w.id, workoutLabel(w), w, {}, true)
export const deleteWorkout = (w) => out('workoutDel', 'workout:' + w.id, 'Deleted ' + workoutLabel(w).toLowerCase(), w.id)
export const pushRecord = (id, row) => out('record', 'record:' + id, 'Record: ' + (row?.exercise_name || id), id, row)
export const pushSchedule = (s) => out('schedule', 'schedule', 'Weekly plan', s)
export const pushTemplate = (t) => out('template', 'template:' + t.id, 'Template: ' + t.name, t)
export const deleteTemplate = (id) => out('templateDel', 'template:' + id, 'Deleted template', id)
export const pushNotes = async (rows) => { let r = true; for (const x of rows) { const v = await out('note', 'note:' + x.exercise_name.toLowerCase(), 'Note: ' + x.exercise_name, x); if (v !== true) r = v } return r }
export const pushProfile = (p) => out('profile', 'profile', 'Profile', p)
// Only changed fields are sent, so a check-in never overwrites newer steps from the iPhone Shortcut. Unsent changes for the same day are combined.
export const pushDaily = (patch) => { const key = 'daily:' + patch.date, waiting = queueInfo().items.find((q) => q.key === key); return out('daily', key, 'Daily check-in, ' + patch.date, { ...(waiting?.args[0] || {}), ...patch }) }
export const pushMedia = (muscle, dataUrl) => out('media', 'media:' + muscle, 'Muscle image: ' + muscle, muscle, dataUrl)
export const pushRecTemplate = (t) => out('rec', 'rec:' + t.id, 'Recovery protocol: ' + t.title, t)
export const deleteRecTemplate = (id) => out('recDel', 'rec:' + id, 'Deleted recovery protocol', id)
export const pushGoals = (g) => out('goals', 'goals:' + g.goal_date, "Today's Goals, " + g.goal_date, g)
