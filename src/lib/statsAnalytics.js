// Numbers behind the Stats screen. Pure: no React, no storage, no clock, no network. Every input may be missing or incomplete.
// Set rules, estimated 1RM and records come from progressionEngine.js, so Stats and the running workout always agree.
import { EX_BY_ID, ID_LABEL, exId } from '../data/exercises.js'
import { parseDecimal } from './number.js'
import { shiftDay, weekStartOf as weekStart } from './schedule.js'
import { epley, isWorking, recordBase, recordHits, setText, totalLoad } from './progressionEngine.js'

const n = (v) => parseDecimal(v), r1 = (v) => Math.round(v * 10) / 10, fin = (l) => (l || []).filter((v) => typeof v === 'number' && Number.isFinite(v)), has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dayText = (d) => (/^\d{4}-\d\d-\d\d/.test(d || '') ? `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}` : '')
const commas = (v) => Math.round(v).toLocaleString('en')
const isLift = (e) => !e?.mode || e.mode === 'weight' || e.mode === 'bodyweight'

// ---------- Value axis ----------
// kind -> smallest step, smallest visible range
const AXIS = { kg: [2.5, 10], volume: [10, 200], reps: [1, 6], load: [10, 40], count: [1, 10], ratio: [0.1, 0.8] }
const niceStep = (raw, least) => { let p = 10 ** Math.floor(Math.log10(raw)); for (; ; p *= 10) for (const m of [1, 2, 2.5, 5]) { const s = Math.round(m * p * 1000) / 1000; if (s >= raw - 1e-9 && s >= least && Math.abs(s / least - Math.round(s / least)) < 1e-6) return s } }
// { min, max, step, ticks: [{ v, label }] }. Labels never repeat. Small changes stay small: the range is at least 14% of the average.
// zero: start at 0 (bars). The result can always be drawn, also for no value, one value or equal values.
export function computeCleanYAxis(values, { kind = 'kg', zero = false, lines = 4 } = {}) {
  const l = fin(values), [least, floor] = AXIS[kind] || AXIS.count; if (!l.length) return { min: 0, max: 1, step: 1, ticks: [] }
  let lo = Math.min(...l), hi = Math.max(...l); const mean = l.reduce((a, b) => a + b, 0) / l.length
  if (zero) { lo = 0; hi = Math.max(hi, floor) } else { const need = Math.max(Math.abs(mean) * 0.14, floor), span = Math.max((hi - lo) * 1.16, need), mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; if (lo < 0 && Math.min(...l) >= 0) { hi -= lo; lo = 0 } }
  const step = niceStep((hi - lo) / lines, least), low = Math.min(...l), top = Math.max(...l) // an edge just past a line does not add a whole step
  const a = Math.min(Math.floor(lo / step + 0.15), zero ? 0 : Math.floor(low / step + 1e-9)), b = Math.max(a + 1, Math.ceil(hi / step - 0.15), Math.ceil(top / step - 1e-9)), ks = Array.from({ length: b - a + 1 }, (_, i) => Math.round((a + i) * step * 1000) / 1000)
  const short = ks.every((v) => !v || v >= 10000) && step >= 100 && step % 100 === 0, dec = (String(step).split('.')[1] || '').length
  const label = (v) => (kind === 'ratio' ? v.toFixed(Math.max(1, dec)) : short ? (v ? (v / 1000).toFixed(1) + 'k' : '0') : v.toLocaleString('en', { maximumFractionDigits: dec }))
  return { min: ks[0], max: ks[ks.length - 1], step, ticks: ks.map((v) => ({ v, label: label(v) })) }
}
// Which points get a date: evenly spread, always the last, never the same text twice in a row
export function pickDates(days, room) {
  const c = days.length; if (!c) return []
  const most = Math.max(1, Math.min(c, Math.floor(room))), gap = Math.max(1, Math.ceil((c - 1) / Math.max(1, most - 1))), out = []
  for (let i = c - 1; i >= 0; i -= gap) if (!out.length || days[out[0]] !== days[i]) out.unshift(i)
  return out
}

