// Live targets, readiness check, estimated 1RM and record detection. Pure: no React, no storage, no clock, no network.
// Garmin data only comes in as plain values that the app has already loaded. Nothing here writes anything.
import { exId } from '../data/exercises.js'
import { parseDecimal } from './number.js'
import { computeDoubleProgressionTarget, getEligibleHistory, isSplit, isWorking, resolvePref, working } from '../utils/progression.js'

const n = (v) => parseDecimal(v), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100
const blank = (v) => v === undefined || v === null || String(v).trim() === ''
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
  return { ...resolvePref({ ...(stored || {}), ...(r.repMin ? { repRangeMin: r.repMin } : {}), ...(r.repMax ? { repRangeMax: r.repMax } : {}), ...(!blank(ex?.incrementKg) ? { incrementKg: ex.incrementKg } : {}) }, name), loadMode: loadModeOf(ex, stored, name), weightMode: resolveWeightMode({ ...ex, name }, stored) } }

// ---------- How the weight goes up ----------
// numeric: free weights and plate-loaded machines. pin_stack: built-in stacks and cables. reps_or_time: the weight never goes up.
export const WEIGHT_MODES = { numeric: 'Numeric', pin_stack: 'Pin Stack', reps_or_time: 'Reps / Time' }
// The name decides, never the equipment label: "Machine / Iso-Lateral" is used for plate-loaded machines and for weight stacks.
const plain = (v) => ' ' + String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '
const FREE = /plate ?loaded|barbell|dumbbell|smith|hammer|ez bar|kettlebell|weighted|free weight/
const STACK = / (pull ?down|lat pull|cable|pec deck|pecdec|pec fly|chest fly machine|push ?down|tricep pressdown|face pull|cross ?over|seated row|leg extension|leg curl|hamstring curl|abductor|adductor|hip abduction machine|hip adduction machine|rope )/
const NO_STACK = / (nordic|jump rope|battle rope|rope climb|band) / // these match a word above but have no weight stack
export const isPinStack = (name) => { const t = plain(name); return !FREE.test(t) && STACK.test(t) && !NO_STACK.test(t) }
// The one place that decides. The user's choice wins (exercise first, then the exercise's general rule).
// An old saved "numeric" is ignored: it may be a default from before pin stacks. An old "pin_stack" or "reps_or_time" can only be a choice.
export const resolveWeightMode = (ex, stored) => { const { name, mode } = ex || {}, picked = [ex?.weightModeOverride, stored?.weightModeOverride].find((m) => WEIGHT_MODES[m])
  if (mode && !isLift(mode)) return 'reps_or_time' // time, jumps
  if (picked) return picked
  const old = [ex?.weightMode, stored?.weightMode].find((m) => WEIGHT_MODES[m] && m !== 'numeric'); if (old) return old
  if (mode === 'bodyweight') return isBodyLift(name) || /weighted/i.test(name || '') ? 'numeric' : 'reps_or_time'
  return isPinStack(name) ? 'pin_stack' : 'numeric' }

// ---------- Load ----------
// Lifts that move the whole body. Machines, bench dips and hangs are left out.
export const isBodyLift = (name) => /pull[- ]?ups?\b|chin[- ]?ups?\b|\bdips?\b/i.test(name || '') && !/assist|machine|bench|hang/i.test(name || '')
export const loadModeOf = (ex, stored, name) => (LOADS.includes(ex?.loadMode) ? ex.loadMode : LOADS.includes(stored?.loadMode) ? stored.loadMode : ex?.mode === 'bodyweight' && isBodyLift(name ?? ex?.name) ? 'bw_plus' : 'external')
export const totalLoad = (weight, loadMode, bodyweightKg) => n(weight) + (loadMode === 'bw_plus' ? Math.max(0, n(bodyweightKg)) : 0)
// Epley, for 1 to 12 reps. 0 means: no estimate.
export const epley = (load, reps) => { const r = Math.floor(n(reps)); return !(load > 0) || r < 1 || r > 12 ? 0 : r === 1 ? load : Math.round(load * (1 + r / 30) * 10) / 10 }

