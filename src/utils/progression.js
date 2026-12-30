// Progression and session overrides. Pure and deterministic: no React, no storage, no clock. Inputs are never changed.
import { e1rm, exId } from '../data/exercises.js'
import { parseDecimal } from '../lib/number.js'

const num = (v) => parseDecimal(v)
const r2 = (v) => Math.round(v * 100) / 100
const isWarm = (s) => !!s.warm || s.type === 'W' || s.type === 'warmup'
// Saved sets were ticked when they were saved, so a set without a flag counts as completed
const isDone = (s) => (s.completed ?? s.done ?? true) === true
const isDrop = (s) => !!s.drop || s.type === 'D' || s.type === 'drop'
// Sets that count for targets, stalls and records: no warm-ups, no drop sets, and no weight that is still waiting for a check
export const isWorking = (s) => !!s && !isWarm(s) && !isDrop(s) && !s.unchecked
export const working = (sets) => (sets || []).filter((s) => isWorking(s) && isDone(s))
// Top set with back-off sets: more than 10% between the heaviest and the lightest. Those are judged set by set.
export const isSplit = (weights) => { const l = weights.map(num), top = Math.max(0, ...l); return top > 0 && (top - Math.min(...l)) / top > 0.1 }
export const isSkipped = (w) => !!(w?.skipProgression || w?.overrideMeta?.skipProgression)
export const roundStep = (v, step) => (step > 0 ? r2(Math.round(v / step) * step) : r2(v))

// ---------- Exercise type ----------
const COMPOUND = /press|squat|deadlift|\brow\b|pull[- ]?up|chin[- ]?up|pull[- ]?down|\bdips?\b|lunge|clean|snatch|thruster|hip thrust|step[- ]?up|push[- ]?up|good morning|\brdl\b/i, NOT_COMPOUND = /calf|raise|curl|fly|extension|kickback|pushdown|tate|sissy/i
export const isCompound = (name) => COMPOUND.test(name || '') && !NOT_COMPOUND.test(name || '')

// ---------- Rules per exercise ----------
export const defaultPref = (name) => ({ enabled: true, repRangeMin: 8, repRangeMax: isCompound(name) ? 10 : 12, incrementKg: isCompound(name) ? 2.5 : 1.25, plateauWindow: 4, plateauDismissedAt: null })
// Stored values over the defaults. Anything unusable falls back, so an old or damaged backup cannot break the math.
export const resolvePref = (stored, name) => {
  const d = defaultPref(name), p = stored && typeof stored === 'object' ? stored : {}, min = Math.floor(num(p.repRangeMin)) || d.repRangeMin, max = Math.floor(num(p.repRangeMax)) || Math.max(min, d.repRangeMax), inc = parseDecimal(p.incrementKg, d.incrementKg), win = Math.round(num(p.plateauWindow)) || d.plateauWindow
  return { enabled: p.enabled !== false, repRangeMin: Math.max(1, min), repRangeMax: Math.max(1, min, max), incrementKg: inc >= 0 ? r2(inc) : d.incrementKg, plateauWindow: Math.min(5, Math.max(3, win)), plateauDismissedAt: p.plateauDismissedAt && !Number.isNaN(Date.parse(p.plateauDismissedAt)) ? p.plateauDismissedAt : null } }

// ---------- History that counts: standard sessions with a completed working set, not marked as skipped, newest first ----------
// Each result is the workout plus `match`, the exercise that was asked for
export const getEligibleHistory = (workouts, exerciseId) => (!exerciseId ? [] : (workouts || []).flatMap((w) => {
  if (!w || (w.sessionMode ?? 'standard') !== 'standard' || isSkipped(w)) return []
  const match = (w.exercises || []).find((e) => e && exId(e.name) === exerciseId && !e.skipProgression && working(e.sets).length)
  return match ? [{ ...w, match }] : [] }).sort((a, b) => String(b.workout_date).localeCompare(String(a.workout_date)) || String(b.created_at || '').localeCompare(String(a.created_at || ''))))

