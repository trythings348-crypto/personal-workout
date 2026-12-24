// Pure training helpers: warm-ups, plates, supersets, set badges, template comparison, recovery schedule. No storage, no UI.
import { EX_BY_ID, exId, e1rm } from '../data/exercises.js'
import { parseDecimal } from './number.js'

const n = (v) => parseDecimal(v)
const blank = (v) => v === undefined || v === null || String(v).trim() === ''
const r2 = (v) => Math.round(v * 100) / 100
export const equipmentOf = (name, custom = []) => { const id = exId(name); return EX_BY_ID[id]?.equipment || custom.find((x) => x.id === id)?.equipment || (/\((Barbell|Smith Machine)\)/i.exec(name || '')?.[1] ?? '') }
export const groupOf = (name, custom = []) => { const id = exId(name); return EX_BY_ID[id]?.muscleGroup || custom.find((x) => x.id === id)?.muscleGroup || '' }

// ---------- Warm-ups: 50% x 6, 70% x 4, 85% x 2, to the nearest 2.5 kg. Steps that repeat or reach the working weight are dropped. ----------
export const warmupsFor = (kg) => [[0.5, 6], [0.7, 4], [0.85, 2]].map(([p, reps]) => ({ weight: Math.round(kg * p / 2.5) * 2.5, reps })).filter((x, i, l) => x.weight > 0 && x.weight < kg && x.weight !== l[i - 1]?.weight)

// ---------- Plates for one side of the bar. Works in grams, so 1.25 kg plates never cause rounding errors. ----------
export const platesFor = (target, bar, smallest) => {
  let left = Math.round((target - bar) * 500); if (left < 0) return { under: true, plates: [], loaded: bar, rest: 0 }
  const plates = []; [25, 20, 15, 10, 5, 2.5, 1.25].filter((p) => p >= smallest).forEach((p) => { while (left >= p * 1000) { plates.push(p); left -= p * 1000 } })
  return { under: false, plates, loaded: r2(bar + 2 * plates.reduce((a, b) => a + b, 0)), rest: r2(left / 500) } }