// ---------- Readiness: read-only, every value may be missing ----------
export const readinessOf = (daily, today) => { const d = daily?.[today], out = []; if (!d) return { low: false, reasons: out }
  if (['LOW', 'POOR'].includes(String(d.hrv_status || '').toUpperCase())) out.push('HRV ' + String(d.hrv_status).toLowerCase())
  if (n(d.sleep_score) > 0 && n(d.sleep_score) < 65) out.push('Sleep score ' + n(d.sleep_score))
  const ms = n(d.hrv_ms); if (ms > 0) { const end = Date.parse(today + 'T00:00:00Z'), past = Object.entries(daily).filter(([k, r]) => { const gap = (end - Date.parse(k + 'T00:00:00Z')) / 864e5; return gap >= 1 && gap <= 14 && n(r?.hrv_ms) > 0 }).map(([, r]) => n(r.hrv_ms)) // the 14 days before today
    const avg = past.reduce((a, b) => a + b, 0) / (past.length || 1); if (past.length >= 5 && ms < avg * 0.88) out.push(`HRV ${Math.round((1 - ms / avg) * 100)}% below your average`) } // fewer than 5 nights is not an average
  return { low: out.length > 0, reasons: out } }

// ---------- Two sessions in a row without progress ----------
const shape = (w) => { const l = working(w.match.sets).map((s) => [n(s.weight), Math.floor(n(s.reps))]).filter(([, r]) => r > 0), top = Math.max(0, ...l.map(([k]) => k)), at = l.filter(([k]) => k === top)
  return { l, split: isSplit(l.map(([k]) => k)), top, best: Math.max(0, ...at.map(([, r]) => r)), sum: at.reduce((a, [, r]) => a + r, 0), sets: at.length, any: l.length > 0 } }
// Top set with back-offs: progress on any set against the same set last time counts. Otherwise the heaviest weight decides.
const better = (a, b) => (a.split || b.split ? a.l.some(([k, r], i) => b.l[i] && (k > b.l[i][0] || (k === b.l[i][0] && r > b.l[i][1])))
  : a.top > b.top || (a.top === b.top && (a.best > b.best || (a.sum > b.sum && a.sum / a.sets >= b.sum / b.sets))))
const since = (history, iso) => { const t = Date.parse(iso || ''); return Number.isNaN(t) ? history : history.filter((w) => (Date.parse(w.created_at || '') || Date.parse(w.workout_date + 'T12:00')) > t) }
export const stalledTwice = (history, pref) => { const l = since(history || [], pref?.plateauDismissedAt).slice(0, 3).map(shape); return l.length === 3 && l.every((x) => x.any) && !better(l[0], l[1]) && !better(l[1], l[2]) }

// ---------- Target ----------
export const setText = (weight, reps, plus) => (n(weight) > 0 ? `${plus ? '+' : ''}${n(weight)} \u00d7 ${reps}` : `${reps} reps`)
// Text of one target set: "82.5 \u00d7 6", "Next Pin \u00d7 8", "45s", "50 cm \u00d7 6"
export const targetText = (t, plus) => (t.pin ? `Next Pin \u00d7 ${t.reps}` : t.sec ? `${n(t.weight) > 0 ? `+${n(t.weight)} \u00b7 ` : ''}${t.sec}s` : t.height ? `${t.height} cm \u00d7 ${t.reps}` : t.dist ? `${t.dist} m \u00d7 ${t.reps}` : setText(t.weight, t.reps, plus))
const LOW = 'Low readiness \u00b7 -1 set optional'
// Timed holds go up by 5 seconds, jumps by one rep. `reps` is null for time, and is never read there.
const fixedTarget = (sets, mode, tired, readiness) => {
  const f = { height: 'height', broad: 'dist' }[mode]; if (mode !== 'timed' && !f) return null
  const last = working(sets).map((s) => (f ? { [f]: n(s[f]), reps: Math.floor(n(s.reps)) } : { weight: n(s.weight), sec: Math.round(n(s.sec)) })); if (!last.length || last.some((s) => (f ? s[f] <= 0 || s.reps < 1 : s.sec < 1))) return null
  const type = tired ? 'hold' : 'add_reps', out = last.map((s) => ({ type, ...s, ...(tired ? {} : f ? { reps: s.reps + 1 } : { sec: s.sec + 5 }) })), k = f || 'weight', top = Math.max(...out.map((s) => s[k])), goal = f ? 'reps' : 'sec'
  const head = out.filter((s) => s[k] === top).reduce((a, b) => (b[goal] < a[goal] ? b : a))
  return { ...head, plus: false, sets: out, extra: out[out.length - 1], weightMode: 'reps_or_time', label: 'Target: ' + targetText(head), badge: tired ? LOW : '', reasons: tired ? readiness.reasons : [] } }