// ---------- Sets ----------
const logged = (s) => !!s && s.done !== false && s.completed !== false
const isWarm = (s) => !!s.warm || s.type === 'warmup' || s.type === 'W', isDrop = (s) => !!s.drop || s.type === 'drop' || s.type === 'D'
// Hard set: a finished working or failure set with a value in it. Sets that wait for a weight check were still done, so they count here (not for records).
export const isHardSet = (s) => logged(s) && !isWarm(s) && !isDrop(s) && [s.reps, s.sec, s.dist].some((v) => n(v) > 0)
export const hardSets = (w) => (w?.exercises || []).reduce((a, e) => a + (e?.sets || []).filter(isHardSet).length, 0)
export const setLabels = (sets) => { let c = 0; return (sets || []).map((s) => { if (isWarm(s)) return 'W'; if (isDrop(s)) return 'D'; c++; return s.type === 'failure' || s.type === 'F' ? 'F' : String(c) }) }

// ---------- Records ----------
const old2new = (a, b) => String(a.workout_date).localeCompare(String(b.workout_date)) || String(a.created_at || '').localeCompare(String(b.created_at || ''))
const RANK = { e1rm: 3, weight: 2, reps: 1 }
// Map: workout id -> { count, wins: [{ id, name, exercise, set, setId, kind }] }. At most one record per exercise and workout.
// The first workout with an exercise only sets the starting point. modeOf(name) says whether body weight counts for the lift.
export function computeTrueSessionPRs(workouts, { modeOf = () => 'external', bodyweightKg = 0 } = {}) {
  const out = new Map(), bases = new Map(), modes = new Map()
  ;[...(workouts || [])].filter((w) => w?.workout_date).sort(old2new).forEach((w) => {
    const wins = [], groups = new Map(), body = n(w.bw_kg) || n(bodyweightKg)
    ;(w.exercises || []).forEach((e, exercise) => { if (!e || !isLift(e)) return; const id = exId(e.name), g = groups.get(id) || { name: e.name, mode: e.mode, sets: [] }
      ;(e.sets || []).forEach((s, set) => { if (logged(s) && isWorking(s)) g.sets.push({ ...s, done: true, at: { exercise, set, setId: s.id } }) }); groups.set(id, g) })
    groups.forEach((g, id) => { if (!g.sets.length) return
      if (!modes.has(id)) modes.set(id, modeOf(g.name)); const load = modes.get(id), base = bases.get(id) || { any: false, sessions: 0, kg: 0, load: 0, rm: 0, sets: [] }
      const best = recordHits(base, g, load, body).map((h, i) => (h?.kinds ? { ...h, kind: h.kinds[0], at: g.sets[i].at } : null)).filter(Boolean).sort((a, b) => RANK[b.kind] - RANK[a.kind] || b.e1rm - a.e1rm || b.weight - a.weight || b.reps - a.reps)[0]
      if (best) wins.push({ id, name: g.name, kind: best.kind, ...best.at })
      const now = recordBase([{ bw_kg: body, exercises: [g] }], g.name, load, body)
      bases.set(id, { any: base.any || now.any, sessions: base.sessions + now.sessions, kg: Math.max(base.kg, now.kg), load: Math.max(base.load, now.load), rm: Math.max(base.rm, now.rm), sets: [...base.sets, ...now.sets] }) })
    out.set(w.id, { count: wins.length, wins }) })
  return out
}

