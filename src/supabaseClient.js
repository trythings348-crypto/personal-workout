import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const cloudUrl = import.meta.env.VITE_SUPABASE_URL
export const cloudKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isCloud = Boolean(url && key)
const sb = isCloud ? createClient(url, key) : null

const LS = 'workout-os-v1'
const blank = () => ({
  workouts: [], prs: {}, templates: [], notes: {}, daily: {}, muscleMedia: {}, recoveryTemplates: [], dailyGoals: {}, recSeeded: false, bodyweight: 80, profile: { weight_kg: 80, height_cm: '', resting_hr: '', step_target: '', units: 'kg', bw_in_volume: true, name: '' },
  schedule: Array.from({ length: 7 }, (_, d) => ({ day_of_week: d, title: '', session_type: '', reminder_note: '' })),
})
const readLocal = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return blank() } }
export const saveLocal = (d) => { try { localStorage.setItem(LS, JSON.stringify(d)) } catch {} }
const parse = (s) => { try { return JSON.parse(s) || {} } catch { return { text: s || '' } } }

// Extended v1 metadata lives as JSON in workouts.notes, so core columns stay untouched.
export async function load() {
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
    const nq = await sb.from('exercise_notes').select('*')
    const notes = nq.error ? local.notes : Object.fromEntries(nq.data.map((r) => [r.exercise_name.toLowerCase(), r.note]))
    const pq = await sb.from('profile').select('*').eq('id', 'me').maybeSingle()
    const profile = pq.error || !pq.data ? local.profile : { ...local.profile, ...pq.data.payload }
    const rq = await sb.from('recovery_templates').select('*').order('sort_order', { ascending: true })
    const recoveryTemplates = rq.error || !rq.data.length ? local.recoveryTemplates : rq.data.map((r) => ({ id: r.id, title: r.title, description: r.description || '', est_duration: r.est_duration || '', items: r.items || [] }))
    const gq = await sb.from('daily_goals').select('*').order('goal_date', { ascending: false }).limit(60)
    const dailyGoals = gq.error ? local.dailyGoals : { ...local.dailyGoals, ...Object.fromEntries(gq.data.map((r) => [r.goal_date, { ...r }])) }
    const dq = await sb.from('daily_metrics').select('*').order('date', { ascending: false }).limit(120)
    const daily = dq.error ? local.daily : { ...local.daily, ...Object.fromEntries(dq.data.map((r) => [r.date, r])) }
    const mq = await sb.from('muscle_media').select('*')
    const muscleMedia = mq.error ? local.muscleMedia : { ...local.muscleMedia, ...Object.fromEntries(mq.data.map((r) => [r.muscle, r.image_url])) }
    const data = { ...local, workouts, prs, schedule, templates, notes, profile, daily, muscleMedia, recoveryTemplates, dailyGoals, bodyweight: Number(profile.weight_kg) || local.bodyweight }
    saveLocal(data)
    return { data, status: 'cloud' }
  } catch { return { data: local, status: 'offline' } }
}

export async function pushWorkout(w, prs) {
  if (!sb) return true
  try {
    const meta = { text: w.notes, duration_seconds: w.duration_seconds, exercises: w.exercises,
      conditioning: w.conditioning, mobility: w.mobility, sauna: w.sauna, pr_count: w.pr_count, title: w.title, session_load: w.session_load, intervals: w.intervals, medals: w.medals || [], bw_kg: w.bw_kg, bw_counted: w.bw_counted }
    const base = { id: w.id, workout_date: w.workout_date, session_type: w.session_type, resting_hr: w.resting_hr, rpe: w.rpe, notes: JSON.stringify(meta), ai_feedback: null }
    let { error } = await sb.from('workouts').insert({ ...base, duration_seconds: w.duration_seconds, medal_count: w.medals?.length || 0, session_load: w.session_load, srpe: w.rpe, intervals: w.intervals })
    if (error) ({ error } = await sb.from('workouts').insert(base))
    if (error) throw error
    const core = [], ext = []
    w.exercises.forEach((e) => e.sets.forEach((s, i) => {
      const base = { workout_id: w.id, exercise_name: e.name, set_number: i + 1,
        weight_kg: Number(s.weight) || 0, reps: Number(s.reps) || null, volume: s.volume, is_pr: s.is_pr }
      core.push(base)
      ext.push({ ...base, muscle_group: e.muscle, secondary_muscles: e.secondary || [], height_cm: Number(s.height) || null, distance_m: Number(s.dist) || null, exercise_mode: e.mode, added_load_kg: e.mode === 'weight' ? 0 : Number(s.weight) || 0,
        duration_sec: Number(s.sec) || null, is_drop_set: !!s.drop, superset_group: e.superset || null, image_url: null, is_warmup: !!s.warm, set_type: s.warm ? 'warmup' : s.drop ? 'drop' : 'working' })
    }))
    if (w.intervals?.done) for (let i = 1; i <= w.intervals.done; i++) { // one set row per completed interval round
      const b = { workout_id: w.id, exercise_name: 'Interval rounds', set_number: i, weight_kg: 0, reps: 1, volume: 0, is_pr: false }
      core.push(b); ext.push({ ...b, exercise_mode: 'interval', work_sec: w.intervals.work, rest_sec: w.intervals.rest, duration_sec: w.intervals.work })
    }
    if (core.length) {
      const r = await sb.from('sets').insert(ext)
      if (r.error) { const r2 = await sb.from('sets').insert(core); if (r2.error) throw r2.error }
    }
    const rows = Object.values(prs)
    if (rows.length) {
      let r = await sb.from('personal_records').upsert(rows, { onConflict: 'exercise_name' })
      if (r.error) { // extended PR columns missing: retry with core columns only
        const core = rows.map(({ exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at }) => ({ exercise_name, best_set_volume, best_weight_kg, best_reps, achieved_at }))
        r = await sb.from('personal_records').upsert(core, { onConflict: 'exercise_name' }); if (r.error) throw r.error }
    }
    return true
  } catch (e) { return e?.message || 'Unknown error' }
}