// ---------- Double progression ----------
export const computeDoubleProgressionTarget = (eligibleHistory, pref) => {
  if (!pref?.enabled || !eligibleHistory?.length) return null
  const { match } = eligibleHistory[0], mode = match.mode || 'weight'; if (mode !== 'weight' && mode !== 'bodyweight') return null
  const sets = working(match.sets).map((s) => ({ kg: num(s.weight), reps: Math.floor(num(s.reps)) })), loaded = sets.filter((s) => s.kg > 0).length
  if (!sets.length || sets.some((s) => s.reps < 1 || s.kg < 0) || (loaded && loaded < sets.length && mode === 'weight')) return null // incomplete data: no guess
  const max = pref.repRangeMax, inc = pref.incrementKg, top = Math.max(...sets.map((s) => s.kg)), label = (kg, reps) => (kg > 0 ? `NEXT: ${kg} \u00d7 ${reps}` : `NEXT: ${reps} reps`)
  // Body weight lifts may start from no added weight at all
  if (inc > 0 && (loaded === sets.length || pref.loadMode === 'bw_plus') && sets.every((s) => s.reps >= max)) { const kg = r2(top + inc); return { type: 'increase_weight', targetWeight: kg, targetReps: pref.repRangeMin, label: label(kg, pref.repRangeMin) } }
  const open = inc > 0 ? sets.filter((s) => s.reps < max) : sets; if (!open.length) return null
  // The heaviest weight that still has room. That is the top set, until the top set itself is at the end of the range.
  const ref = Math.max(...open.map((s) => s.kg)), least = Math.min(...open.filter((s) => s.kg === ref).map((s) => s.reps)), reps = inc > 0 ? Math.min(max, least + 1) : least + 1
  return { type: 'increase_reps', targetWeight: ref, targetReps: reps, label: sets.every((s) => s.kg === ref) ? '+1 rep' : label(ref, reps) } }