// ---------- One exercise ----------
// Lifts that were logged, last one first: { id, name, count, last }
export function liftList(workouts) {
  const m = new Map(); (workouts || []).forEach((w) => { const seen = new Set(); (w?.exercises || []).forEach((e) => { if (!e || !isLift(e) || !(e.sets || []).some((s) => logged(s) && isWorking(s) && n(s.reps) > 0)) return
    const id = exId(e.name), x = m.get(id) || { id, name: e.name, last: '', count: 0 }; if (!seen.has(id)) x.count++; seen.add(id); if (w.workout_date > x.last) { x.last = w.workout_date; x.name = e.name } m.set(id, x) }) })
  return [...m.values()].sort((a, b) => b.last.localeCompare(a.last) || b.count - a.count) // equal: in the order of the workout
}
// One point per workout, oldest first: { d, wid, best, top, e1, volume, sets, pr }. e1 is null when no set had 1 to 12 reps with a load.
export function exercisePoints(workouts, id, { loadMode = 'external', bodyweightKg = 0, prs } = {}) {
  return [...(workouts || [])].filter((w) => w?.workout_date).sort(old2new).map((w) => {
    const l = (w.exercises || []).filter((e) => e && isLift(e) && exId(e.name) === id).flatMap((e) => (e.sets || []).filter((s) => logged(s) && isWorking(s) && n(s.reps) > 0).map((s) => { const weight = n(s.weight), reps = Math.floor(n(s.reps)); return { weight, reps, e1: epley(totalLoad(weight, loadMode, n(w.bw_kg) || n(bodyweightKg)), reps), volume: has(s.volume) ? Number(s.volume) : weight * reps } }))
    if (!l.length) return null
    const top = [...l].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0], best = [...l].sort((a, b) => b.e1 - a.e1 || b.weight - a.weight || b.reps - a.reps)[0]
    return { d: w.workout_date, wid: w.id, best: best.e1 ? best : top, top, e1: best.e1 ? r1(best.e1) : null, volume: Math.round(l.reduce((a, s) => a + s.volume, 0)), sets: l.length, pr: !!prs?.get(w.id)?.wins.some((x) => x.id === id) } }).filter(Boolean)
}
export const RANGES = { '1M': 30, '3M': 90, All: 0 }
export const inRange = (points, range, today) => (RANGES[range] ? points.filter((p) => p.d > shiftDay(today, -RANGES[range])) : points)
// What a metric plots. Lifts without any weight (push-ups) are followed by their reps.
export const metricOf = (points, metric) => { const bare = points.length > 0 && points.every((p) => !p.top.weight)
  return metric === 'Volume' ? { kind: 'volume', unit: ' kg', get: (p) => p.volume || null } : metric === 'Top Set' ? (bare ? { kind: 'reps', unit: ' reps', get: (p) => p.top.reps } : { kind: 'kg', unit: ' kg', get: (p) => p.top.weight }) : { kind: 'kg', unit: ' kg', get: (p) => p.e1 } }
const sign = (v, unit) => `${v > 0 ? '+' : ''}${v}${unit}`
const percent = (a, b) => (b > 0 ? r1((a - b) / b * 100) : null)
const setChange = (a, b) => { const kg = Math.round((a.weight - b.weight) * 100) / 100, r = a.reps - b.reps, t = [kg && sign(kg, ' kg'), r && sign(r, Math.abs(r) === 1 ? ' rep' : ' reps')].filter(Boolean); return t.length ? t.join(', ') + ' vs' : 'same as' }
// "Best set: 85 x 10 (+1 rep vs 23 Dec, +2.6% e1RM)" for the latest workout against the one before
export function insightOf(points, metric, plus) {
  const a = points[points.length - 1], b = points[points.length - 2]; if (!a) return ''
  const t = (s) => setText(s.weight, s.reps, plus), at = b && dayText(b.d)
  if (metric === 'Volume') { const p = b && percent(a.volume, b.volume); return `Volume: ${commas(a.volume)} kg in ${a.sets} ${a.sets === 1 ? 'set' : 'sets'} (${!b ? 'first session' : p === null ? `none on ${at}` : p === 0 ? `same as ${at}` : `${sign(p, '%')} vs ${at}`})` }
  const s = metric === 'Top Set' ? 'top' : 'best', p = b && a.e1 && b.e1 ? percent(a.e1, b.e1) : null
  return `${s === 'top' ? 'Top set' : 'Best set'}: ${t(a[s])}` + (b ? ` (${setChange(a[s], b[s])} ${at}${!p ? '' : ` \u00b7 ${sign(p, '% e1RM')}`})` : ' (first session)')
}
// Change over the last 6 workouts: { values, pct, state: new | up | flat | down }
export function trendOf(points) {
  const l = points.slice(-6), get = l.every((p) => p.e1) ? (p) => p.e1 : l.some((p) => p.top.weight) ? (p) => p.top.weight : (p) => p.top.reps, values = l.map(get), pct = values.length > 1 ? percent(values[values.length - 1], values[0]) : null
  return { values, pct, state: pct === null ? 'new' : Math.abs(pct) < 0.5 ? 'flat' : pct > 0 ? 'up' : 'down' }
}

