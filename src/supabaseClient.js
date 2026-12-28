import { createClient } from '@supabase/supabase-js'
import { addToQueue, queueInfo, send, setSenders } from './syncQueue.js'
import { exId } from './data/exercises.js'
import { parseDecimal as num } from './lib/number.js'
import { safeSet } from './lib/storage.js'
import { cleanPlan } from './lib/schedule.js'
import { GARMIN_KEYS, KEEP, mergeActivities, slimDay } from './lib/garmin.js'
import { cleanRequestUrl, isValidSupabaseUrl, normalizeSupabaseUrl, restUrl } from './lib/supabaseUrl.js'

// ---------- connection. A URL and key saved on this phone (Profile > Integrations) win over the ones built in by Vercel. ----------
const CFG = 'wos-cloud'
const readCfg = () => { try { return JSON.parse(localStorage.getItem(CFG)) || {} } catch { return {} } }
const saved = readCfg(), rawEnv = import.meta.env.VITE_SUPABASE_URL || ''
const own = { url: normalizeSupabaseUrl(saved.url), key: String(saved.key || '').trim() }, env = { url: normalizeSupabaseUrl(rawEnv), key: String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim() }
if (saved.url && saved.url !== own.url) try { localStorage.setItem(CFG, JSON.stringify(own)) } catch { /* the cleaned value is still used now */ }
const usable = (c) => Boolean(c.key && isValidSupabaseUrl(c.url)), cfg = usable(own) ? own : env
export const cloudUrl = cfg.url, cloudKey = cfg.key, isCloud = usable(cfg)
export const cloudSource = cfg === own ? 'phone' : isCloud ? 'vercel' : 'none', hasEnv = usable(env)
export const envFixed = cloudSource === 'vercel' && rawEnv.trim() !== env.url // the Vercel value had extra text such as /rest/v1/
export const saveCloud = (url, key) => localStorage.setItem(CFG, JSON.stringify({ url: normalizeSupabaseUrl(url), key: key.trim() }))
export const clearCloud = () => localStorage.removeItem(CFG)
// Weak gym signal can leave a request hanging forever, so give up after 15 seconds and let the queue retry
const timedFetch = (u, o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); return fetch(cleanRequestUrl(u), { ...o, signal: c.signal }).finally(() => clearTimeout(t)) }
// Tries a URL and key before they are saved. Returns '' when they work, otherwise what is wrong.
export async function testCloud(rawUrl, rawKey) {
  const url = normalizeSupabaseUrl(rawUrl), key = rawKey.trim()
  if (!isValidSupabaseUrl(url)) return 'That is not a valid URL. It should look like https://your-project.supabase.co'
  if (!key) return 'Enter the anon key.'
  let role = ''; try { role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { /* not a JWT key */ }
  if (role === 'service_role' || key.startsWith('sb_secret_')) return 'That is a secret key. Use the anon (publishable) key instead.'
  try {
    const r = await timedFetch(restUrl(url, 'workouts', 'select=id&limit=1'), { headers: { apikey: key, Authorization: 'Bearer ' + key } })
    if (r.ok) return ''
    if (r.status === 401 || r.status === 403) return 'Supabase rejected the key.'
    const m = await r.json().catch(() => ({})); return m.message || 'Supabase answered with error ' + r.status + '.'
  } catch { return 'Could not reach that address. Check the URL and your connection.' }
}
// Read-only check of every table. An empty table that should hold rows is reported, because a missing read policy also looks empty.
export const TABLES = ['workouts', 'sets', 'personal_records', 'schedule', 'templates', 'exercise_notes', 'profile', 'daily_metrics', 'recovery_templates', 'daily_goals', 'muscle_media', 'garmin_activities']
export const checkTables = (expect = {}) => Promise.all(TABLES.map(async (table) => {
  try {
    const r = await timedFetch(restUrl(cloudUrl, table, 'select=*&limit=1'), { headers: { apikey: cloudKey, Authorization: 'Bearer ' + cloudKey, Prefer: 'count=exact' } }), j = await r.json().catch(() => null), code = j?.code || ''
    if (r.ok && Array.isArray(j)) { const c = parseInt(r.headers.get('content-range')?.split('/')[1], 10), rows = Number.isNaN(c) ? j.length : c
      return !rows && expect[table] ? { table, ok: false, text: 'No rows visible, check RLS read policy' } : { table, ok: true, text: 'OK' + (Number.isNaN(c) ? '' : `, ${c} row${c === 1 ? '' : 's'}`) } }
    if (r.status === 401 || r.status === 403 || code === '42501') return { table, ok: false, text: 'Permission denied / RLS' }
    if (code === 'PGRST205' || code === '42P01') return { table, ok: false, text: 'Missing table' }
    if (code === 'PGRST125' || !j || r.status === 404) return { table, ok: false, text: 'URL error' }
    return { table, ok: false, text: j.message || 'Error ' + r.status }
  } catch { return { table, ok: false, text: navigator.onLine === false ? 'Offline' : 'URL error or no connection' } }
}))
const sb = isCloud ? createClient(cloudUrl, cloudKey, { global: { fetch: timedFetch } }) : null
export { flushQueue, onQueue, persistQueue, queueInfo } from './syncQueue.js'

const LS = 'workout-os-v1'
const blank = () => ({
  workouts: [], prs: {}, templates: [], notes: {}, daily: {}, muscleMedia: {}, recoveryTemplates: [], dailyGoals: {}, garminActivities: [], recSeeded: false, bodyweight: 80, profile: { weight_kg: 80, height_cm: '', resting_hr: '', step_target: '', units: 'kg', bw_in_volume: true, name: '' },
  schedule: Array.from({ length: 7 }, (_, d) => ({ day_of_week: d, title: '', session_type: '', reminder_note: '' })),
})
let memory = null // the newest data while the phone cannot store it
export const hasLocal = () => { if (memory) return true; try { return !!localStorage.getItem(LS) } catch { return false } }
export const readLocal = () => { if (memory) return memory; try { return { ...blank(), ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return blank() } }
// True only when the data is really on the phone. Otherwise the newest copy is kept in memory.
export const saveLocal = (d) => { const ok = safeSet(LS, JSON.stringify(d)); memory = ok ? null : d; return ok }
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
    else if (type === 'profile') { d.profile = { ...d.profile, ...a }; d.bodyweight = num(a.weight_kg) || d.bodyweight }
    else if (type === 'daily') d.daily = { ...d.daily, [a.date]: { ...d.daily[a.date], ...a } }
    else if (type === 'media') { d.muscleMedia = { ...d.muscleMedia }; if (b) d.muscleMedia[a] = b; else delete d.muscleMedia[a] }
    else if (type === 'rec') d.recoveryTemplates = put(d.recoveryTemplates, a)
    else if (type === 'recDel') d.recoveryTemplates = d.recoveryTemplates.filter((x) => x.id !== a)
    else if (type === 'goals') d.dailyGoals = { ...d.dailyGoals, [a.goal_date]: a } })
  d.workouts = [...d.workouts].sort((x, y) => String(y.workout_date).localeCompare(String(x.workout_date)) || String(y.created_at).localeCompare(String(x.created_at)))
  return d
}
// First successful load from a project: queue everything that exists only on this phone, so the cloud copy cannot replace it.
// Failed syncs were not tracked before v4.1.6, and a wrong URL kept every load from finishing. Items already in the queue are left as they are.
function rescueUnsynced(local, cloud) {
  const FLAG = 'wos-rescued'
  try { const f = localStorage.getItem(FLAG); if (f === '1') localStorage.setItem(FLAG, cloudUrl); if (f === '1' || f === cloudUrl) return } catch { return }
  if (hasLocal()) {
    const queued = new Set(queueInfo().items.map((q) => q.key)), add = (type, key, label, ...args) => { if (!queued.has(key)) addToQueue(type, key, label, args) }
    const missing = (l, c) => { const have = new Set((c || []).map((x) => x.id)); return c ? (l || []).filter((x) => x.id && !have.has(x.id)) : [] }, some = (v) => v !== null && v !== undefined && v !== ''
    missing(local.workouts, cloud.workouts).forEach((w) => add('workout', 'workout:' + w.id, workoutLabel(w), w, {}))
    missing(local.templates, cloud.templates).forEach((t) => add('template', 'template:' + t.id, 'Template: ' + t.name, t))
    missing(local.recoveryTemplates, cloud.rec).forEach((t) => add('rec', 'rec:' + t.id, 'Recovery protocol: ' + t.title, t))
    const best = {}, top = (r) => num(r?.best_set_volume), mine = {}
    cloud.prs.forEach((r) => { const id = exId(r.exercise_name); best[id] = Math.max(best[id] || 0, top(r)) })
    Object.entries(local.prs).forEach(([k, r]) => { const id = exId(r.exercise_name || k); if (id && top(r) > top(mine[id])) mine[id] = { ...r, exercise_name: r.exercise_name || k } })
    Object.entries(mine).forEach(([id, r]) => { if (top(r) > (best[id] || 0)) add('record', 'record:' + id, 'Record: ' + r.exercise_name, id, r) })
    if (cloud.notes) { const have = new Set(cloud.notes.map((r) => exId(r.exercise_name))); Object.entries(local.notes).forEach(([k, note]) => { if (note && !have.has(exId(k))) add('note', 'note:' + k.toLowerCase(), 'Note: ' + k, { exercise_name: k, note }) }) }
    if (cloud.noProfile) add('profile', 'profile', 'Profile', local.profile)
    const plan = (d) => d && (d.title || d.session_type), day = (i) => cloud.schedule.find((x) => x.day_of_week === i)
    if (local.schedule.some((d) => plan(d) && !plan(day(d.day_of_week)))) add('schedule', 'schedule', 'Weekly plan', local.schedule.map((d) => (plan(day(d.day_of_week)) ? day(d.day_of_week) : d)))
    // For days that exist in both places, only values the cloud does not have are sent. Days older than the loaded range are left alone.
    const inRange = (rows, k, max) => { const from = rows.length < max ? '' : rows[rows.length - 1][k]; return ([d]) => d >= from }
    if (cloud.daily) Object.entries(local.daily).filter(inRange(cloud.daily, 'date', 120)).forEach(([date, row]) => { const c = cloud.daily.find((x) => x.date === date) || {}
      const p = Object.fromEntries(DCOLS.filter((k) => k !== 'date' && k !== 'updated_at' && some(row[k]) && !some(c[k])).map((k) => [k, row[k]]))
      if (Object.keys(p).some((k) => k !== 'source')) add('daily', 'daily:' + date, 'Daily check-in, ' + date, { ...p, date, updated_at: c.updated_at || row.updated_at || stamp() }) })
    if (cloud.goals) Object.entries(local.dailyGoals).filter(inRange(cloud.goals, 'goal_date', 200)).forEach(([date, g]) => { if (!cloud.goals.some((x) => x.goal_date === date)) add('goals', 'goals:' + date, "Today's Plan, " + date, { ...g, goal_date: date }) })
    if (cloud.media) Object.entries(local.muscleMedia).forEach(([m, u]) => { if (String(u).startsWith('data:') && !cloud.media.some((x) => x.muscle === m)) add('media', 'media:' + m, 'Muscle image: ' + m, m, u) })
  }
  try { localStorage.setItem(FLAG, cloudUrl) } catch { /* runs again next time, which is safe */ }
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
        sauna: m.sauna || null, pr_count: m.pr_count || 0, title: m.title || '', session_load: r.session_load ?? m.session_load ?? null, intervals: m.intervals || null, medals: m.medals || [], bw_kg: m.bw_kg ?? null, bw_counted: m.bw_counted ?? null, ...(m.quick ? { quick: m.quick } : {}), ...(m.sessionMode ? { sessionMode: m.sessionMode, overrideMeta: m.overrideMeta } : {}), ...(m.templateId !== undefined ? { templateId: m.templateId } : {}) }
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
    const recoveryTemplates = rq.error || !rq.data.length ? local.recoveryTemplates : rq.data.map((r) => ({ id: r.id, title: r.title, description: r.description || '', est_duration: r.est_duration || '', ...unpackRec(r.items) }))
    const gq = await sb.from('daily_goals').select('*').order('goal_date', { ascending: false }).limit(200)
    const dailyGoals = gq.error ? local.dailyGoals : { ...local.dailyGoals, ...Object.fromEntries(gq.data.map((r) => [r.goal_date, unpackGoals(r)])) }
    const dq = await sb.from('daily_metrics').select('*').order('date', { ascending: false }).limit(120)
    if (dq.data) dq.data = dq.data.map(slimDay) // the raw Garmin answers stay in Supabase
    const daily = dq.error ? local.daily : { ...local.daily, ...Object.fromEntries(dq.data.map((r) => [r.date, { ...local.daily[r.date], ...r }])) }
    const aq = await garminRows()
    const mq = await sb.from('muscle_media').select('*')
    const muscleMedia = mq.error ? local.muscleMedia : { ...local.muscleMedia, ...Object.fromEntries(mq.data.map((r) => [r.muscle, r.image_url])) }
    const got = (q) => (q.error ? null : q.data)
    rescueUnsynced(local, { workouts, prs: p.data, schedule: s.data, templates: t.error ? null : templates, rec: got(rq), notes: got(nq), noProfile: !pq.error && !pq.data, daily: got(dq), goals: got(gq), media: got(mq) })
    const data = withPending({ ...local, workouts, prs, schedule, templates, notes, profile, daily, muscleMedia, recoveryTemplates, dailyGoals, garminActivities: aq.error ? local.garminActivities : mergeActivities(local.garminActivities, aq.data), bodyweight: num(profile.weight_kg) || local.bodyweight })
    return { data, status: 'cloud' }
  } catch { return { data: readLocal(), status: 'offline' } }
}

