// Live targets, readiness check, estimated 1RM and record detection. Pure: no React, no storage, no clock, no network.
// Garmin data only comes in as plain values that the app has already loaded. Nothing here writes anything.
import { exId } from '../data/exercises.js'
import { parseDecimal } from './number.js'
import { computeDoubleProgressionTarget, getEligibleHistory, resolvePref } from '../utils/progression.js'

const n = (v) => parseDecimal(v), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100
const blank = (v) => v === undefined || v === null || String(v).trim() === ''
const working = (sets) => (sets || []).filter((s) => s && !s.warm && s.type !== 'warmup' && (s.completed ?? s.done ?? true) === true)
const isLift = (mode) => !mode || mode === 'weight' || mode === 'bodyweight'

// ---------- Settings: template exercise first, then the exercise's own rule, then defaults ----------
export const RULE_FIELDS = ['repMin', 'repMax', 'incrementKg', 'loadMode']
const LOADS = ['external', 'bw_plus']
export const rangeFromText = (v) => { const m = /^\s*(\d{1,3})\s*(?:-|\u2013|\u2014|to)\s*(\d{1,3})\s*$/i.exec(String(v ?? '')); return m && +m[1] > 0 && +m[2] >= +m[1] ? { repMin: +m[1], repMax: +m[2] } : null }
// A template may hold its range as text ("6-8") on the exercise or on a set
export const rangeOf = (ex) => { if (!ex) return {}
  if (n(ex.repMin) > 0 || n(ex.repMax) > 0) return { ...(n(ex.repMin) > 0 ? { repMin: Math.floor(n(ex.repMin)) } : {}), ...(n(ex.repMax) > 0 ? { repMax: Math.floor(n(ex.repMax)) } : {}) }
  return rangeFromText(ex.repRange) || rangeFromText(ex.reps) || (Array.isArray(ex.sets) ? ex.sets : []).filter((s) => s && !s.warm && s.type !== 'warmup').map((s) => rangeFromText(s.reps)).find(Boolean) || {} }
export const hasOwnRule = (ex) => !!ex && RULE_FIELDS.some((f) => !blank(ex[f]))
export const ruleOf = (stored, name, ex) => { const r = rangeOf(ex)
  return { ...resolvePref({ ...(stored || {}), ...(r.repMin ? { repRangeMin: r.repMin } : {}), ...(r.repMax ? { repRangeMax: r.repMax } : {}), ...(!blank(ex?.incrementKg) ? { incrementKg: ex.incrementKg } : {}) }, name), loadMode: loadModeOf(ex, stored, name) } }

// ---------- Load ----------
// Lifts that move the whole body. Machines, bench dips and hangs are left out.
export const isBodyLift = (name) => /pull[- ]?ups?\b|chin[- ]?ups?\b|\bdips?\b/i.test(name || '') && !/assist|machine|bench|hang/i.test(name || '')
export const loadModeOf = (ex, stored, name) => (LOADS.includes(ex?.loadMode) ? ex.loadMode : LOADS.includes(stored?.loadMode) ? stored.loadMode : ex?.mode === 'bodyweight' && isBodyLift(name ?? ex?.name) ? 'bw_plus' : 'external')
export const totalLoad = (weight, loadMode, bodyweightKg) => n(weight) + (loadMode === 'bw_plus' ? Math.max(0, n(bodyweightKg)) : 0)
// Epley, for 1 to 15 reps. 0 means: no estimate.
export const epley = (load, reps) => { const r = Math.floor(n(reps)); return !(load > 0) || r < 1 || r > 15 ? 0 : r === 1 ? load : Math.round(load * (1 + r / 30) * 10) / 10 }

// ---------- Readiness: read-only, every value may be missing ----------
export const readinessOf = (daily, today) => { const d = daily?.[today], out = []; if (!d) return { low: false, reasons: out }
  if (['LOW', 'POOR'].includes(String(d.hrv_status || '').toUpperCase())) out.push('HRV ' + String(d.hrv_status).toLowerCase())
  if (n(d.sleep_score) > 0 && n(d.sleep_score) < 65) out.push('Sleep score ' + n(d.sleep_score))
  const ms = n(d.hrv_ms); if (ms > 0) { const end = Date.parse(today + 'T00:00:00Z'), past = Object.entries(daily).filter(([k, r]) => { const gap = (end - Date.parse(k + 'T00:00:00Z')) / 864e5; return gap >= 1 && gap <= 14 && n(r?.hrv_ms) > 0 }).map(([, r]) => n(r.hrv_ms)) // the 14 days before today
    const avg = past.reduce((a, b) => a + b, 0) / (past.length || 1); if (past.length >= 5 && ms < avg * 0.88) out.push(`HRV ${Math.round((1 - ms / avg) * 100)}% below your average`) } // fewer than 5 nights is not an average
  return { low: out.length > 0, reasons: out } }

// ---------- Two sessions in a row without progress ----------
const shape = (w) => { const l = working(w.match.sets).map((s) => [n(s.weight), Math.floor(n(s.reps))]).filter(([, r]) => r > 0), top = Math.max(0, ...l.map(([k]) => k)), at = l.filter(([k]) => k === top)
  return { top, best: Math.max(0, ...at.map(([, r]) => r)), sum: at.reduce((a, [, r]) => a + r, 0), sets: at.length, any: l.length > 0 } }