// ---------- Supersets: neighbours that share a label ----------
export const tidySupersets = (l) => l.map((e) => (e.superset && l.filter((x) => x.superset === e.superset).length < 2 ? { ...e, superset: '' } : e))
export const linkNext = (l, i) => { const used = new Set(l.map((e) => e.superset)), label = l[i].superset || l[i + 1].superset || [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((c) => !used.has(c)) || 'Z'
  return tidySupersets(l.map((e, j) => (j === i || j === i + 1 ? { ...e, superset: label } : e))) }
export const unlink = (l, i) => tidySupersets(l.map((e, j) => (j === i ? { ...e, superset: '' } : e)))

// ---------- Badges for ticked working sets: PR against all history, otherwise the gain over the matching set last time ----------
export const setHistory = (workouts, name) => { const id = exId(name), h = { any: false, kg: 0, rm: 0, vol: 0, reps: {} }
  workouts.forEach((w) => (w.exercises || []).forEach((e) => { if (exId(e.name) !== id) return
    e.sets.forEach((s) => { if (s.warm) return; h.any = true; const kg = n(s.weight), r = n(s.reps); h.kg = Math.max(h.kg, kg); h.rm = Math.max(h.rm, e1rm(kg, r)); h.vol = Math.max(h.vol, n(s.volume)); h.reps[kg] = Math.max(h.reps[kg] || 0, r) }) }))
  return h }
export const setBadges = (h0, ex, prevSet, volOf) => { const h = { ...h0, reps: { ...h0.reps } }, body = ex.mode === 'bodyweight'
  return ex.sets.map((s, i) => { if (!s.done || s.warm || (ex.mode && ex.mode !== 'weight' && !body)) return ''
    const kg = n(s.weight), r = n(s.reps), rm = e1rm(kg, r), vol = volOf(s); if (!r) return ''
    const pr = h.any && (body ? (kg > 0 && kg > h.kg) || (h.reps[kg] > 0 && r > h.reps[kg]) : kg > h.kg || rm > h.rm + 0.01 || vol > h.vol + 0.01)
    h.kg = Math.max(h.kg, kg); h.rm = Math.max(h.rm, rm); h.vol = Math.max(h.vol, vol); h.reps[kg] = Math.max(h.reps[kg] || 0, r)
    if (pr) return 'PR'
    const p = prevSet(i); if (!p) return ''
    const dk = r2(kg - n(p.weight)), dr = r - n(p.reps); return dk > 0 ? '+' + dk : dk === 0 && dr > 0 ? `+${dr}r` : '' }) }

// ---------- Template vs. what was logged ----------
const FIELDS = ['weight', 'reps', 'sec', 'dist', 'height']
const pairs = (te, le) => te.sets.map((s, i) => { const k = te.sets.slice(0, i).filter((x) => !!x.warm === !!s.warm).length; return [s, le.sets.filter((x) => !!x.warm === !!s.warm)[k]] })
const same = (te, le) => exId(te.name) === exId(le.name)
export const diffTemplate = (t, logged) => {
  const lines = [], byTx = new Map(logged.filter((e) => e.tx).map((e) => [e.tx, e])), tids = new Set(t.exercises.map((e) => e.id)); let numbers = false
  t.exercises.forEach((te) => { const le = byTx.get(te.id)
    if (!le) return lines.push('Not done: ' + te.name)
    if (!same(te, le)) return lines.push(`${te.name} swapped for ${le.name}`)
    if (te.sets.length !== le.sets.length) lines.push(`${te.name}: ${te.sets.length} to ${le.sets.length} sets`)
    const ch = pairs(te, le).filter(([a, b]) => b && FIELDS.some((f) => !blank(a[f]) && !blank(b[f]) && n(a[f]) !== n(b[f])))
    if (ch.length) { numbers = true; const [a, b] = ch.find(([x]) => !x.warm) || ch[0], txt = (s) => ((te.mode || 'weight') === 'weight' ? `${n(s.weight)} x ${n(s.reps)}` : FIELDS.filter((f) => !blank(s[f])).map((f) => n(s[f])).join(' x ')); lines.push(`${te.name}: ${txt(a)} to ${txt(b)}`) } })
  logged.filter((e) => !tids.has(e.tx)).forEach((e) => lines.push('Added: ' + e.name))
  return lines.length ? { lines, numbers } : null }
const take = (s, from) => { const o = { ...s }; FIELDS.forEach((f) => { if (!blank(from[f])) o[f] = from[f] }); return { ...o, kg: o.weight } }
export const applyNumbers = (t, logged) => ({ ...t, exercises: t.exercises.map((te) => { const le = logged.find((e) => e.tx === te.id); return le && same(te, le) ? { ...te, sets: pairs(te, le).map(([a, b]) => (b ? take(a, b) : a)) } : te }) })
export const applyAll = (t, logged, uid) => ({ ...t, exercises: tidySupersets(logged.map((e) => { const te = t.exercises.find((x) => x.id === e.tx)
  return { id: te ? te.id : uid(), name: e.name, exerciseId: exId(e.name), muscle: e.muscle, secondary: e.secondary || [], mode: e.mode, superset: e.superset || '', restSeconds: e.restSeconds ?? 0, note: te && same(te, e) ? te.note || '' : '',
    sets: e.sets.map((s) => ({ id: uid(), type: s.type || 'normal', warm: !!s.warm, drop: !!s.drop, weight: s.weight ?? '', kg: s.weight ?? '', reps: s.reps ?? '', sec: s.sec ?? '', dist: s.dist ?? '', height: s.height ?? '' })) } })) })

// ---------- Recovery on a date ----------
// Stored in daily_goals[date].items: plain steps, one-off entries (kind 'rec') and protocols (kind 'proto', pid = protocol id).
// A scheduled protocol is computed for its weekdays and only gets a stored item once it is ticked, edited or removed (skipped) on that date.
export const SLOTS = ['Morning', 'Afternoon', 'Evening']
const slotOf = (x) => x.timeSlot || (x.scheduledTime ? (x.scheduledTime < '12:00' ? 'Morning' : x.scheduledTime < '17:00' ? 'Afternoon' : 'Evening') : '')
export const detailText = (d = {}) => [d.min && `${d.min} min`, d.rounds && `${d.rounds} round${n(d.rounds) === 1 ? '' : 's'}`, d.temp && `${d.temp} °C`].filter(Boolean).join(' · ')
export const scheduleText = (t) => { const d = t.scheduledDays || [], days = d.length === 7 ? 'Daily' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].filter((_, i) => d.includes(i)).join(', '); return [days, t.timeSlot, t.scheduledTime].filter(Boolean).join(' · ') }
const pack = (p) => ({ timeSlot: p.timeSlot || '', scheduledTime: p.scheduledTime || '', details: p.details || {} })
// anytime: also list protocols that were never given a schedule (Home only)
export const recoveryOn = (data, date, anytime = false) => {
  const row = data.dailyGoals?.[date], items = row?.items || [], recs = data.recoveryTemplates || [], dow = new Date(date + 'T12:00').getDay(), taken = new Set([...items.map((i) => i.pid).filter(Boolean), ...(row?.tpl_ids || [])])
  const sched = recs.filter((t) => !taken.has(t.id) && (t.scheduledDays ? t.scheduledDays.includes(dow) : anytime)).map((t) => ({ id: 'v:' + t.id, kind: 'proto', pid: t.id, title: t.title, virtual: true, done: false, ...pack(t) }))
  const at = (x) => { const s = SLOTS.indexOf(slotOf(x)); return (s < 0 ? 3 : s) + (x.scheduledTime || '99:99') }
  return [...items.filter((i) => !i.skipped), ...sched].map((i) => { const p = i.pid && recs.find((t) => t.id === i.pid); return { ...i, title: p ? p.title : i.title, slot: slotOf(i),
    sub: [detailText(i.details) || i.duration, p && !detailText(i.details) ? p.items.map((x) => x.title).filter(Boolean).join(', ') : '', i.note || i.details?.note].filter(Boolean).join(' · ') } })
    .map((x, k) => [x, k]).sort(([a, i], [b, j]) => at(a).localeCompare(at(b)) || i - j).map(([x]) => x) }