// ---------- Weekly hard sets per muscle group ----------
const LARGE = [10, 16], SMALL = [8, 12]
export const MUSCLE_TARGETS = { Chest: LARGE, Back: LARGE, Shoulders: SMALL, Quads: LARGE, Hamstrings: LARGE, Glutes: LARGE, Biceps: SMALL, Triceps: SMALL, Traps: SMALL, Core: SMALL, Calves: SMALL, Forearms: SMALL, Hips: SMALL }
const GROUP = { Chest: 'Chest', Back: 'Back', Lats: 'Back', 'Upper Back': 'Back', 'Lower Back': 'Back', Shoulders: 'Shoulders', 'Shoulders (Front)': 'Shoulders', 'Shoulders (Side)': 'Shoulders', 'Shoulders (Rear)': 'Shoulders', Quads: 'Quads', Quadriceps: 'Quads', Hamstrings: 'Hamstrings', Glutes: 'Glutes', Biceps: 'Biceps', Triceps: 'Triceps', Traps: 'Traps', Neck: 'Traps', Abdominals: 'Core', Obliques: 'Core', 'Abs/Core': 'Core', Calves: 'Calves', Tibialis: 'Calves', Forearms: 'Forearms', Abductors: 'Hips', Adductors: 'Hips' }
export const muscleGroupOf = (e) => GROUP[e?.muscle] || GROUP[ID_LABEL[EX_BY_ID[exId(e?.name)]?.primaryMuscle]] || 'Other'
// period: this | last | avg (the 4 full weeks before this one, or as many as there are). Weeks start on Sunday, like everywhere in the app.
export function weeklyHardSets(workouts, today, period = 'this') {
  const start = weekStart(today), from = period === 'this' ? start : shiftDay(start, period === 'last' ? -7 : -28), end = period === 'this' ? shiftDay(start, 7) : start, first = (workouts || []).reduce((a, w) => (w?.workout_date && w.workout_date < a ? w.workout_date : a), start)
  const weeks = period === 'avg' ? Math.min(4, Math.max(1, Math.round((Date.parse(start) - Date.parse(weekStart(first))) / 6048e5))) : 1, m = {}
  ;(workouts || []).forEach((w) => { if (!w?.workout_date || w.workout_date < from || w.workout_date >= end) return
    ;(w.exercises || []).forEach((e) => { const c = (e?.sets || []).filter(isHardSet).length; if (!c) return; const g = muscleGroupOf(e), o = (m[g] = m[g] || { sets: 0, ex: {} }), id = exId(e.name); o.sets += c; o.ex[id] = { name: e.name, sets: (o.ex[id]?.sets || 0) + c } }) })
  const avg = (v) => r1(v / weeks), total = Object.values(m).reduce((a, o) => a + o.sets, 0)
  const rows = Object.entries(m).map(([group, o]) => { const target = MUSCLE_TARGETS[group] || null, sets = avg(o.sets); return { group, sets, target, state: !target ? 'none' : sets < target[0] ? 'low' : sets <= target[1] ? 'in' : 'high', exercises: Object.values(o.ex).map((x) => ({ ...x, sets: avg(x.sets) })).sort((a, b) => b.sets - a.sets) } }).sort((a, b) => b.sets - a.sets || a.group.localeCompare(b.group))
  return { rows, missing: Object.keys(MUSCLE_TARGETS).filter((g) => !m[g]), total: avg(total), hit: rows.filter((r) => r.target).length, inTarget: rows.filter((r) => r.state === 'in').length, weeks }
}