export async function pushSchedule(schedule) {
  if (!sb) return true
  const { error } = await sb.from('schedule').upsert(schedule, { onConflict: 'day_of_week' })
  return error ? error.message : true
}

// v2: templates. Every push returns true or an error message string so the UI can surface RLS/schema problems.
export async function pushTemplate(t) {
  if (!sb) return true
  const { error } = await sb.from('templates').upsert({ id: t.id, name: t.name, payload: t, updated_at: new Date().toISOString() })
  return error ? error.message : true
}
export async function deleteTemplate(id) {
  if (!sb) return true
  const { error } = await sb.from('templates').delete().eq('id', id)
  return error ? error.message : true
}

// v3: exercise coach notes carried forward between sessions
export async function pushNotes(rows) {
  if (!sb) return true
  const { error } = await sb.from('exercise_notes').upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: 'exercise_name' })
  return error ? error.message : true
}

// v3.1: single-row profile (id = 'me') with a JSON payload; returns true or an error message
export async function pushProfile(p) {
  if (!sb) return true
  const { error } = await sb.from('profile').upsert({ id: 'me', payload: p, updated_at: new Date().toISOString() })
  return error ? error.message : true
}

// v4: daily metrics (idempotent upsert on date) and muscle images (Supabase Storage bucket 'muscle-media')
const DCOLS = ['date', 'steps', 'bodyweight_kg', 'sleep_hours', 'energy_score', 'soreness_score', 'readiness_score', 'recovery_checks', 'source', 'updated_at']
export async function pushDaily(row) {
  if (!sb) return true
  const r = Object.fromEntries(DCOLS.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]))
  const { error } = await sb.from('daily_metrics').upsert(r, { onConflict: 'date' })
  return error ? error.message : true
}
export async function pushMedia(muscle, dataUrl) {
  if (!sb) return true
  try {
    if (!dataUrl) { const { error } = await sb.from('muscle_media').delete().eq('muscle', muscle); if (error) throw error; return true }
    const blob = await (await fetch(dataUrl)).blob(), path = muscle.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.jpg'
    const up = await sb.storage.from('muscle-media').upload(path, blob, { upsert: true, contentType: 'image/jpeg' }); if (up.error) throw up.error
    const url = sb.storage.from('muscle-media').getPublicUrl(path).data.publicUrl + '?v=' + Date.now()
    const { error } = await sb.from('muscle_media').upsert({ muscle, image_url: url, updated_at: new Date().toISOString() }, { onConflict: 'muscle' }); if (error) throw error
    return true
  } catch (e) { return e?.message || 'Upload failed' }
}

// v4.1.1: recovery protocols and per-day goal checklists. Each returns true or an error message (the app falls back to the device if the tables do not exist yet).
export async function pushRecTemplate(t) {
  if (!sb) return true
  const { error } = await sb.from('recovery_templates').upsert({ id: t.id, title: t.title, description: t.description || '', est_duration: t.est_duration || '', items: t.items || [], sort_order: t.sort_order || 0, updated_at: new Date().toISOString() })
  return error ? error.message : true
}
export async function deleteRecTemplate(id) {
  if (!sb) return true
  const { error } = await sb.from('recovery_templates').delete().eq('id', id)
  return error ? error.message : true
}
export async function pushGoals(row) {
  if (!sb) return true
  const { error } = await sb.from('daily_goals').upsert({ goal_date: row.goal_date, protocol_title: row.protocol_title, items: row.items, tpl_ids: row.tpl_ids, logged: !!row.logged, updated_at: new Date().toISOString() }, { onConflict: 'goal_date' })
  return error ? error.message : true
}