// Level up for kg steps: at least 1% more estimated strength than last time, so more weight is never an easier set.
// If one step would need more reps than the range holds, the weight goes up two steps. Never more than two.
const e1 = (load, reps) => (reps === 1 ? load : load * (1 + reps / 30)) // not capped or rounded, unlike the record estimate
export const hybridReps = (last, weight, repMin, body = 0) => { const load = body + weight, goal = e1(body + last.weight, last.reps) * 1.01; if (!(load > 0)) return repMin
  const reps = Math.max(repMin, Math.ceil(30 * (goal / load - 1) - 1e-9)); return reps === 1 && load < goal ? 2 : reps } // a single is worth its own weight only
export const hybridSteps = (last, inc, { repRangeMin: min, repRangeMax: max }, body = 0) => (hybridReps(last, last.weight + inc, min, body) > max ? 2 : 1)
// type: level_up (more weight), add_reps (one more rep) or hold (advice: no extra weight today). `sets` has one entry per working set of last time.
// On a pin stack the next weight is unknown, so a level up says "Next Pin" (pin: true) and `alt` holds the other way up: one more rep.
export const getTarget = ({ history, rule, readiness, mode, bodyweightKg }) => {
  const match = history?.[0]?.match, tired = !!readiness?.low; if (!match || !rule?.enabled || (mode && mode !== (match.mode || 'weight'))) return null
  if (!isLift(match.mode)) return fixedTarget(match.sets, match.mode, tired, readiness)
  const wm = rule.weightMode || 'numeric', pin = wm === 'pin_stack', inc = wm === 'reps_or_time' ? 0 : pin ? rule.incrementKg || 1 : rule.incrementKg, { repRangeMin: min, repRangeMax: max } = rule
  const base = computeDoubleProgressionTarget(history, { ...rule, incrementKg: inc }), last = working(match.sets).map((s) => ({ weight: n(s.weight), reps: Math.floor(n(s.reps)) })), split = isSplit(last.map((s) => s.weight)) && last.every((s) => s.weight > 0 && s.reps > 0)
  if (!base && !split) return null
  const plus = match.mode === 'bodyweight' || rule.loadMode === 'bw_plus', full = (s) => inc > 0 && s.reps >= max, allUp = base?.type === 'increase_weight', pushed = pin && last.every(full)
  const stuck = !tired && !pushed && stalledTwice(history, rule), hold = tired || stuck, top = Math.max(...last.map((s) => s.weight))
  const body = rule.loadMode === 'bw_plus' ? Math.max(0, n(bodyweightKg)) : 0, one = last.length ? hybridSteps(last[0], inc, rule, body) : 1 // straight sets share one weight, chosen by set 1
  const sets = last.map((s) => { const up = split ? full(s) : allUp
    return tired || (stuck && up) ? { type: 'hold', ...s } : up && pin ? { type: 'level_up', pin: true, weight: s.weight, reps: min, alt: s.reps + 1 } : up ? ((kg) => ({ type: 'level_up', weight: kg, reps: hybridReps(s, kg, min, body) }))(r2(s.weight + inc * (split ? hybridSteps(s, inc, rule, body) : one))) : { type: stuck ? 'hold' : 'add_reps', weight: s.weight, reps: full(s) ? s.reps : s.reps + 1 } })
  const head = split ? sets[last.findIndex((s) => s.weight === top)] : hold && (tired || allUp) ? { type: 'hold', weight: top, reps: Math.min(...last.filter((s) => s.weight === top).map((s) => s.reps)) } : allUp ? sets[0] : { type: hold ? 'hold' : 'add_reps', weight: base.targetWeight, reps: base.targetReps }
  return { ...head, plus, sets, extra: sets[sets.length - 1], split, last: last.map((s) => s.weight), top, repMin: min, weightMode: wm, label: head.pin ? targetText(head) : 'Target: ' + targetText(head, plus),
    badge: tired ? LOW : stuck ? 'Hold' : '', reasons: tired ? readiness.reasons : stuck ? ['No progress in your last 2 sessions'] : [] } }