export const stored = ({ virtual, slot, sub, ...i }, id) => ({ ...i, id: virtual ? id : i.id })

// ---------- Calendar dots ----------
export const modalities = (ws) => ({ strength: ws.some((w) => (w.exercises || []).length), cardio: ws.some((w) => Object.keys(w.conditioning || {}).length || (w.session_type === 'Conditioning' && !(w.exercises || []).length)), recovery: ws.some((w) => w.session_type === 'Recovery' || w.mobility || w.sauna) })

// ---------- Training block ----------
const days = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5)
const plus = (d, k) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + k); return x.toLocaleDateString('en-CA') }
export const blockStatus = (b, workouts, today) => {
  const total = Math.max(1, Math.round(n(b.weeks)) || 1), d = days(b.start, today), week = Math.floor(d / 7) + 1, state = d < 0 ? 'soon' : week > total ? 'done' : 'on', w = Math.min(Math.max(week, 1), total)
  const from = plus(b.start, (w - 1) * 7), to = plus(b.start, w * 7), sessions = workouts.filter((x) => x.workout_date >= from && x.workout_date < to && x.session_type !== 'Recovery').length
  const id = b.lift && exId(b.lift), best = (x) => Math.max(0, ...(x.exercises || []).filter((e) => exId(e.name) === id).flatMap((e) => e.sets.filter((s) => !s.warm).map((s) => e1rm(n(s.weight), n(s.reps)))))
  const pts = id ? workouts.map((x) => [x.workout_date, best(x)]).filter(([, v]) => v > 0).sort(([a], [z]) => a.localeCompare(z)) : [], end = plus(b.start, total * 7)
  const base = pts.filter(([x]) => x < b.start).pop() || pts.find(([x]) => x < end), last = pts.filter(([x]) => x >= b.start && x < end).pop()
  return { total, week: w, state, sessions, from, deload: (b.deload || []).includes(w), base: base ? r2(base[1]) : null, last: last ? r2(last[1]) : null, delta: base && last && base[0] !== last[0] ? Math.round((last[1] - base[1]) * 10) / 10 : null } }