// ---------- Load and recovery ----------
const kindOfActivity = (t) => { const s = String(t || '').toLowerCase(); return /strength|weight|gym/.test(s) ? 'strength' : /swim/.test(s) ? 'swim' : /run|track|treadmill/.test(s) ? 'run' : /box|combat|martial|mma|kick/.test(s) ? 'boxing' : /yoga|pilates|stretch|mobility/.test(s) ? 'mobility' : 'other' }
// Garmin gives no session effort, so it is estimated on the same 1 to 10 scale: Training Effect (0 to 5) doubled, or heart rate, or 4.
export const garminLoad = (a) => { const min = n(a?.duration_sec) / 60, te = Math.max(n(a?.aerobic_te), n(a?.anaerobic_te)), hr = n(a?.avg_hr), rpe = te > 0 ? te * 2 : hr > 0 ? (hr - 70) / 11 : 4; return min > 0 ? Math.round(min * Math.min(10, Math.max(1, rpe))) : 0 }
const isGym = (w) => (w.exercises || []).length > 0
const span = (w) => { const end = Date.parse(w.created_at || ''), len = n(w.duration_seconds) * 1000; return Number.isNaN(end) || !len ? null : [end - len, end] }
const spanOf = (a) => { const s = Date.parse(String(a.start_time_local || '').slice(0, 19).replace(' ', 'T')); return Number.isNaN(s) ? null : [s, s + n(a.duration_sec) * 1000] }
const localDay = (t) => { const d = new Date(t), p = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
const SLACK = 20 * 6e4
// The same training in both places? A link decides. Otherwise: same day, same kind, and overlapping times when both are known.
export function isDuplicate(a, workouts) {
  const kind = kindOfActivity(a.activity_type), at = spanOf(a)
  return (workouts || []).some((w) => { if (a.linked_workout_id && String(a.linked_workout_id) === String(w.id)) return true
    if (w.workout_date !== a.activity_date) return false
    const c = w.conditioning || {}, same = kind === 'strength' ? isGym(w) : kind === 'mobility' ? !!w.mobility : kind !== 'other' && !!c[kind]; if (!same) return false
    const s = span(w); return !at || !s || localDay(s[1]) !== w.workout_date || (at[0] < s[1] + SLACK && at[1] > s[0] - SLACK) }) // a workout that was logged on a later day has no usable time
}
const metric = (v) => (has(v) && Number(v) > 0 ? Number(v) : null)
// One row per day, oldest first: { d, strength, cond, total, items, hrv, sleep, rhr }. loadOf(w) is the app's own workout load.
export function loadDays({ workouts, activities, daily, today, days, loadOf }) {
  const from = shiftDay(today, 1 - days), m = new Map(Array.from({ length: days }, (_, i) => { const d = shiftDay(from, i), r = daily?.[d]; return [d, { d, strength: 0, cond: 0, items: [], hrv: metric(r?.hrv_ms), sleep: metric(r?.sleep_score), rhr: metric(r?.resting_hr) }] }))
  const put = (d, key, load, name) => { const o = m.get(d); if (!o || !(load > 0)) return; o[key] += load; o.items.push({ key, name, load: Math.round(load) }) }
  ;(workouts || []).forEach((w) => { if (w) put(w.workout_date, isGym(w) ? 'strength' : 'cond', Number(loadOf(w)) || 0, w.title || w.session_type || 'Workout') })
  ;(activities || []).forEach((a) => { if (a && m.has(a.activity_date) && !isDuplicate(a, workouts)) put(a.activity_date, kindOfActivity(a.activity_type) === 'strength' ? 'strength' : 'cond', garminLoad(a), a.name || a.activity_type || 'Garmin activity') })
  return [...m.values()].map((o) => ({ ...o, strength: Math.round(o.strength), cond: Math.round(o.cond), total: Math.round(o.strength) + Math.round(o.cond) }))
}
const sumOf = (l, k) => l.reduce((a, x) => a + x[k], 0), avgOf = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
// { week, pct } of the last 7 days against the 7 before. rows: at least 14 days.
export const weekLoad = (rows) => { const a = sumOf(rows.slice(-7), 'total'), b = sumOf(rows.slice(-14, -7), 'total'); return { week: a, pct: b > 0 ? Math.round((a - b) / b * 100) : null } }
export const loadSplit = (rows) => { const s = sumOf(rows, 'strength'), c = sumOf(rows, 'cond'), t = s + c, avg = (k) => { const v = avgOf(rows.map((r) => r[k]).filter((x) => x !== null)); return v === null ? null : Math.round(v) }; return { strength: s, cond: c, total: t, share: t ? Math.round(s / t * 100) : 0, hrv: avg('hrv'), sleep: avg('sleep'), rhr: avg('rhr') } }
// Newest day with a value: { v, d } or null
export const latestOf = (daily, key, today) => Object.entries(daily || {}).filter(([d, r]) => d <= today && metric(r?.[key]) !== null).sort(([a], [b]) => b.localeCompare(a)).map(([d, r]) => ({ d, v: metric(r[key]) }))[0] || null
export const acwrZone = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : v < 0.8 ? { text: 'Low', zone: 'moderate' } : v <= 1.3 ? { text: 'Optimal', zone: 'optimal' } : v <= 1.5 ? { text: 'Caution', zone: 'moderate' } : { text: 'High', zone: 'peak' })
// Neighbouring values joined into lines. Days without a value leave a gap instead of a made-up connection.
export const segments = (values) => { const out = []; let cur = []; (values || []).forEach((v, i) => { if (typeof v === 'number' && Number.isFinite(v)) cur.push([i, v]); else if (cur.length) { out.push(cur); cur = [] } }); if (cur.length) out.push(cur); return out }