// Garmin activities are read only. The sync function on the server writes them.
const garminRows = () => sb.from('garmin_activities').select('garmin_activity_id,activity_date,start_time_local,name,activity_type,duration_sec,distance_m,avg_hr,max_hr,calories,aerobic_te,anaerobic_te').order('start_time_local', { ascending: false }).limit(KEEP)
export async function loadGarmin() {
  if (!sb) return null
  try { const [d, a] = await Promise.all([sb.from('daily_metrics').select('*').order('date', { ascending: false }).limit(15), garminRows()])
    return { daily: d.error ? [] : d.data.map(slimDay), activities: a.error ? [] : a.data } } catch { return null }
}

// ---------- senders: run by the queue. They throw to stay queued, and must be safe to repeat. ----------
const check = ({ error }) => { if (error) throw error }
const noTable = (e) => ['42P01', 'PGRST205'].includes(e?.code)
const noColumn = (e) => ['42703', 'PGRST204'].includes(e?.code)
// Optional tables: if the SQL has not been run yet, keep the data on the phone instead of retrying forever
const optional = (fn) => async (args) => { const { error } = await fn(...args); if (noTable(error)) return 'device'; if (error) throw error; return true }

async function sendWorkout([w, prs, replace], tries) {
  const meta = { text: w.notes, duration_seconds: w.duration_seconds, exercises: w.exercises,
    conditioning: w.conditioning, mobility: w.mobility, sauna: w.sauna, pr_count: w.pr_count, title: w.title, session_load: w.session_load, intervals: w.intervals, medals: w.medals || [], bw_kg: w.bw_kg, bw_counted: w.bw_counted, ...(w.quick ? { quick: w.quick } : {}), ...(w.sessionMode ? { sessionMode: w.sessionMode, overrideMeta: w.overrideMeta } : {}), ...(w.templateId !== undefined ? { templateId: w.templateId } : {}) }
  const base = { id: w.id, workout_date: w.workout_date, session_type: w.session_type, resting_hr: w.resting_hr, rpe: w.rpe, notes: JSON.stringify(meta), created_at: w.created_at }
  const put = (row) => sb.from('workouts').upsert(row, { onConflict: 'id' })
  const r = await put({ ...base, duration_seconds: w.duration_seconds, medal_count: w.medals?.length || 0, session_load: w.session_load, srpe: w.rpe, intervals: w.intervals })
  if (r.error) { if (!noColumn(r.error)) throw r.error; check(await put(base)) }

  const core = [], ext = []
  w.exercises.forEach((e) => e.sets.forEach((s, i) => {
    const row = { workout_id: w.id, exercise_name: e.name, set_number: i + 1, weight_kg: num(s.weight), reps: Math.round(num(s.reps)) || null, volume: s.volume, is_pr: s.is_pr }
    core.push(row)
    ext.push({ ...row, muscle_group: e.muscle, secondary_muscles: e.secondary || [], height_cm: num(s.height) || null, distance_m: num(s.dist) || null, exercise_mode: e.mode, added_load_kg: e.mode === 'weight' ? 0 : num(s.weight) || 0,
      duration_sec: Math.round(num(s.sec)) || null, is_drop_set: !!s.drop, superset_group: e.superset || null, image_url: null, is_warmup: !!s.warm, set_type: s.warm ? 'warmup' : s.drop ? 'drop' : s.type === 'failure' ? 'failure' : 'working' })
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
    const best = Object.fromEntries(now.data.map((x) => [x.exercise_name, num(x.best_set_volume)])); rows = rows.filter((x) => !(best[x.exercise_name] > x.best_set_volume))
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

// A protocol's schedule travels inside its items list as one extra element, so no new column is needed
const REC_META = ['scheduledDays', 'timeSlot', 'scheduledTime', 'details']
const packRec = (t) => [...(t.items || []), ...(t.scheduledDays ? [{ kind: 'meta', ...Object.fromEntries(REC_META.map((k) => [k, t[k]])) }] : [])]
const unpackRec = (items) => { const { kind, ...meta } = (items || []).find((i) => i.kind === 'meta') || {}; return { items: (items || []).filter((i) => i.kind !== 'meta'), ...meta } }

// Changes to one day's workout plan travel the same way, as one extra element of that day's items
const packGoals = (g) => { const p = cleanPlan(g.plan); return [...(g.items || []).filter((i) => i.kind !== 'plan'), ...(p ? [{ id: 'plan', kind: 'plan', skipped: true, title: '', plan: p }] : [])] }
const unpackGoals = (r) => { const items = r.items || [], p = cleanPlan(items.find((i) => i.kind === 'plan')?.plan); return { ...r, items: items.filter((i) => i.kind !== 'plan'), ...(p ? { plan: p } : {}) } }

const DCOLS = ['date', 'steps', 'bodyweight_kg', 'sleep_hours', 'energy_score', 'soreness_score', 'readiness_score', 'recovery_checks', 'resting_hr', 'source', 'updated_at']
const GARMIN_ONLY = GARMIN_KEYS.filter((k) => !DCOLS.includes(k)) // sent only when a backup restores them
async function sendDaily([row]) {
  const r = Object.fromEntries([...DCOLS, ...GARMIN_ONLY].filter((k) => row[k] !== undefined).map((k) => [k, row[k]])), put = (x) => sb.from('daily_metrics').upsert(x, { onConflict: 'date' })
  let { error } = await put(r)
  if (noColumn(error) && GARMIN_ONLY.some((k) => k in r)) { GARMIN_ONLY.forEach((k) => delete r[k]); ({ error } = await put(r)) } // supabase-garmin.sql not run yet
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
  rec: optional((t) => sb.from('recovery_templates').upsert({ id: t.id, title: t.title, description: t.description || '', est_duration: t.est_duration || '', items: packRec(t), sort_order: t.sort_order || 0, updated_at: stamp() })),
  recDel: optional((id) => sb.from('recovery_templates').delete().eq('id', id)),
  goals: optional((g) => sb.from('daily_goals').upsert({ goal_date: g.goal_date, protocol_title: g.protocol_title, items: packGoals(g), tpl_ids: g.tpl_ids, logged: !!g.logged, updated_at: stamp() }, { onConflict: 'goal_date' })),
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
export const pushGoals = (g) => out('goals', 'goals:' + g.goal_date, "Today's Plan, " + g.goal_date, g)
