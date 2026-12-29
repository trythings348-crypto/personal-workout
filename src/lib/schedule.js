// The one source of truth for dates, weekdays, today's plan and completion. Pure functions: no storage, no React.
//   template.days (0 = Sunday ... 6 = Saturday)  which weekdays a template belongs to
//   schedule[dow]                                 free text for a weekday: another activity and a reminder. Never a copy of a template.
//   dailyGoals[date].plan                         changes for one date only: { swapped: {from: to}, added: [id], skipped: [key] }
// Completion is never stored. It is worked out from the saved workouts every time.

// ---------- Local dates ----------
const two = (v) => String(v).padStart(2, '0')
export const getLocalDateKey = (d = new Date()) => { const x = d instanceof Date ? d : new Date(d); return `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}` }
const noon = (key) => new Date(key + 'T12:00') // midday is safe from clock changes
export const dowOf = (key) => noon(key).getDay()
export const shiftDay = (key, k) => { const d = noon(key); d.setDate(d.getDate() + k); return getLocalDateKey(d) }
export const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / 864e5)
export const weekStartOf = (key) => shiftDay(key, -dowOf(key))
// The local day of a timestamp from a file. A time with a zone is converted, a plain date is kept.
export const dayOfStamp = (s) => { const t = String(s || ''), zoned = /T.*(Z|[+-]\d\d:?\d\d)$/.test(t) && new Date(t); return zoned && !Number.isNaN(+zoned) ? getLocalDateKey(zoned) : t.slice(0, 10) }
// A workout belongs to the day it was started, also when it ends after midnight. One left open for over 12 hours belongs to the day it is finished.
export const workoutDay = (startedAt, now = new Date()) => { const s = startedAt ? new Date(startedAt) : now, ms = now - s; return getLocalDateKey(ms >= 0 && ms <= 432e5 ? s : now) }