const better = (a, b) => a.top > b.top || (a.top === b.top && (a.best > b.best || (a.sum > b.sum && a.sum / a.sets >= b.sum / b.sets)))
const since = (history, iso) => { const t = Date.parse(iso || ''); return Number.isNaN(t) ? history : history.filter((w) => (Date.parse(w.created_at || '') || Date.parse(w.workout_date + 'T12:00')) > t) }
export const stalledTwice = (history, pref) => { const l = since(history || [], pref?.plateauDismissedAt).slice(0, 3).map(shape); return l.length === 3 && l.every((x) => x.any) && !better(l[0], l[1]) && !better(l[1], l[2]) }

// ---------- Target ----------
export const setText = (weight, reps, plus) => (n(weight) > 0 ? `${plus ? '+' : ''}${n(weight)} \u00d7 ${reps}` : `${reps} reps`)
// type: level_up (more weight), add_reps (one more rep) or hold (advice: no extra weight today). `sets` has one entry per working set of last time.
export const getTarget = ({ history, rule, readiness }) => {
  const base = computeDoubleProgressionTarget(history, rule); if (!base) return null
  const { match } = history[0], plus = match.mode === 'bodyweight' || rule.loadMode === 'bw_plus', inc = rule.incrementKg, up = base.type === 'increase_weight', tired = !!readiness?.low, stuck = !tired && stalledTwice(history, rule), hold = tired || stuck
  const last = working(match.sets).map((s) => ({ weight: n(s.weight), reps: Math.floor(n(s.reps)), drop: !!s.drop }))
  const more = (s) => (inc > 0 && s.reps >= rule.repRangeMax ? s.reps : s.reps + 1)
  const sets = last.map((s) => (tired || (hold && up) ? { weight: s.weight, reps: s.reps } : up ? { weight: r2(s.weight + inc), reps: rule.repRangeMin } : { weight: s.weight, reps: more(s) })), top = Math.max(...last.map((s) => s.weight))
  const head = hold && (tired || up) ? { weight: top, reps: Math.min(...last.filter((s) => s.weight === top).map((s) => s.reps)) } : { weight: base.targetWeight, reps: base.targetReps }
  const lastFull = last.map((s) => s.drop).lastIndexOf(false)
  return { type: hold ? 'hold' : up ? 'level_up' : 'add_reps', ...head, plus, sets, extra: sets[lastFull < 0 ? sets.length - 1 : lastFull], label: 'Target: ' + setText(head.weight, head.reps, plus),
    badge: tired ? 'Low readiness \u00b7 -1 set optional' : stuck ? 'Hold' : '', reasons: tired ? readiness.reasons : stuck ? ['No progress in your last 2 sessions'] : [] } }
// Target of the k-th working set. Sets added since last time follow the last full set.
export const targetForSet = (target, k) => (target ? target.sets[k] || target.extra : null)

// ---------- Records ----------
// Everything done before with this exercise. Older workouts use the body weight that was saved with them.
export const recordBase = (workouts, name, loadMode, bodyweightKg) => { const id = exId(name), h = { any: false, kg: 0, rm: 0, sets: [] }
  ;(workouts || []).forEach((w) => (w?.exercises || []).forEach((e) => { if (!e || exId(e.name) !== id || !isLift(e.mode)) return
    working(e.sets).forEach((s) => add(h, n(s.weight), Math.floor(n(s.reps)), epley(totalLoad(s.weight, loadMode, n(w.bw_kg) || bodyweightKg), s.reps))) }))
  h.any = h.sets.length > 0; return h }
const add = (h, kg, reps, rm) => { if (reps < 1) return; h.kg = Math.max(h.kg, kg); h.rm = Math.max(h.rm, rm); h.sets.push([kg, reps]) }
// One entry per set: null, or { kinds, tag, e1rm, weight, reps }. Earlier sets of the same workout count, so the same set twice is one record.
export const recordHits = (base, ex, loadMode, bodyweightKg) => { const h = { ...base, sets: [...base.sets] }
  return (ex.sets || []).map((s) => { if (!s.done || s.warm || !isLift(ex.mode)) return null
    const kg = n(s.weight), reps = Math.floor(n(s.reps)), rm = epley(totalLoad(kg, loadMode, bodyweightKg), reps); if (reps < 1 || (!(kg > 0) && (ex.mode || 'weight') === 'weight' && loadMode !== 'bw_plus')) return null
    const past = h.sets.filter(([k]) => k >= kg), kinds = !base.any ? [] : [rm > 0 && h.rm > 0 && rm > h.rm && 'e1rm', kg > h.kg && 'weight', past.length > 0 && reps > Math.max(...past.map(([, r]) => r)) && 'reps'].filter(Boolean)
    add(h, kg, reps, rm)
    return kinds.length ? { kinds, e1rm: rm, weight: kg, reps, tag: kinds[0] === 'e1rm' ? `e1RM ${r1(rm)} kg` : kinds[0] === 'weight' ? 'Weight PR' : 'Reps PR' } : null }) }
export const hitText = (h) => h.kinds.map((k) => ({ e1rm: `best e1RM, ${r1(h.e1rm)} kg`, weight: 'heaviest weight', reps: 'most reps at this weight or more' }[k])).join(' \u00b7 ')

export { getEligibleHistory }