// Target of the k-th working set. Sets added since last time follow the last one.
// typed: pin stacks only, the weight entered in set 1 (with back-off sets: in the set itself). A higher pin starts again at the bottom of the range, the same pin asks for one more rep.
export const targetForSet = (target, k, typed) => { if (!target) return null
  const s = target.sets[k] || target.extra, kg = n(typed); if (target.weightMode !== 'pin_stack' || !(kg > 0)) return s
  const was = target.split ? target.last[k] ?? target.last[target.last.length - 1] : target.top
  return kg > was ? { type: 'level_up', weight: kg, reps: target.repMin } : s.pin ? { type: 'add_reps', weight: kg, reps: s.alt } : kg === was ? s : { ...s, weight: kg } }

// ---------- Records ----------
// Everything done before with this exercise. Older workouts use the body weight that was saved with them.
export const recordBase = (workouts, name, loadMode, bodyweightKg) => { const id = exId(name), h = { any: false, sessions: 0, kg: 0, load: 0, rm: 0, sets: [] }
  ;(workouts || []).forEach((w) => { const c = h.sets.length; (w?.exercises || []).forEach((e) => { if (!e || exId(e.name) !== id || !isLift(e.mode)) return
    working(e.sets).forEach((s) => { const load = totalLoad(s.weight, loadMode, n(w.bw_kg) || bodyweightKg); add(h, n(s.weight), Math.floor(n(s.reps)), epley(load, s.reps), load) }) }); if (h.sets.length > c) h.sessions++ })
  h.any = h.sets.length > 0; return h }
const add = (h, kg, reps, rm, load) => { if (reps < 1) return; h.kg = Math.max(h.kg, kg); h.load = Math.max(h.load, load); h.rm = Math.max(h.rm, rm); h.sets.push([kg, reps]) }
// One entry per set: null, a record { kinds, tag, e1rm, weight, reps }, or { check: true, weight } for a weight that looks like a typing mistake.
// Earlier sets of the same workout count, so the same set twice is one record. Over 12 reps only a rep record is possible.
export const recordHits = (base, ex, loadMode, bodyweightKg) => { const h = { ...base, sets: [...base.sets] }
  return (ex.sets || []).map((s) => { if (!s || !s.done || !isWorking({ ...s, unchecked: false }) || !isLift(ex.mode)) return null
    const kg = n(s.weight), reps = Math.floor(n(s.reps)), load = totalLoad(kg, loadMode, bodyweightKg), rm = epley(load, reps); if (reps < 1 || (!(kg > 0) && (ex.mode || 'weight') === 'weight' && loadMode !== 'bw_plus')) return null
    if (h.sessions >= 2 && h.load > 0 && kg > 0 && load > 2.2 * h.load && n(s.weightOk) !== kg) return { check: true, weight: kg } // no record, and not compared with, until confirmed
    const past = h.sets.filter(([k]) => k >= kg), most = Math.max(0, ...past.map(([, r]) => r)), high = reps > 12, kinds = !base.any ? [] : [rm > 0 && h.rm > 0 && rm > h.rm && 'e1rm', !high && kg > h.kg && 'weight', (high || past.length > 0) && reps > most && 'reps'].filter(Boolean)
    add(h, kg, reps, rm, load)
    return kinds.length ? { kinds, e1rm: rm, weight: kg, reps, tag: kinds[0] === 'e1rm' ? `e1RM ${r1(rm)} kg` : kinds[0] === 'weight' ? 'Weight PR' : 'Rep PR' } : null }) }
export const hitText = (h) => h.kinds.map((k) => ({ e1rm: `best e1RM, ${r1(h.e1rm)} kg`, weight: 'heaviest weight', reps: 'most reps at this weight or more' }[k])).join(' \u00b7 ')

export { getEligibleHistory, isWorking }