// ---------- Plateau ----------
const localDay = (iso) => { const d = new Date(iso), p = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
const after = (w, iso) => { const day = localDay(iso), d = String(w.workout_date); return d !== day ? d > day : Date.parse(w.created_at || '') > Date.parse(iso) }
const slope = (l) => l.reduce((a, v, i) => a + (i - (l.length - 1) / 2) * v, 0) // above 0 = rising from oldest to newest
export const detectPlateau = (eligibleHistory, pref) => {
  const size = pref?.plateauWindow ?? 4, left = (eligibleHistory || []).filter((w) => !pref?.plateauDismissedAt || after(w, pref.plateauDismissedAt)); if (pref?.enabled === false || left.length < size) return { isStalled: false, exposures: left.length }
  const win = left.slice(0, size).map((w) => ({ date: w.workout_date, sets: working(w.match.sets).map((s) => ({ kg: Math.max(0, num(s.weight)), reps: Math.max(0, num(s.reps)) })).filter((s) => s.reps > 0) }))
  if (win.some((w) => !w.sets.length)) return { isStalled: false, exposures: size } // seconds, distance and jumps are not judged
  const heavy = Math.max(...win.flatMap((w) => w.sets.map((s) => s.kg)))
  const rows = win.map((w) => { const t = w.sets.reduce((a, s) => (s.kg > a.kg || (s.kg === a.kg && s.reps > a.reps) ? s : a)); return { date: w.date, topSetLabel: t.kg > 0 ? `${t.kg} \u00d7 ${t.reps}` : `${t.reps} reps`, e1RM: r2(Math.max(...w.sets.map((s) => e1rm(s.kg, s.reps)))), workingReps: w.sets.reduce((a, s) => a + s.reps, 0), comparable: w.sets.filter((s) => s.kg >= 0.95 * heavy).reduce((a, s) => a + s.reps, 0) } })
  if (pref?.weightMode === 'pin_stack' && win[0].sets.every((s) => s.reps >= pref.repRangeMax)) return { isStalled: false, exposures: size } // the next pin is too heavy, extra reps are the way up
  if (win.some((w) => isSplit(w.sets.map((s) => s.kg))) && win[0].sets.some((s, i) => { const o = win[size - 1].sets[i]; return o && (s.kg > o.kg || (s.kg === o.kg && s.reps > o.reps)) })) return { isStalled: false, exposures: size }
  const now = rows[0], old = rows[size - 1], up = (f) => slope([...rows].reverse().map(f)) > 0.01
  return { isStalled: now.e1RM <= old.e1RM && now.comparable <= old.comparable && !up((r) => r.e1RM) && !up((r) => r.comparable), exposures: size, deltaE1RM: r2(now.e1RM - old.e1RM), bestE1RM: Math.max(...rows.map((r) => r.e1RM)), recentSessions: rows.map(({ comparable, ...r }) => r) } }

// ---------- Session overrides ----------
export const MODES = { standard: 'Standard', low_energy: 'Low Energy', time_crunched: 'Time-Crunched', deload: 'Deload' }
export const MODE_TAGS = { low_energy: 'LOW ENERGY', time_crunched: '35M', deload: 'DELOAD' }
export const modeOf = (o) => (MODES[o?.sessionMode] ? o.sessionMode : 'standard')
export const deloadKg = (v) => { const kg = num(v); return kg > 0 ? String(roundStep(kg * 0.85, 2.5) || kg) : v }
// Keeps the first `keep` working sets. Warm-ups stay. What was taken out is remembered in `ov`, so the mode can be changed back.
const trim = (e, keep) => { let k = 0; const removed = [], sets = e.sets.filter((s, i) => { if (isWarm(s) || k++ < keep) return true; removed.push([i, s]); return false }); return removed.length ? [{ ...e, sets, ov: { ...(e.ov || {}), removed } }, removed.length] : [e, 0] }
const count = (e) => (e.sets || []).filter((s) => !isWarm(s)).length
export const applySessionOverride = (templateExercises, mode) => {
  const list = (templateExercises || []).map((e) => ({ ...e, sets: (e.sets || []).map((s) => ({ ...s })) })), meta = { changedSetsCount: 0, optionalExerciseIds: [], suggestedRestCapSec: null }
  if (!MODES[mode] || mode === 'standard') return { exercises: list, overrideMeta: meta }
  const cut = (e, keep) => { const [x, c] = trim(e, keep); meta.changedSetsCount += c; return x }
  const exercises = list.map((e, i) => { const c = count(e), less = c >= 3 ? c - 1 : c // 3 or more sets: one less, never under 2
    if (mode === 'low_energy') return { ...cut(e, less), hint: 'Target ~2 RIR' }
    if (mode === 'deload') { const x = cut(e, less), kg = {}
      const sets = x.sets.map((s) => { if (isWarm(s) || !(num(s.weight) > 0)) return s; const v = deloadKg(s.weight); if (num(v) === num(s.weight)) return s; kg[s.id] = [s.weight, v]; meta.changedSetsCount++; return { ...s, weight: v, kg: v } })
      return Object.keys(kg).length ? { ...x, sets, ov: { ...(x.ov || {}), kg } } : x }
    const primary = i < 2 || isCompound(e.name); let x = cut(e, primary ? 3 : 2)
    if (!primary) { meta.suggestedRestCapSec = 90; if (num(x.restSeconds) > 90) x = { ...x, restSeconds: 90, ov: { ...(x.ov || {}), rest: x.restSeconds } } }
    if (i >= 4) { x = { ...x, optional: true }; meta.optionalExerciseIds.push(e.id) }
    return x })
  return { exercises, overrideMeta: meta } }
// Undoes an override but keeps what was edited since: typed weights, notes, added sets and exercises
export const revertSessionOverride = (exercises) => (exercises || []).map(({ ov, optional, hint, ...e }) => { if (!ov) return e
  const sets = e.sets.map((s) => { const k = ov.kg?.[s.id]; return k && num(s.weight) === num(k[1]) ? { ...s, weight: k[0], kg: k[0] } : s }); (ov.removed || []).forEach(([i, s]) => sets.splice(Math.min(i, sets.length), 0, s))
  return { ...e, sets, ...(ov.rest !== undefined && num(e.restSeconds) === 90 ? { restSeconds: ov.rest } : {}) } })