// ---------- Weekdays ----------
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const arr = (v) => (Array.isArray(v) ? v : [])
export const normDays = (days) => [...new Set(arr(days).map((d) => (typeof d === 'string' && /^[a-z]/i.test(d) ? DAY_NAMES.findIndex((x) => x.slice(0, 3).toLowerCase() === d.slice(0, 3).toLowerCase()) : d === '' || d === null ? -1 : Number(d))).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
export const daysText = (days) => { const d = normDays(days); return !d.length ? 'Unscheduled' : d.length === 7 ? 'Every day' : d.map((i) => DAY_NAMES[i].slice(0, 3)).join(' \u00b7 ') }
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase()

// Older versions kept a second weekly plan with typed titles. A title that names a template becomes a weekday of that template. Other text stays as it is.
export const reconcile = (templates, schedule) => {
  const list = arr(templates).map((t) => { const days = normDays(t.days); return JSON.stringify(days) === JSON.stringify(t.days) ? t : { ...t, days } }), changed = new Set()
  const plan = arr(schedule).map((d) => { const i = norm(d.title) ? list.findIndex((t) => norm(t.name) === norm(d.title)) : -1; if (i < 0) return d
    if (!list[i].days.includes(d.day_of_week)) { list[i] = { ...list[i], days: normDays([...list[i].days, d.day_of_week]) }; changed.add(list[i].id) }
    return { ...d, title: '', session_type: '' } })
  return { templates: list, schedule: plan, changed: list.filter((t) => changed.has(t.id)), scheduleChanged: plan.some((d, i) => d !== schedule[i]) } }
// A rename keeps the old name, so workouts saved before v5.3.1 (title only) stay linked
export const withFormerName = (tpl, old) => (old && norm(old.name) !== norm(tpl.name) ? { ...tpl, formerNames: [...new Set([...arr(old.formerNames), old.name])] } : tpl)
export const copyName = (name, templates) => { const have = new Set(templates.map((t) => norm(t.name))); let k = 1, x; do { x = name + ' copy' + (k > 1 ? ' ' + k : ''); k++ } while (have.has(norm(x))); return x }

// ---------- Changes for one date ----------
export const cleanPlan = (p) => { const str = (l) => [...new Set(arr(l).filter((x) => typeof x === 'string' && x))], o = p && typeof p === 'object' && !Array.isArray(p) ? p : {}
  const sw = o.swapped && typeof o.swapped === 'object' ? Object.fromEntries(Object.entries(o.swapped).filter(([k, v]) => k && typeof v === 'string' && v)) : {}, out = { swapped: sw, added: str(o.added), skipped: str(o.skipped) }
  return Object.keys(sw).length || out.added.length || out.skipped.length ? out : null }
const edit = (p, fn) => { const c = cleanPlan(p) || { swapped: {}, added: [], skipped: [] }; return cleanPlan(fn({ swapped: { ...c.swapped }, added: [...c.added], skipped: [...c.skipped] })) }
export const swapItem = (plan, item, toId) => edit(plan, (p) => (item.source === 'added' ? { ...p, added: p.added.map((x) => (x === item.templateId ? toId : x)) } : { ...p, swapped: { ...p.swapped, [item.key]: toId }, skipped: p.skipped.filter((x) => x !== item.key) }))
export const addItem = (plan, id) => edit(plan, (p) => ({ ...p, added: [...p.added, id] }))
export const skipItems = (plan, items) => edit(plan, (p) => { const gone = new Set(items.filter((i) => i.source === 'added').map((i) => i.templateId)); return { ...p, added: p.added.filter((x) => !gone.has(x)), skipped: [...p.skipped, ...items.filter((i) => i.source !== 'added').map((i) => i.key)] } })
export const restoreItem = (plan, item) => edit(plan, (p) => ({ ...p, skipped: p.skipped.filter((x) => x !== item.key) }))
export const mentions = (plan, id) => { const p = cleanPlan(plan); return !!p && (id in p.swapped || Object.values(p.swapped).includes(id) || p.added.includes(id) || p.skipped.includes(id)) }
// A template was deleted. A replacement chosen for it stays on that day.
export const forget = (plan, id) => edit(plan, (p) => ({ swapped: Object.fromEntries(Object.entries(p.swapped).filter(([k, v]) => k !== id && v !== id)), added: [...p.added, ...(p.swapped[id] && !p.skipped.includes(id) ? [p.swapped[id]] : [])].filter((x) => x !== id), skipped: p.skipped.filter((x) => x !== id) }))

// ---------- The plan of a day, with status ----------
const REST = ['Recovery', 'Rest']
export const isTraining = (x) => !REST.includes(x.session_type) // counted by Weekly and by the training block
export const kindsOf = (t) => { const c = Object.keys(t.conditioning || {}).length > 0, x = (t.exercises || []).length > 0
  return { strength: x || t.session_type === 'Strength' || t.session_type === 'Mixed', cardio: c || t.session_type === 'Conditioning' || t.session_type === 'Mixed', recovery: t.session_type === 'Recovery' || !!t.mobility || !!t.sauna } }
const index = new WeakMap() // workouts by date, kept until the list changes
export const workoutsOn = (date, workouts) => { let m = index.get(workouts); if (!m) { m = new Map(); workouts.forEach((w) => m.set(w.workout_date, [...(m.get(w.workout_date) || []), w])); index.set(workouts, m) } return m.get(date) || [] }
const planItems = (date, { templates = [], schedule = [], dailyGoals }) => {
  const dow = dowOf(date), plan = cleanPlan(dailyGoals?.[date]?.plan) || { swapped: {}, added: [], skipped: [] }, byId = new Map(templates.map((t) => [t.id, t])), used = new Set(), items = []
  const put = (key, source, own) => { const to = byId.get(plan.swapped[key]), t = to || own.template, id = t?.id || null; if (id && used.has(id)) return; if (id) used.add(id)
    items.push({ key, source: to ? 'swapped' : source, instead: to ? own.title : '', templateId: id, template: t || null, title: t ? t.name : own.title, session_type: t ? t.session_type : own.session_type, skipped: plan.skipped.includes(key) }) }
  templates.filter((t) => normDays(t.days).includes(dow)).forEach((t) => put(t.id, 'scheduled', { template: t, title: t.name }))
  // A weekday with only a type and no title is an old label. It counts only when no template is planned that day.
  const d = schedule.find((x) => x.day_of_week === dow), note = d && (norm(d.title) || (d.session_type && !items.length)) && d.session_type !== 'Rest'
  if (note) put('day:' + dow, 'scheduled', { title: d.title || d.session_type, session_type: d.session_type || 'Mixed' })
  plan.added.forEach((id) => byId.has(id) && put('add:' + id, 'added', { template: byId.get(id), title: byId.get(id).name }))
  return { items, note: d?.reminder_note || '', changed: !!cleanPlan(dailyGoals?.[date]?.plan) } }
const WORDS = { swim: /swim/i, run: /\brun|jog/i, sprints: /sprint/i, boxing: /box|mma|muay|spar/i, plyo: /plyo|jump|hiit/i }
// Each workout completes at most one item. The template id decides. Titles are used only for workouts without an id.
export const getDayPlanWithStatus = (date, state) => {
  const { items, note, changed } = planItems(date, state), left = [...workoutsOn(date, state.workouts || [])], names = new Set((state.templates || []).map((t) => norm(t.name)))
  const claim = (fn) => items.forEach((i) => { if (i.workout) return; const k = left.findIndex((w) => fn(i, w)); if (k >= 0) i.workout = left.splice(k, 1)[0] })
  claim((i, w) => !!i.templateId && w.templateId === i.templateId)
  claim((i, w) => !w.templateId && norm(w.title) === norm(i.title))
  claim((i, w) => !w.templateId && arr(i.template?.formerNames).some((x) => norm(x) === norm(w.title) && !names.has(norm(x))))
  // Typed activities such as "Swim night": the same discipline, or for a plain label any session of that type
  claim((i, w) => { if (i.templateId || w.templateId) return false; const say = Object.keys(WORDS).filter((k) => WORDS[k].test(i.title)); return say.length ? say.some((k) => w.conditioning?.[k]) : i.session_type === w.session_type })
  const list = items.map(({ skipped, ...i }) => ({ ...i, status: i.workout ? 'done' : skipped ? 'skipped' : 'todo' })), active = list.filter((i) => i.status !== 'skipped')
  return { date, items: list, extra: left, note, changed, done: active.filter((i) => i.status === 'done').length, total: active.length, rest: !active.length && !left.length } }
// Weekly ring: training sessions done and training sessions planned in the week of this date
export const getWeekProgress = (date, state) => { const from = weekStartOf(date); let done = 0, goal = 0
  for (let k = 0; k < 7; k++) { const d = shiftDay(from, k); done += workoutsOn(d, state.workouts || []).filter(isTraining).length; goal += getDayPlanWithStatus(d, state).items.filter((i) => i.status !== 'skipped' && isTraining(i)).length }
  return { done, goal } }
