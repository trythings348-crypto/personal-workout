import WeeklyBodyCard from './components/WeeklyBodyCard.jsx'
import { BodyPair, LEVEL_COLORS, LEVEL_LABELS } from './components/AnatomyFigure.jsx'
import ExerciseMuscleThumb from './components/ExerciseMuscleThumb.jsx'
import ExercisePickerModal from './components/ExercisePickerModal.jsx'
import ExerciseDetailSheet from './components/ExerciseDetailSheet.jsx'
import { exId, e1rm, nameParts } from './data/exercises.js'
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import TrendChart, { WeekBars } from './components/TrendChart.jsx'
import Sheet from './components/Sheet.jsx'
import RestBar, { useRest } from './components/RestBar.jsx'
import StepperBar from './components/StepperBar.jsx'
import { Ico, Box } from './components/icons.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import LogSheet, { DetailFields, SlotFields } from './components/LogSheet.jsx'
import PlateCalculatorSheet from './components/PlateCalculatorSheet.jsx'
import TrainingBlock from './components/TrainingBlock.jsx'
import { applyAll, applyNumbers, detailText, diffTemplate, equipmentOf, groupOf, linkNext, modalities, recoveryOn, scheduleText, setGains, stored, tidySupersets, unlink, warmupsFor } from './lib/training.js'
import { ModePicker, ModeTag, ModeTitle, PlateauSheet, ProgressionRuleSheet, SetBadge, SetupNote, SkipSwitch, StalledBadge, StartSheet, Target, WeightModeToggle } from './components/Progression.jsx'
import StorageBanner from './components/StorageBanner.jsx'
import { buildBackup, mergeBackup, mergeRecords } from './lib/backup.js'
import { dotted, parseDecimal } from './lib/number.js'
import NumericInput from './components/NumericInput.jsx'
import DurationInput, { DurationEditor, PaceInput } from './components/DurationInput.jsx'
import { footprint, LIMIT_MB, safeSet, storageState } from './lib/storage.js'
import { applySessionOverride, deloadKg, detectPlateau, getEligibleHistory, isSkipped, modeOf, revertSessionOverride } from './utils/progression.js'
import { getTarget, hasOwnRule, hitText, rangeOf, readinessOf, recordBase, recordHits, ruleOf, setText, targetForSet, targetText } from './lib/progressionEngine.js'
import { DAY_NAMES as DAYS, addItem, cleanPlan, copyName, dayOfStamp, daysBetween, daysText, forget, getDayPlanWithStatus, getLocalDateKey, getWeekProgress, kindsOf, mentions, normDays, reconcile, restoreItem, shiftDay, skipItems, swapItem, weekStartOf as weekStart, withFormerName, workoutDay } from './lib/schedule.js'
import { GarminActivities, GarminSettings, TelemetrySheet, TelemetryStrip } from './components/Garmin.jsx'
import { autoDue, lastSynced, mergeActivities, mergeDaily, recoveryNotes, syncGarmin, syncing } from './lib/garmin.js'
import TodayPlan, { PlanRows } from './components/TodayPlan.jsx'
import { VERSION } from './version.js'
import { normalizeSupabaseUrl, restUrl } from './lib/supabaseUrl.js'
import { beep, getPrefs, scrollTop, unlockAudio, useKeyboard, usePrefs, useUpdate, useWakeLock } from './lib/device.js'
import { isCloud, hasLocal, readLocal, flushQueue, onQueue, persistQueue, queueInfo, load, saveLocal, replaceWorkout, deleteWorkout, pushRecord, pushWorkout, pushSchedule, pushTemplate, deleteTemplate, pushNotes, pushProfile, pushDaily, pushMedia, cloudUrl, cloudKey, cloudSource, envFixed, hasEnv, saveCloud, clearCloud, testCloud, checkTables, pushRecTemplate, deleteRecTemplate, pushGoals, loadGarmin } from './supabaseClient'

/* ---------- helpers ---------- */
const n = (v) => parseDecimal(v)
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))
const today = () => getLocalDateKey()
const clock = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (v) => String(v).padStart(2, '0'); return (h ? h + ':' : '') + p(m) + ':' + p(x) }
const MUSCLES = ['Abdominals', 'Abductors', 'Adductors', 'Biceps', 'Calves', 'Cardio', 'Chest', 'Forearms', 'Full Body', 'Glutes', 'Hamstrings', 'Lats', 'Lower Back', 'Neck', 'Obliques', 'Quadriceps', 'Shoulders (Front)', 'Shoulders (Side)', 'Shoulders (Rear)', 'Tibialis', 'Traps', 'Triceps', 'Upper Back']
const CANON = { Quads: 'Quadriceps', 'Abs/Core': 'Abdominals', Back: 'Upper Back', Shoulders: 'Shoulders (Front)' }
const canon = (m) => CANON[m] || m
const TYPES = ['Strength', 'Conditioning', 'Recovery', 'Mixed', 'Rest']
const COND = {
  swim: { label: 'Swimming', metric: 'Distance (m)', val: (d) => n(d.distance_m), f: [['distance_m', 'Distance (m)'], ['laps', 'Laps / intervals'], ['duration_min', 'Duration (min)'], ['rpe', 'RPE'], ['equipment', 'Equipment / fins', 't']] },
  run: { label: 'Running', metric: 'Distance (km)', val: (d) => n(d.distance_km), f: [['distance_km', 'Distance (km)'], ['pace', 'Pace (min/km)', 't'], ['duration_min', 'Duration (min)'], ['rpe', 'RPE']] },
  sprints: { label: 'Sprints', metric: 'Total reps', val: (d) => n(d.sets) * n(d.reps), f: [['sets', 'Sets'], ['reps', 'Reps'], ['sprint_sec', 'Sprint (sec)'], ['rest_sec', 'Rest (sec)'], ['rpe', 'RPE'], ['notes', 'Incline / surface', 't']] },
  boxing: { label: 'Boxing', metric: 'Rounds', val: (d) => n(d.rounds), f: [['rounds', 'Rounds'], ['round_min', 'Round (min)'], ['rest_sec', 'Rest (sec)'], ['rpe', 'RPE'], ['notes', 'Drill / bag / spar notes', 't']] },
  plyo: { label: 'Plyo / Conditioning', metric: 'Rounds', val: (d) => n(d.rounds), f: [['rounds', 'Rounds'], ['duration_min', 'Duration (min)'], ['rpe', 'RPE'], ['notes', 'Notes', 't']] },
}
const MOB = [['duration_min', 'Duration (min)'], ['readiness', 'Readiness (1-5)'], ['focus', 'Routine / focus', 't']]
const SAU = [['duration_min', 'Duration (min)'], ['temp_c', 'Temperature (C)'], ['rounds', 'Rounds'], ['recovery', 'Recovery (1-5)'], ['notes', 'Contrast / notes', 't']]
const filled = (o) => Object.values(o || {}).some((v) => String(v).trim() !== '')
const setVol = (e, s, bw) => e.mode === 'timed' ? (n(s.weight) || 1) * n(s.sec) : e.mode === 'bodyweight' ? (bw + n(s.weight)) * n(s.reps) : n(s.weight) * n(s.reps)
const setTxt = (e, s) => (s.warm ? 'W ' : '') + txt0(e, s)
const txt0 = (e, s) => e.mode === 'height' ? `${n(s.height)} cm x ${n(s.reps)}` : e.mode === 'broad' ? `${n(s.dist)} m x ${n(s.reps)}` : e.mode === 'timed' ? `${n(s.sec)}s${n(s.weight) ? ' +' + s.weight : ''}` : e.mode === 'distance' ? `${n(s.dist)}m${n(s.sec) ? ' in ' + s.sec + 's' : ''}` : `${e.mode === 'bodyweight' ? 'BW+' : ''}${n(s.weight)} x ${n(s.reps)}`

function thumb(file) {
  return new Promise((res) => {
    const r = new FileReader()
    r.onload = () => { const i = new Image(); i.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 96
      const k = Math.max(96 / i.width, 96 / i.height), w = i.width * k, h = i.height * k
      c.getContext('2d').drawImage(i, (96 - w) / 2, (96 - h) / 2, w, h); res(c.toDataURL('image/jpeg', 0.7)) }
      i.src = r.result }
    r.readAsDataURL(file)
  })
}
function useLocal(k, init) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(k)) || init } catch { return init } })
  useEffect(() => { safeSet(k, JSON.stringify(v)) }, [k, v])
  return [v, setV]
}
function useTimer() {
  const [t, setT] = useLocal('wos-timer', { acc: 0, start: null })
  const [, tick] = useState(0)
  useEffect(() => { if (!t.start) return; const i = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(i) }, [t.start])
  return { elapsed: Math.floor((t.acc + (t.start ? Date.now() - t.start : 0)) / 1000), running: !!t.start,
    start: () => setT((x) => x.start ? x : { ...x, start: Date.now() }),
    pause: () => setT((x) => x.start ? { acc: x.acc + Date.now() - x.start, start: null } : x),
    reset: () => setT({ acc: 0, start: null }) }
}

/* ---------- small UI ---------- */
const Seg = ({ opts, val, on, even }) => <div className={'seg' + (even ? ' even' : opts.length > 3 ? ' many' : '')}>{opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <button key={v} className={v === val ? 'on' : ''} aria-pressed={v === val} onClick={() => on(v)}>{l}</button> })}</div>
const Switch = ({ on, set, label, note }) => <button className="switch" role="switch" aria-checked={on} onClick={() => set(!on)}><span>{label}{note && <small>{note}</small>}</span><i /></button>
// Zone-colored status pill
const Status = ({ c, children }) => <span className={'status ' + (c.includes('optimal') ? 'opt' : c.includes('moderate') ? 'mod' : c.includes('peak') ? 'peak' : '')}><i />{children}</span>
const TRing = ({ v, color = 'var(--accent-telemetry)', size = 70, font = 16, children }) => { const [p, setP] = useState(0), r = size / 2 - 2.5, c = 2 * Math.PI * r; useEffect(() => { const t = setTimeout(() => setP(Math.min(1, Math.max(0, v || 0))), 40); return () => clearTimeout(t) }, [v])
  return <span className="tring" style={{ width: size, height: size }}><svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} />{p > 0 && <circle className="arc" cx={size / 2} cy={size / 2} r={r} style={{ stroke: color }} strokeDasharray={c} strokeDashoffset={c * (1 - p)} />}</svg><b style={{ fontSize: font }}>{children}</b></span> }
const WHOLE = ['laps', 'sets', 'reps', 'rounds', 'readiness', 'recovery'], TOP = { rpe: 10, readiness: 5, recovery: 5, duration_min: 600, round_min: 60, laps: 999, sets: 99, reps: 999, rounds: 99, sprint_sec: 3600, rest_sec: 3600, temp_c: 150 }
const Fields = ({ defs, v, set }) => <div className="grid">{defs.map(([k, l, t]) => { const up = (x) => set({ ...v, [k]: x })
  if (k === 'pace') return <div className="f" key={k}><span>{l}</span><PaceInput label={l} value={v[k]} onChange={up} /></div>
  return <label className="f" key={k}><span>{l}</span>{t ? <input value={v[k] || ''} onChange={(e) => up(e.target.value)} /> : <NumericInput decimal={!WHOLE.includes(k)} max={TOP[k]} value={v[k]} onChange={up} />}</label> })}</div>

/* ---------- v2 ---------- */
const MODES = ['weight', 'bodyweight', 'timed', 'distance', 'height', 'broad']
const eff = (d) => (d.profile?.bw_in_volume === false ? 0 : d.bodyweight)
const pad = (v) => String(v).padStart(2, '0')
const fk = (e) => ({ a: e.mode === 'height' ? 'height' : e.mode === 'distance' || e.mode === 'broad' ? 'dist' : 'weight', b: e.mode === 'timed' || e.mode === 'distance' ? 'sec' : 'reps' })
const fl = (e) => ({ a: e.mode === 'weight' ? 'kg' : e.mode === 'height' ? 'cm' : e.mode === 'distance' || e.mode === 'broad' ? 'm' : '+ kg', b: fk(e).b })
const wVol = (w) => (w.exercises || []).reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.warm ? 0 : s.volume || 0), 0), 0)
const blankSet = () => ({ weight: '', reps: '', sec: '', dist: '', drop: false, dropNote: '', done: false, warm: false, height: '' })
const mkT = (domain = 'Gym') => ({ id: uid(), name: '', domain, days: [], session_type: domain === 'Gym' ? 'Strength' : domain === 'Mobility' ? 'Recovery' : 'Conditioning', exercises: [], conditioning: {}, mobility: domain === 'Mobility' ? {} : null, sauna: null })
const domOf = (t) => t.domain || (t.exercises?.length ? 'Gym' : Object.keys(t.conditioning || {}).length ? 'Conditioning' : t.mobility || t.sauna ? 'Mobility' : 'Gym')
const plural = (c, x) => `${c} ${x}${c === 1 ? '' : 's'}`
const tplSub = (t) => { const ex = t.exercises || [], parts = [...new Set(ex.map((e) => canon(e.muscle)).filter(Boolean))].slice(0, 2)
  return [parts.join(', '), ex.length && plural(ex.reduce((a, e) => a + e.sets.filter((x) => !x.warm).length, 0), 'set'), ...Object.keys(t.conditioning || {}).map((k) => COND[k]?.label), t.mobility && 'Mobility' + (n(t.mobility.duration_min) ? ` ${t.mobility.duration_min} min` : ''), t.sauna && 'Sauna'].filter(Boolean).join(' \u00b7 ') || t.session_type }
const workoutSum = (w) => { const sets = (w.exercises || []).reduce((a, e) => a + e.sets.filter((x) => !x.warm).length, 0), vol = Math.round(wVol(w)); return [sets && plural(sets, 'set'), w.duration_seconds >= 60 && Math.round(w.duration_seconds / 60) + ' min', vol && vol.toLocaleString('en') + ' kg'].filter(Boolean).join(' \u00b7 ') || w.session_type }
const condMin = (w) => Object.entries(w.conditioning || {}).reduce((a, [k, v]) => a + n(v.duration_min) + (k === 'boxing' ? n(v.rounds) * n(v.round_min) : 0), 0)
const unitLabel = (f) => f === 'all' || f.startsWith('ex:') ? 'Volume (kg x reps)' : f.startsWith('dom:') || f === 'blk:mobility' || f === 'blk:sauna' ? 'Minutes' : COND[f.slice(4)].metric

function downloadIcs(title, start, end, desc, id) {
  const f = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n')
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Workout OS//EN', 'BEGIN:VEVENT', `UID:${id}@workout-os`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, 'END:VEVENT', 'END:VCALENDAR']
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' }))
  a.download = 'workout.ics'; document.body.appendChild(a); a.click(); a.remove()
}

/* Shared by template editor and live session: conditioning / mobility / sauna blocks */
const icsFor = (w) => { const end = new Date(w.created_at); downloadIcs(w.title || w.session_type, new Date(end - (w.duration_seconds || 2700) * 1000), end, (w.exercises || []).map((e) => e.name).join(', '), w.id) }
function Blocks({ o, set, only }) {
  const toggle = (k) => {
    if (COND[k]) { const c = { ...(o.conditioning || {}) }; if (k in c) delete c[k]; else c[k] = {}; set({ ...o, conditioning: c }) }
    else set({ ...o, [k]: o[k] ? null : {} })
  }
  const blocks = only || [...Object.keys(COND), 'mobility', 'sauna']
  return (<>
    {Object.keys(o.conditioning || {}).map((k) => COND[k] && <section className="card" key={k}><h2>{COND[k].label}</h2>
      <Fields defs={COND[k].f} v={o.conditioning[k]} set={(v) => set({ ...o, conditioning: { ...o.conditioning, [k]: v } })} /></section>)}
    {o.mobility && <section className="card"><h2>Mobility</h2><Fields defs={MOB} v={o.mobility} set={(v) => set({ ...o, mobility: v })} /></section>}
    {o.sauna && <section className="card"><h2>Sauna</h2><Fields defs={SAU} v={o.sauna} set={(v) => set({ ...o, sauna: v })} /></section>}
    <h3 className="grp">Conditioning and recovery</h3>
    <div className="chips">{blocks.map((k) => <button key={k} className={'chip' + ((COND[k] ? k in (o.conditioning || {}) : !!o[k]) ? ' on' : '')} onClick={() => toggle(k)}>{COND[k]?.label || (k === 'mobility' ? 'Mobility' : 'Sauna')}</button>)}</div>
  </>)
}

function Calendar({ data: saved, saveWeekday, onDays, start, rday }) {
  const [plan, setPlan] = useState(null), data = plan ? { ...saved, schedule: plan } : saved
  const [mode, setMode] = useState('Month'), [sel, setSel] = useState(today())
  const [mo, setMo] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const y = mo.getFullYear(), m = mo.getMonth(), di = new Date(sel + 'T00:00').getDay()
  const { openLog } = useContext(ExCtx), byDay = useMemo(() => data.workouts.reduce((o, w) => { (o[w.workout_date] = o[w.workout_date] || []).push(w); return o }, {}), [data.workouts])
  // Up to three dots: solid = done, outlined = planned for today or later
  const marks = (d) => { const got = modalities(byDay[d] || []), rec = recoveryOn(data, d), ahead = d >= today() ? getDayPlanWithStatus(d, data).items.filter((i) => i.status === 'todo').map((i) => kindsOf(i.template || i)) : [], next = (k) => ahead.some((x) => x[k])
    return [['s', got.strength, next('strength')], ['c', got.cardio, next('cardio')], ['r', got.recovery || rec.some((x) => x.done), next('recovery') || (d >= today() && rec.length > 0)]].filter(([, a, b]) => a || b) }
  const cells = [...Array(new Date(y, m, 1).getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)]
  const shift = (k) => { const d = new Date(sel + 'T00:00'); d.setDate(d.getDate() + k); setSel(getLocalDateKey(d)); setMo(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const ws = data.workouts.filter((w) => w.workout_date === sel), sc = data.schedule[di], recs = recoveryOn(data, sel), dayPlan = getDayPlanWithStatus(sel, saved), ahead = sel >= today() ? dayPlan.items.filter((i) => i.status !== 'done') : [], names = dayPlan.items.filter((i) => i.status !== 'skipped').map((i) => i.title)
  const editSc = (p) => setPlan(data.schedule.map((d, i) => (i === di ? { ...d, ...p } : d)))
  const saveSc = () => { saveWeekday(data.schedule); setPlan(null) }
  const expP = () => { const st = new Date(sel + 'T18:00'); downloadIcs(names.join(' + '), st, new Date(+st + 36e5), sc.reminder_note, 'plan-' + sel) }
  return (<div className="calview">
    <Seg opts={['Month', 'Day']} val={mode} on={setMode} />
    {mode === 'Month' ? <>
      <div className="cal-head"><button className="iconbtn" aria-label="Previous month" onClick={() => setMo(new Date(y, m - 1, 1))}><Ico n="left" /></button><b>{mo.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><button className="iconbtn" aria-label="Next month" onClick={() => setMo(new Date(y, m + 1, 1))}><Ico n="right" /></button>
        <button className="chip" onClick={() => { const d = new Date(); setSel(today()); setMo(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Today</button></div>
      <div className="cal-grid cal-week">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="cal-grid">{cells.map((d, i) => { if (!d) return <span key={i} />; const s = `${y}-${pad(m + 1)}-${pad(d)}`; return (
        <button key={i} aria-label={s} className={'cal-day' + (s === sel ? ' sel' : '') + (s === today() ? ' today' : '')} onClick={() => setSel(s)}>{d}
          <span className="cal-marks">{marks(s).map(([k, on]) => <i key={k} className={k + (on ? ' on' : '')} />)}</span></button>) })}</div>
      <div className="legend cal-legend"><span><u style={{ background: 'var(--accent-telemetry)' }} />Strength</span><span><u style={{ background: 'var(--zone-moderate)' }} />Cardio</span><span><u style={{ background: 'var(--zone-optimal)' }} />Recovery</span><span><u className="hollow" />Planned</span></div>
    </> : <div className="row between"><button className="ghostbtn" onClick={() => shift(-1)}>Previous day</button><button className="ghostbtn" onClick={() => shift(1)}>Next day</button></div>}
    <h2 className="tt">{new Date(sel + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    {ws.map((w) => <FeedCard key={w.id} w={w} sets media={data.muscleMedia} />)}
    {ahead.length > 0 && <section className="card plan"><h2>Planned</h2><PlanRows plan={{ items: ahead, extra: [] }} sub={tplSub} sum={workoutSum} onStart={sel === today() ? start : null} /></section>}
    {!ws.length && !ahead.length && <p className="mut">{sel < today() ? 'No workout logged on this day.' : 'Rest day. No workout planned.'}</p>}
    {recs.length > 0 && <section className="card"><h2>Recovery</h2>{recs.map((r) => <div className="goalrow recrow" key={r.id}><button className="iconbtn" aria-pressed={!!r.done} aria-label={(r.done ? 'Mark as planned: ' : 'Mark as done: ') + r.title} disabled={sel > today()} onClick={() => rday.toggle(r, sel)}><Box round on={r.done} s={14} /></button>
      <button className="gitem done" onClick={() => openLog({ date: sel, mode: 'recovery', row: r })}><span className="grow">{r.title}{r.sub && <small>{r.sub}</small>}</span>{r.slot && <em className="slot">{r.scheduledTime || r.slot}</em>}<em className={r.done ? 'up' : ''}>{r.done ? 'Done' : 'Planned'}</em></button></div>)}</section>}
    <div className="row2" style={{ marginTop: 0 }}><button className="dk" disabled={sel > today()} onClick={() => openLog({ date: sel })}>+ Log session</button><button className="dk" onClick={() => openLog({ date: sel, mode: 'recovery' })}>+ Add Recovery</button></div>
    <section className="card"><h2>Planned every {DAYS[di]}</h2>
      {data.templates.length > 0 && <><p className="mut small">Tap a template to plan it every {DAYS[di]}.</p><div className="chips tight">{data.templates.map((t) => <button key={t.id} className={'chip' + (t.days.includes(di) ? ' on' : '')} aria-pressed={t.days.includes(di)} onClick={() => onDays(t.id, t.days.includes(di) ? t.days.filter((x) => x !== di) : [...t.days, di])}>{t.name}</button>)}</div></>}
      <p className="mut small">Other activity and reminder (optional)</p>
      <div className="row gap"><input className="grow" placeholder="Title" value={sc.title || ''} onChange={(e) => editSc({ title: e.target.value })} />
        <select value={sc.session_type || ''} onChange={(e) => editSc({ session_type: e.target.value })}><option value="">Type</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
      <input style={{ marginTop: 8 }} placeholder="Reminder / gear notes" value={sc.reminder_note || ''} onChange={(e) => editSc({ reminder_note: e.target.value })} />
      <div className="row gap"><button className="btn grow" onClick={saveSc}>Save plan</button><button className="btn grow" disabled={!names.length} onClick={expP}>Add .ics</button></div></section>
  </div>)
}

const series = (ws, f, per) => {
  const map = new Map()
  ;[...ws].reverse().forEach((w) => {
    let v = 0, pr = false
    const sum = (list) => list.forEach((e) => e.sets.forEach((s) => { if (s.warm) return; v += s.volume || 0; pr = pr || !!s.is_pr }))
    if (f === 'all') sum(w.exercises || [])
    else if (f.startsWith('ex:')) sum((w.exercises || []).filter((e) => exId(e.name) === exId(f.slice(3))))
    else if (f === 'dom:cond') v = condMin(w)
    else if (f === 'dom:mob') v = n(w.mobility?.duration_min) + n(w.sauna?.duration_min)
    else { const k = f.slice(4); if (k === 'mobility' || k === 'sauna') v = n(w[k]?.duration_min); else if (w.conditioning?.[k]) v = COND[k].val(w.conditioning[k]) }
    if (!v) return
    const g = per === 'Session' ? w.workout_date : per === 'Week' ? weekStart(w.workout_date) : w.workout_date.slice(0, 7)
    const o = map.get(g) || { d: per === 'Month' ? g : g.slice(5), v: 0, pr: false }
    o.v += v; o.pr = o.pr || pr; map.set(g, o)
  })
  return [...map.values()]
}

function Stats({ data, sub, setSub, saveDaily, saveBlock }) {
  return (<>
    <Seg even opts={['History', 'Strength', 'Muscles', 'Load']} val={sub} on={setSub} />
    {sub === 'History' ? <WorkoutLog data={data} /> : sub === 'Strength' ? <Strength data={data} /> : sub === 'Muscles' ? <><MuscleSets data={data} /><Muscles data={data} /></> : <><AcwrFull data={data} /><TrainingBlock block={data.profile?.training_block} workouts={data.workouts} today={today()} onSave={saveBlock} lifts={[...new Map(data.workouts.flatMap((w) => (w.exercises || []).filter((e) => !e.mode || e.mode === 'weight').map((e) => [exId(e.name), e.name]))).values()].sort()} /><WeekLoad data={data} /><h3 className="grp">Recovery</h3><DailyPanel data={data} saveDaily={saveDaily} /></>}
  </>)
}

function Strength({ data }) {
  const [per, setPer] = useState('Session'), [f, setF] = useState('all'), [ex, setEx] = useState(''), { openEx } = useContext(ExCtx)
  const names = [...new Map(data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)).reverse().map((x) => [exId(x), x])).values()].sort((a, b) => a.localeCompare(b))
  const cur = ex || data.workouts.find((w) => (w.exercises || []).length)?.exercises[0].name || ''
  const opts = [['all', 'All strength'], ...names.map((x) => ['ex:' + x, x]), ['dom:cond', 'Conditioning minutes'], ['dom:mob', 'Mobility and recovery minutes'], ...Object.entries(COND).map(([k, c]) => ['blk:' + k, c.label]), ['blk:mobility', 'Mobility'], ['blk:sauna', 'Sauna']]
  const pts = series(data.workouts, f, per)
  return (<>
    <Rolling data={data} />
    <section className="card"><h2>Volume over time</h2>
      <Seg opts={['Session', 'Week', 'Month']} val={per} on={setPer} />
      <select aria-label="Filter" value={f} onChange={(e) => setF(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {pts.length ? <><div style={{ height: 12 }} /><TrendChart data={pts} height={230} series={[{ key: 'v', name: unitLabel(f) }]} mark={(p) => p.pr} />
        <p className="mut small" style={{ marginTop: 8 }}>{unitLabel(f)}. Green points include a personal record.{pts.length > 1 ? ` Latest vs previous: ${((d) => (d > 0 ? '+' : '') + d.toLocaleString('en'))(Math.round(pts[pts.length - 1].v - pts[pts.length - 2].v))}.` : ''}</p></>
        : <p className="mut" style={{ marginTop: 12 }}>Nothing logged for this filter yet.</p>}</section>
    {names.length > 0 && <section className="card"><h2>By exercise</h2>
      <select aria-label="Exercise" value={names.find((x) => exId(x) === exId(cur)) || cur} onChange={(e) => setEx(e.target.value)}>{names.map((x) => <option key={x}>{x}</option>)}</select>
      <div style={{ height: 12 }} /><ExerciseHistory data={data} name={cur} />
      <button className="dk" style={{ marginTop: 12 }} onClick={() => openEx(cur)}>All sessions, records and notes</button></section>}
    <Progress data={data} /><PRList prs={recordsOf(data)} />
  </>)
}

function MuscleSets({ data }) {
  const [rng, setRng] = useState('week'), [sel, setSel] = useState(null), st = muscleWeek(data, rng), val = (id) => (st[id] ? st[id].direct + st[id].indirect * 0.5 : 0)
  const ids = Object.keys(IDN).sort((a, b) => val(b) - val(a)), top = Math.max(12, val(ids[0]))
  return <section className="card"><h2>Sets per muscle</h2><Seg opts={[['week', 'This week'], ['14', 'Last 14 days']]} val={rng} on={setRng} />
    {ids.filter((id) => val(id) > 0).map((id) => <button className="msrow" key={id} onClick={() => setSel(id)}><ExerciseMuscleThumb primary={id} size={40} /><span className="grow"><span className="row between"><span>{IDN[id]}</span><span className="mut num">{Math.round(val(id) * 10) / 10}</span></span><span className="bar" style={{ display: 'block' }}><i style={{ width: val(id) / top * 100 + '%', background: LEVEL_COLORS[st[id]?.level || 0] }} /></span></span></button>)}
    {!val(ids[0]) ? <p className="mut">No working sets in this period yet.</p> : ids.every((id) => val(id) > 0) ? null : <p className="mut small" style={{ marginTop: 10 }}>Not trained: {ids.filter((id) => !val(id)).map((id) => IDN[id]).join(', ')}.</p>}
    <p className="mut small">Secondary muscles count as half a set.</p>
    {sel && <MuscleSheet id={sel} stats={st} range={rng} onClose={() => setSel(null)} />}</section>
}

const DOMS = ['Gym', 'Mobility', 'Conditioning', 'Recovery Protocol']
// The stored records, corrected from the workouts themselves: best set by volume, without warm-ups, drop sets and unchecked weights
const recordsOf = (data) => { const best = {}, seen = new Set()
  data.workouts.forEach((w) => (w.exercises || []).forEach((e) => { const id = exId(e.name); seen.add(id); e.sets.filter(real).forEach((s) => { const v = n(s.volume), b = best[id]; if (v > 0 && (!b || v > b.v || (v === b.v && w.workout_date < b.p.achieved_at))) best[id] = { v, p: { exercise_name: e.name, best_weight_kg: n(s.weight), best_reps: n(s.reps), achieved_at: w.workout_date } } }) }))
  return [...Object.values(data.prs || {}).filter((p) => !seen.has(exId(p.exercise_name))), ...Object.values(best).map((b) => b.p)] }
const PRList = ({ prs }) => {
  const [all, setAll] = useState(false), l = Object.values(prs).sort((a, b) => String(b.achieved_at).localeCompare(String(a.achieved_at)))
  return l.length ? <section className="card"><h2>Personal records</h2>{l.slice(0, all ? 999 : 6).map((p) => <div key={p.exercise_name} className="row between pr-row"><ExName split name={p.exercise_name} className="grow" />
    <span style={{ textAlign: 'right' }}>{n(p.best_weight_kg)} kg × {n(p.best_reps)}<small className="mut" style={{ display: 'block' }}>{dayLabel(p.achieved_at)}</small></span></div>)}{l.length > 6 && <button className="dk" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${l.length}`}</button>}</section> : null
}

const GROUPS = { Chest: ['Chest'], Back: ['Lats', 'Upper Back', 'Lower Back', 'Traps'], Shoulders: ['Shoulders (Front)', 'Shoulders (Side)', 'Shoulders (Rear)'], Arms: ['Biceps', 'Triceps', 'Forearms'], Quads: ['Quadriceps'], Hamstrings: ['Hamstrings'], Glutes: ['Glutes'], Calves: ['Calves'], Core: ['Abdominals'] }
// Edits that were open during the update still hold "MM:SS" text
const secsOf = (d) => (typeof d === 'number' ? d : parseDur(d) || 0)
const parseDur = (t) => { const p = String(t).split(':').map(n); return Math.max(0, Math.round(p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60)) }

// Sets that can hold a record: no warm-ups, no drop sets, no weight that still waits for a check
const real = (s) => !s.warm && !s.drop && !s.unchecked
/* Working-set history for one exercise (warm-ups excluded) */
const hist = (data, name) => {
  const k = exId(name); let mw = 0, mv = 0, mh = 0, md = 0, any = false; const rm = {}
  data.workouts.forEach((w) => (w.exercises || []).filter((e) => exId(e.name) === k).forEach((e) => {
    any = true; let v = 0
    e.sets.filter(real).forEach((s) => { v += s.volume || 0; mw = Math.max(mw, n(s.weight)); mh = Math.max(mh, n(s.height)); md = Math.max(md, n(s.dist)); rm[n(s.weight)] = Math.max(rm[n(s.weight)] || 0, n(s.reps)) })
    mv = Math.max(mv, v) }))
  return { any, mw, mv, rm, mh, md }
}
/* Weight PR, reps PR (at the same load) and volume PR vs previous sessions. Working sets only. */
const detect = (data, e, bw) => {
  if (e.mode === 'height' || e.mode === 'broad') {
    const h = hist(data, e.name), ws = e.sets.filter((s) => s.done && real(s)); if (!h.any || !ws.length) return []
    const h1 = e.mode === 'height', top = Math.max(...ws.map((s) => n(h1 ? s.height : s.dist))), prior = h1 ? h.mh : h.md
    return top > prior ? [{ type: h1 ? 'HEIGHT PR' : 'DISTANCE PR', name: e.name, delta: top - prior, u: h1 ? 'cm' : 'm' }] : []
  }
  if (e.mode === 'timed' || e.mode === 'distance') return []
  const h = hist(data, e.name), ws = e.sets.filter((s) => s.done && real(s))
  if (!h.any || !ws.length) return []
  const out = [], top = Math.max(...ws.map((s) => n(s.weight)))
  if (top > h.mw) out.push({ type: 'WEIGHT PR', name: e.name, delta: top - h.mw, u: 'kg' })
  let best = 0; ws.forEach((s) => { const p = h.rm[n(s.weight)]; if (p !== undefined && n(s.reps) - p > best) best = n(s.reps) - p })
  if (best > 0) out.push({ type: 'REPS PR', name: e.name, delta: best, u: 'reps' })
  const v = ws.reduce((a, s) => a + setVol(e, s, bw), 0)
  if (v > h.mv) out.push({ type: 'VOLUME PR', name: e.name, delta: Math.round(v - h.mv), u: 'kg' })
  return out
}

function ExerciseHistory({ data, name }) {
  const [m, setM] = useState('Volume'), k = exId(name)
  const rows = [...data.workouts].reverse().map((w) => {
    const e = (w.exercises || []).find((x) => exId(x.name) === k), ws = e ? e.sets.filter((s) => !s.warm) : []
    if (!ws.length) return null
    const rs = ws.some(real) ? ws.filter(real) : ws
    return { d: w.workout_date.slice(5), Volume: Math.round(ws.reduce((a, s) => a + (s.volume || 0), 0)), 'Top weight': Math.max(...rs.map((s) => n(s.weight))),
      'Est. 1RM': e.mode === 'bodyweight' ? Math.max(...rs.map((s) => n(s.reps))) : Math.round(Math.max(...rs.map((s) => e1rm(n(s.weight), n(s.reps)))) * 10) / 10 }
  }).filter(Boolean)
  const dl = rows.length > 1 ? rows[rows.length - 1][m] - rows[rows.length - 2][m] : null
  return (<div className="hist">
    <Seg opts={['Volume', 'Top weight', 'Est. 1RM']} val={m} on={setM} />
    {rows.length ? <>
      <TrendChart data={rows} height={190} series={[{ key: m, name: m }]} />
      <p className="mut small">{m === 'Est. 1RM' ? 'Epley estimate; max reps for bodyweight' : m + ' (kg)'}{dl !== null ? ` | vs previous ${dl > 0 ? '+' : ''}${Math.round(dl * 10) / 10}` : ''}</p>
      {[...rows].reverse().slice(0, 6).map((r, i) => <div className="row between pr-row small" key={i} style={{ minHeight: 44 }}><span className="mut">{new Date(today().slice(0, 4) + '-' + r.d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><span className="num">{Math.round(r.Volume).toLocaleString('en')} kg{r['Top weight'] ? ` · top ${r['Top weight']} · 1RM ${r['Est. 1RM']}` : ''}</span></div>)}
    </> : <p className="mut small">No history yet for this exercise.</p>}
  </div>)
}

const MedalList = ({ medals }) => medals.map((m, i) => <div className="mdl" key={i}><Ico n="medal" /><span className="grow"><b>{m.type.replace(' PR', '').toLowerCase().replace(/^./, (c) => c.toUpperCase())} record</b><small>{m.name}</small></span><em className="num">+{Math.round(m.delta * 10) / 10} {m.u}</em></div>)

const Records = ({ medals, more, children }) => (medals.length ? <section className="card"><h2>{more ? 'Other records' : medals.length === 1 ? '1 personal record' : `${medals.length} personal records`}</h2><MedalList medals={medals} />{children}</section> : null)
// Sets that beat everything before them
const PrHits = ({ hits }) => (hits.length ? <section className="card prs"><div className="row between"><h2>PRs hit</h2><Status c="optimal">{hits.length}</Status></div>{hits.map((h, i) => <div className="mdl" key={i}><span className="grow"><b>{h.name}</b><small className="num">{setText(h.weight, h.reps, h.plus)}{h.kinds.includes('weight') ? ' · Weight PR' : h.kinds.includes('reps') ? ' · Rep PR' : ''}</small></span><em className="num">{h.e1rm ? <><small>e1RM</small> {Math.round(h.e1rm * 10) / 10} kg</> : 'PR'}</em></div>)}</section> : null)

// Shown right after saving
function TemplateUpdate({ d, onPick }) {
  const [all, setAll] = useState(false), [did, setDid] = useState(''), pick = (k) => { setDid(k); onPick(k) }
  const [anyway, setAnyway] = useState(false)
  if (d.override && !anyway && !did) return <section className="card"><h2>Template unchanged</h2><p className="small amber" style={{ margin: 0 }}>Override session — template update skipped by default</p>{d.lines.length > 0 && <button className="ghostbtn" onClick={() => setAnyway(true)}>Update anyway</button>}</section>
  if (did) return did === 'keep' ? null : <section className="card"><p className="small">{d.t.name} updated.</p></section>
  return <section className="card"><h2>Update template?</h2>{d.override && <p className="small amber">Override session. Today's reduced sets and weights would replace {d.t.name}.</p>}<p className="mut small">This workout differs from {d.t.name}.</p>
    <ul className="diff">{d.lines.slice(0, all ? 99 : 4).map((l, i) => <li key={i}>{l}</li>)}</ul>{d.lines.length > 4 && !all && <button className="ghostbtn" onClick={() => setAll(true)}>Show {d.lines.length - 4} more</button>}
    <button className="dk" onClick={() => pick('keep')}>Keep Original</button><button className="dk wide2" disabled={!d.numbers} onClick={() => pick('numbers')}>Update Numbers Only</button><button className="dk wide2" onClick={() => pick('all')}>Update Structure & Numbers</button></section>
}
function Summary({ w, data, queue, onDone, diff, onTemplate }) {
  const hits = useMemo(() => hitList({ ...data, workouts: data.workouts.filter((x) => x.id !== w.id) }, (w.exercises || []).map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: true })) }))), [w]) // compared with everything but this workout
  const levels = {}, sets = (w.exercises || []).reduce((a, e) => a + e.sets.filter((x) => !x.warm).length, 0)
  ;(w.exercises || []).forEach((e) => { if (!e.sets.some((x) => !x.warm)) return; (e.secondary || []).forEach((m) => { const id = toId(m); if (id && !levels[id]) levels[id] = 2 }) })
  ;(w.exercises || []).forEach((e) => { const id = toId(e.muscle); if (id && e.sets.some((x) => !x.warm)) levels[id] = 3 })
  const waiting = queue.items.some((q) => q.key === 'workout:' + w.id)
  return (<>
    <p className="mut" style={{ margin: '18px 0 2px' }}>Workout complete</p><h1 style={{ padding: 0 }}>{w.title}</h1>
    <section className="card"><div className="hero"><div><span>Duration</span><b>{clock(w.duration_seconds)}</b></div><div><span>Volume</span><b>{Math.round(wVol(w)).toLocaleString('en')} kg</b></div><div><span>Sets</span><b>{sets}</b></div></div>
      <p className={'small syncline' + (waiting ? ' wait' : '')}><i />{!isCloud ? 'Saved on this phone' : !waiting ? 'Synced' : queue.busy ? 'Syncing...' : queue.unsaved.length ? 'Not saved on this phone. Keep the app open until it syncs.' : 'Saved on this phone. It will sync when you are back online.'}</p></section>
    {diff && <TemplateUpdate d={diff} onPick={onTemplate} />}
    <PrHits hits={hits} />
    <Records medals={otherMedals(w.medals, hits)} more={hits.length > 0} />
    {Object.keys(levels).length > 0 && <section className="card wbc"><h2>Muscles worked</h2><BodyPair levels={levels} />
      <div className="legend" style={{ justifyContent: 'center', margin: '6px 0 12px' }}><span><u style={{ background: LEVEL_COLORS[3] }} />Primary</span><span><u style={{ background: LEVEL_COLORS[2] }} />Secondary</span></div><MuscleSplit exs={w.exercises} media={data.muscleMedia} /></section>}
    {Object.entries(w.conditioning || {}).map(([k, v]) => <section className="card row between" key={k}><b>{COND[k]?.label}</b><span className="mut num">{COND[k]?.metric} {COND[k]?.val(v)}</span></section>)}
    <div className="dock"><button className="addx" style={{ margin: 0 }} onClick={onDone}>Done</button></div>
  </>)
}
// Unconfirmed weights, listed before saving. They are saved as typed, but stay out of records and targets.
const WeightCheck = ({ s, setS, data }) => { const l = s.exercises.flatMap((e) => hitsOf(data, e).map((h, i) => (h?.check ? { e, i, kg: h.weight } : null)).filter(Boolean)); if (!l.length) return null
  const ok = (x) => setS({ ...s, exercises: s.exercises.map((e) => (e.id === x.e.id ? { ...e, sets: e.sets.map((r, j) => (j === x.i ? { ...r, weightOk: x.kg } : r)) } : e)) })
  return <section className="card"><h2>Check weight</h2><p className="mut small">Far above your best so far. Not used for records or targets until you confirm. To correct one, go back to the session.</p>{l.map((x) => <div className="mdl" key={x.e.id + x.i}><span className="grow"><b>{x.e.name}</b><small className="num">{x.kg} kg × {n(x.e.sets[x.i].reps)}</small></span><button className="slim" onClick={() => ok(x)}>Confirm</button></div>)}</section> }
function Review({ s, setS, data, hits, medals, prevMedals, dur, setDur, onSave, onBack }) {
  const vol = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done && !x.warm).reduce((b, x) => b + setVol(e, x, eff(data)), 0), 0)
  const mv = (i, d) => { const a = [...s.exercises], j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; setS({ ...s, exercises: a }) }
  const wsets = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done && !x.warm).length, 0)
  const { banner } = useContext(ExCtx)
  return (<>{banner}
    <h1>Workout review</h1>
    <section className="card"><div className="hero"><DurationInput hero secs={dur} onChange={setDur} /><div><span>Volume</span><b>{Math.round(vol).toLocaleString('en')} kg</b></div><div><span>Sets</span><b>{wsets}</b></div></div><p className="mut small" style={{ margin: '10px 0 0' }}>Tap the duration to correct it.</p></section>
    <PrHits hits={hits} />
    <Records medals={otherMedals(medals, hits)} more={hits.length > 0}>{prevMedals > 0 && <p className="mut small" style={{ margin: '8px 0 0' }}>{prevMedals} in your previous workout</p>}</Records>
    <WeightCheck s={s} setS={setS} data={data} />
    <section className="card slimcard"><SkipSwitch on={s.skipProgression} set={(v) => setS({ ...s, skipProgression: v })} /></section>
    <section className="card"><h2>Session RPE</h2><p className="mut small">How hard was the whole session? 1 is easy, 10 is maximal.</p>
      <div className="rpe">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <button key={v} className={'chip' + (n(s.rpe) === v ? ' on' : '')} onClick={() => setS({ ...s, rpe: String(v) })}>{v}</button>)}</div>
      <p className="mut small num">{n(s.rpe) ? `Training load ${Math.round(dur / 60 * n(s.rpe))} (minutes x sRPE)` : 'Not set: load will be estimated from duration.'}</p>
      <label className="f" style={{ margin: 0 }}><span>Notes</span><textarea rows="2" placeholder="How did it feel?" value={s.notes} onChange={(e) => setS({ ...s, notes: e.target.value })} /></label></section>
    <section className="card"><h2>Exercise order</h2>
      {s.exercises.map((e, i) => <div className={'row between pr-row' + (e.sets.some((x) => x.done) ? '' : ' off')} key={e.id}><span className="grow"><Name name={e.name || 'Unnamed'} /><small className="mut">{((c) => (c ? `${c} set${c === 1 ? '' : 's'}` : 'Not saved: no ticked sets'))(e.sets.filter((x) => x.done).length)}</small></span><span className="row gap" style={{ margin: 0 }}>
        <button className="ghostbtn" onClick={() => mv(i, -1)}>Up</button><button className="ghostbtn" onClick={() => mv(i, 1)}>Down</button>
        <button className="ghostbtn" onClick={() => setS({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) })}>Remove</button></span></div>)}
      <p className="mut small">To add sets or swap an exercise, go back to the session.</p></section>
    <section className="card"><h2>Muscle split</h2><MuscleSplit exs={s.exercises} bw={eff(data)} media={data.muscleMedia} /></section>
    {s.exercises.some((e) => e.mode === 'bodyweight' && e.sets.some((x) => x.done && !x.warm)) && <p className="mut small">Bodyweight exercises count {eff(data) ? `body weight (${eff(data)} kg) plus added load` : 'added load only'} in volume. Weight and reps PRs use added load only.</p>}
    <div className="dock"><button className="btn" onClick={onBack}>Back</button><button className="btn pri grow" onClick={onSave}>Save & Sync Workout</button></div>
  </>)
}

function Templates({ data, start, onEdit, onNew, onDup, onDelete, onDays, onImport, rec, plan }) {
  const [dom, setDom] = useState('Gym'), [day, setDay] = useState('All'), [del, setDel] = useState(null), [open, setOpen] = useState(null)
  if (dom === 'Recovery Protocol') return <><Seg opts={DOMS} val={dom} on={setDom} /><RecoveryTemplates api={rec} /></>
  const list = data.templates.filter((t) => domOf(t) === dom && (day === 'All' || t.days.includes(day) || open?.id === t.id)), at = (t) => (open?.id === t.id ? open.days : t.days), first = (t) => at(t)[0] ?? 9 // a card keeps its place while its weekdays are being changed
  // Every template is listed once, with all its weekdays on the card
  const groups = day === 'All' ? [['Scheduled', list.filter((t) => at(t).length).sort((a, b) => first(a) - first(b))], ['Unscheduled', list.filter((t) => !at(t).length)]] : [[DAYS[day], list]]
  const doneIds = new Set([...plan.items.map((i) => i.workout && i.templateId), ...plan.extra.map((w) => w.templateId)])
  return (<>
    <Seg opts={DOMS} val={dom} on={setDom} />
    {dom === 'Conditioning' && <GarminImport onImport={onImport} />}
    <div className="days">{['All', 0, 1, 2, 3, 4, 5, 6].map((d) => <button key={d} className={'chip' + (day === d ? ' on' : '')} onClick={() => setDay(d)}>{d === 'All' ? 'All' : DAYS[d].slice(0, 3)}</button>)}</div>
    <button className="btn pri wide" onClick={() => onNew(dom, day)}>New {dom.toLowerCase()} template</button>
    {!list.length && <p className="mut" style={{ marginTop: 14 }}>No {dom.toLowerCase()} templates{day === 'All' ? '' : ' for ' + DAYS[day]}.</p>}
    {groups.filter(([, l]) => l.length).map(([g, l]) => <div key={g}><h3 className="grp">{g}</h3>{l.map((t) => <section className="card tplcard" key={t.id}>
      <div className="row between"><h2 className="tt">{t.name}</h2>{doneIds.has(t.id) ? <Status c="optimal">Done today</Status> : <span className="mut small">{t.session_type}</span>}</div><p className="mut">{tplSub(t)}</p>
      <button className="daysbtn" aria-expanded={open?.id === t.id} aria-label={`Weekdays: ${daysText(t.days)}. Change`} onClick={() => setOpen(open?.id === t.id ? null : { id: t.id, days: t.days })}><Ico n="calendar" s={18} /><b className={t.days.length ? '' : 'mut'}>{daysText(t.days)}</b><Ico n="down" s={16} /></button>
      {open?.id === t.id && <DayChips days={t.days} on={(days) => onDays(t.id, days)} />}
      <div className="row gap"><button className="btn pri grow" onClick={() => start(t)}>Start</button><button className="btn" onClick={() => onEdit(t)}>Edit</button><button className="btn" onClick={() => onDup(t)}>Copy</button>
        <button className="btn" onClick={() => (del === t.id ? (onDelete(t.id), setDel(null)) : setDel(t.id))}>{del === t.id ? 'Confirm' : 'Delete'}</button></div></section>)}</div>)}
  </>)
}
const DayChips = ({ days, on }) => <div className="chips daychips">{DAYS.map((d, i) => <button key={d} className={'chip' + (days.includes(i) ? ' on' : '')} aria-pressed={days.includes(i)} onClick={() => on(normDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i]))}>{d.slice(0, 3)}</button>)}</div>

const PAL = ['var(--accent-telemetry)', 'var(--set-drop)', 'var(--zone-optimal)', 'var(--zone-moderate)', 'var(--cat-pink)', 'var(--cat-teal)', 'var(--text-secondary)', 'var(--cat-rose)', 'var(--cat-ice)']
const dlFile = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove() }
const dayStr = (off) => shiftDay(today(), -off)
const pct = (c, p) => (p ? Math.round((c - p) / p * 100) : null)
const Delta = ({ v, suffix = '%' }) => v === null ? <span className="mut small">no prior data</span> : <span className={'delta ' + (v >= 0 ? 'up' : 'dn')}>{v > 0 ? '+' : ''}{v}{suffix}</span>

function Rolling({ data }) {
  const a = dayStr(28), b = dayStr(56)
  const cur = data.workouts.filter((w) => w.workout_date > a), prv = data.workouts.filter((w) => w.workout_date > b && w.workout_date <= a)
  const sum = (l, f) => l.reduce((x, w) => x + f(w), 0), med = (w) => (w.medals || []).length || w.pr_count || 0, mob = (w) => n(w.mobility?.duration_min) + n(w.sauna?.duration_min)
  const row = (l) => <div className="hero">{l.map(([t, c, p, u]) => <div key={t}><span>{t}</span><b>{Math.round(c).toLocaleString('en')}{u && <small className="mut" style={{ fontSize: 13, fontWeight: 400, letterSpacing: 0 }}> {u}</small>}</b><Delta v={u || t === 'Volume' ? pct(c, p) : c - p} suffix={u || t === 'Volume' ? '%' : ''} /></div>)}</div>
  return (<section className="card"><h2>Last 4 weeks</h2>
    {row([['Volume', sum(cur, wVol), sum(prv, wVol), 'kg'], ['Sessions', cur.length, prv.length], ['Records', sum(cur, med), sum(prv, med)]])}
    <div className="sect"><div className="grid"><div><span className="micro">Conditioning</span><b className="kpi">{Math.round(sum(cur, condMin))} <small className="mut" style={{ fontSize: 13, fontWeight: 400 }}>min</small></b></div><div><span className="micro">Recovery</span><b className="kpi">{Math.round(sum(cur, mob))} <small className="mut" style={{ fontSize: 13, fontWeight: 400 }}>min</small></b></div></div></div>
    <p className="mut small" style={{ marginTop: 12 }}>Compared with the 4 weeks before.</p></section>)
}

function Muscles({ data }) {
  const [sel, setSel] = useState(null), keys = Object.keys(GROUPS), groupOf = (m) => keys.find((g) => GROUPS[g].includes(canon(m)))
  const weeks = Array.from({ length: 8 }, (_, i) => weekStart(dayStr(7 * (7 - i))))
  const rows = weeks.map((wk) => ({ d: wk.slice(5), ...Object.fromEntries(keys.map((g) => [g, 0])) }))
  data.workouts.forEach((w) => { const i = weeks.indexOf(weekStart(w.workout_date)); if (i < 0) return
    ;(w.exercises || []).forEach((e) => { const g = groupOf(e.muscle); if (g) rows[i][g] += e.sets.filter((s) => !s.warm).reduce((a, s) => a + (s.volume || 0), 0) }) })
  const tot = keys.map((g) => [g, rows.slice(4).reduce((a, r) => a + r[g], 0), rows.slice(0, 4).reduce((a, r) => a + r[g], 0)]).filter(([, c, p]) => c || p).sort((a, b) => b[1] - a[1])
  const on = sel || tot.slice(0, 3).map(([g]) => g), all = tot.reduce((a, [, c]) => a + c, 0) || 1
  if (!tot.length) return <p className="mut">Log a few gym sessions to see muscle group trends.</p>
  return (<>
    <section className="card">
      <div className="chips">{tot.map(([g]) => <button key={g} className={'chip' + (on.includes(g) ? ' on' : '')} onClick={() => setSel(on.includes(g) ? on.filter((x) => x !== g) : [...on, g])}>{g}</button>)}</div>
      <TrendChart data={rows} height={230} unit=" kg" series={on.map((g) => ({ key: g, name: g, color: PAL[keys.indexOf(g)] }))} />
      <div className="legend" style={{ margin: '10px 0' }}>{on.map((g) => <span key={g}><u style={{ background: PAL[keys.indexOf(g)] }} />{g}</span>)}</div>
      <p className="mut small">Weekly working volume (kg), last 8 weeks. Warm-ups excluded.</p></section>
    <section className="card"><p className="mut small">Last 4 weeks by muscle group</p>
      {tot.map(([g, c, p]) => <div className="row between pr-row" key={g}><span>{g}</span><span className="mut">{Math.round(c).toLocaleString()} kg, {Math.round(c / all * 100)}% <Delta v={pct(c, p)} /></span></div>)}</section>
  </>)
}

function Progress({ data }) {
  const m = {}
  ;[...data.workouts].reverse().forEach((w) => (w.exercises || []).forEach((e) => { const ws = e.sets.filter((s) => !s.warm); if (!ws.length) return
    const k = exId(e.name); (m[k] = m[k] || { name: e.name, rows: [] }).rows.push({ vol: ws.reduce((a, s) => a + (s.volume || 0), 0),
      e1: e.mode === 'bodyweight' ? Math.max(...ws.map((s) => n(s.reps))) : Math.max(...ws.map((s) => e1rm(n(s.weight), n(s.reps)))) }) }))
  const list = Object.values(m).filter((x) => x.rows.length > 1).map((x) => { const r = x.rows.slice(-6), g = r[0].e1 ? (r[r.length - 1].e1 - r[0].e1) / r[0].e1 * 100 : 0
    let st = 0; for (let i = x.rows.length - 1; i > 0 && x.rows[i].vol > x.rows[i - 1].vol; i--) st++; return { name: x.name, c: x.rows.length, g, st } }).sort((a, b) => b.g - a.g)
  return (<section className="card"><p className="mut small">Estimated 1RM change over the last 6 sessions (max reps for bodyweight). Streak: consecutive sessions with more volume than the one before.</p>
    {list.length ? list.map((x) => <div className="row between pr-row" key={x.name}><span>{x.name}<br /><span className="mut small">{x.c} sessions</span></span>
      <span className="num"><span className={x.g >= 0 ? 'up' : 'dn'}>{x.g > 0 ? '+' : ''}{Math.round(x.g * 10) / 10}%</span><span className="mut small"> | {x.st ? x.st + ' session streak' : 'no streak'}</span></span></div>)
      : <p className="mut">Each exercise needs two sessions to show progress.</p>}</section>)
}

// Approximate space used on this phone. Anything unusually large is listed by name.
function StorageCard() {
  const [f] = useState(footprint), big = f.keys.filter((k) => k.mb >= (k.key === 'workout-os-v1' ? 2 : 0.25)), row = (x, sub) => <div className="row between small num" key={(sub ? 's:' : '') + x.key} style={{ padding: '4px 0', paddingLeft: sub ? 14 : 0 }}><span className={sub ? 'mut' : ''}>{x.key}</span><span className="mut">{x.mb} MB</span></div>
  return <section className="card"><h2>Storage</h2><p className="mut small num">About {f.total} MB of roughly {LIMIT_MB} MB used on this phone.</p>
    {big.length ? <>{big.map((k) => <div key={k.key}>{row(k)}{k.key === 'workout-os-v1' && f.parts.map((x) => row(x, true))}</div>)}</> : <p className="mut small">No unusually large items.</p>}</section>
}
// What a backup import did, section by section
function RestoreReport({ report, onClose }) {
  const seen = report.filter((r) => !r.absent), absent = report.filter((r) => r.absent)
  return <Sheet title="Restore complete" onClose={onClose}>{seen.map((r) => <div className="row between pr-row small" key={r.name}><span>{r.name}</span><span className="num" style={{ textAlign: 'right' }}><b className={r.added ? 'up' : 'mut'}>{r.added} added</b>{r.extra && r.extra !== 'entries' ? `, ${r.extra}` : ''}{r.kept ? <span className="mut">, {r.kept} already here</span> : ''}{r.invalid ? <span className="amber">, {r.invalid} skipped as invalid</span> : ''}</span></div>)}
    {absent.length > 0 && <p className="mut small" style={{ marginTop: 12 }}>Not in this file: {absent.map((r) => r.name.toLowerCase()).join(', ')}.</p>}<button className="addx" style={{ marginTop: 14 }} onClick={onClose}>Done</button></Sheet>
}
function Profile({ garmin, sec, setSec, data, name, onSave, say, onImport, onMedia, queue, status, onRestore, onExport }) {
  const [p, setP] = useState({ ...data.profile, name }), lb = (data.profile?.units || 'kg') === 'lb', [prefs, setPrefs] = usePrefs(), [reset, setReset] = useState(false)
  const [wt, setWt] = useState(String(lb ? Math.round(n(p.weight_kg) * 22.046) / 10 : p.weight_kg ?? ''))
  const bmi = n(p.weight_kg) && n(p.height_cm) ? Math.round(n(p.weight_kg) / ((n(p.height_cm) / 100) ** 2) * 10) / 10 : null
  const F = (k, label, max, decimal = false) => <label className="f"><span>{label}</span><NumericInput decimal={decimal} max={max} value={p[k]} onChange={(v) => setP({ ...p, [k]: v })} /></label>
  const units = (u) => { onSave({ ...data.profile, name, units: u }); setP({ ...p, units: u }); setWt(String(u === 'lb' ? Math.round(n(p.weight_kg) * 22.046) / 10 : p.weight_kg ?? '')) }
  const csv = () => { const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"', L = ['date,workout,exercise,muscle,set_type,weight_kg,reps,seconds,distance_m,volume,pr']
    data.workouts.forEach((w) => (w.exercises || []).forEach((e) => e.sets.forEach((s) => L.push([w.workout_date, w.title || w.session_type, e.name, e.muscle, s.warm ? 'warmup' : s.drop ? 'drop' : s.type === 'failure' ? 'failure' : 'working', s.weight, s.reps, s.sec, s.dist, s.volume, s.is_pr ? 1 : 0].map(q).join(',')))))
    dlFile(`workout-os-sets-${today()}.csv`, L.join('\n'), 'text/csv'); say('Set list created.') }
  const pick = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { onRestore(JSON.parse(await f.text())) } catch { say('That file is not a Workout OS backup.', 'err') } }
  const erase = () => { try { Object.keys(localStorage).filter((k) => (k.startsWith('wos-') && k !== 'wos-cloud') || k === 'workout-os-v1').forEach((k) => localStorage.removeItem(k)) } catch { /* ignore */ } window.location.reload() }
  return (<>
    <Seg opts={['Body', 'Integrations', 'Appearance', 'Backup']} val={sec} on={setSec} />
    {sec === 'Body' && <section className="card">
      <label className="f"><span>Name</span><input value={p.name || ''} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
      <div className="grid"><label className="f"><span>Body weight ({lb ? 'lb' : 'kg'})</span><NumericInput max={lb ? 1100 : 500} value={wt} onChange={(v) => { setWt(v); setP({ ...p, weight_kg: lb && v !== '' ? Math.round(n(v) / 2.2046 * 10) / 10 : v }) }} /></label>{F('height_cm', 'Height (cm)', 300, true)}</div>
      <div className="grid">{F('resting_hr', 'Usual resting HR', 250)}{F('step_target', 'Daily step target', 200000)}</div>
      {bmi && <p className="mut small">BMI {bmi}</p>}
      <Switch label="Count body weight in volume" note="For pull-ups, dips and similar. Weight and reps records always use added load only." on={p.bw_in_volume !== false} set={(v) => setP({ ...p, bw_in_volume: v })} />
      <button className="addx" onClick={() => onSave({ ...data.profile, ...p })}>Save</button></section>}
    {sec === 'Integrations' && <>
      <section className="card"><div className="row between"><h2 style={{ margin: 0 }}>Supabase</h2><span className={'status ' + (queue.items.length ? 'mod' : status === 'cloud' ? 'opt' : '')}><i />{!isCloud ? 'Not connected' : queue.items.length ? queue.items.length + ' waiting' : status === 'cloud' ? 'Synced' : 'Offline'}</span></div>
        <p className="mut small" style={{ marginTop: 8 }}>{!isCloud ? 'Everything is saved on this phone only. Enter your project below to sync.' : 'Everything is saved on this phone first, then synced.'}</p>
        {queue.items.length > 0 && <button className="dk" disabled={queue.busy} onClick={() => flushQueue()}>{queue.busy ? 'Syncing...' : 'Sync now'}</button>}
        <Connection waiting={queue.items.length} say={say} data={data} /></section>
      <GarminSettings g={garmin} cloud={isCloud} auto={prefs.garminAutoSync !== false} setAuto={(v) => setPrefs({ garminAutoSync: v })} />
      <Integrations say={say} garmin={!!garmin.last} /><GarminImport onImport={onImport} /></>}
    {sec === 'Appearance' && <>
      <section className="card"><Switch label="Keep screen on" note="During a workout." on={prefs.wake} set={(v) => setPrefs({ wake: v })} />
        <Switch label="Rest timer sound" note="Plays at zero while the app is open. The iPhone silent switch mutes it." on={prefs.sound} set={(v) => { setPrefs({ sound: v }); if (v) { unlockAudio(); setTimeout(beep, 120) } }} />
        <div className="switch" style={{ flexWrap: 'wrap' }}><span className="grow">Body weight unit<small>Workouts stay in kilograms.</small></span><div style={{ width: 130, flex: 'none' }} className="seg-in"><Seg opts={['kg', 'lb']} val={lb ? 'lb' : 'kg'} on={units} /></div></div></section>
      <MuscleMedia data={data} onMedia={onMedia} /></>}
    {sec === 'Backup' && <>
      <section className="card"><h2>Export</h2><p className="mut small">The backup holds everything in the app: workouts, records, templates, custom exercises, weekly plan, today's changes, recovery, check-ins, Garmin data, training block, progression rules, rest times and settings.</p><button className="addx" onClick={onExport}>Export JSON backup</button><button className="dk" onClick={csv}>Export sets as CSV</button></section>
      <section className="card"><h2>Import</h2><p className="mut small">Adds whatever is missing. Nothing already in the app is changed or deleted. Older backup files work too.</p><label className="btn">Choose backup file<input type="file" accept=".json,application/json" hidden onChange={pick} /></label></section>
      <StorageCard />
      <section className="card"><h2>Reset this phone</h2><p className="mut small">{isCloud ? 'Clears the copy on this phone and loads your data from Supabase again.' : 'Permanently deletes everything. There is no cloud copy.'}</p><button className="dk red" onClick={() => setReset(true)}>Reset...</button></section></>}
    <p className="mut small center" style={{ padding: '4px 12px' }}>Workout OS {VERSION}<br />3D anatomy adapted from <a style={{ color: 'inherit' }} href="https://lifesciencedb.jp/bp3d/" target="_blank" rel="noreferrer">BodyParts3D</a>, © The Database Center for Life Science, licensed under <a style={{ color: 'inherit' }} href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noreferrer">CC BY-SA 2.1 Japan</a>.</p>
    {reset && <Sheet title="Reset this phone?" onClose={() => setReset(false)}>
      <p className="mut">{!isCloud ? 'All workouts, templates and settings will be deleted for good. Export a backup first.' : queue.items.length ? `${queue.items.length} change${queue.items.length === 1 ? ' has' : 's have'} not synced yet and will be lost. Sync first.` : 'Your Supabase data is not touched. App settings on this phone return to their defaults.'}</p>
      {isCloud && queue.items.length > 0 ? <button className="addx" onClick={() => { flushQueue(); setReset(false) }}>Sync now</button> : <button className="addx" onClick={() => { onExport(); setReset(false) }}>Export backup first</button>}
      <button className="dk red wide2" onClick={erase}>{isCloud ? 'Reset' : 'Delete everything'}</button></Sheet>}
  </>)
}

/* ---------- v4 ---------- */
const TAB_ICON = { Today: 'home', Templates: 'workout', Calendar: 'calendar', Stats: 'stats', Profile: 'profile' }
const TABS = ['Today', 'Templates', 'Calendar', 'Stats', 'Profile'], LBL = { Today: 'Home', Templates: 'Workout', Calendar: 'Calendar', Stats: 'Stats', Profile: 'Profile' }
// Muscle rows. Uploaded muscle images are used only when switched on in Profile > Appearance.
const MuscleAvatar = ({ m, media, size = 44 }) => { const c = canon(m), img = getPrefs().media && media?.[c]
  return img ? <img className="athumb" src={img} width={size} height={size} alt="" /> : <ExerciseMuscleThumb primary={toId(c)} size={size} /> }
const ExThumb = ({ e, media, size = 44 }) => (getPrefs().media && media?.[canon(e.muscle)] ? <MuscleAvatar m={e.muscle} media={media} size={size} /> : <ExerciseMuscleThumb primary={toId(e.muscle)} secondary={(e.secondary || []).map(toId)} size={size} />)
const dayLabel = (d) => { if (!d) return ''; const x = new Date(d + 'T00:00'); return x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(x.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }
const AniBar = ({ p }) => { const [w, setW] = useState(0); useEffect(() => { const t = setTimeout(() => setW(p), 40); return () => clearTimeout(t) }, [p]); return <div className="bar"><i style={{ width: w + '%' }} /></div> }
const readiness = (d) => d && d.sleep_hours != null && d.sleep_hours !== '' && d.energy_score && d.soreness_score ? Math.round(Math.min(1, n(d.sleep_hours) / 8) * 40 + n(d.energy_score) / 5 * 35 + (6 - n(d.soreness_score)) / 5 * 25) : null
const splitOf = (exs, bw = 0) => { const m = {}
  ;(exs || []).forEach((e) => { const sets = e.sets.filter((s) => !s.warm && s.done !== false), v = sets.reduce((a, s) => a + (s.volume ?? setVol(e, s, bw)), 0)
    ;[[e.muscle, 1], ...(e.secondary || []).map((x) => [x, 0.5])].forEach(([k, f]) => { if (!k) return; const c = canon(k), o = (m[c] = m[c] || { m: c, vol: 0, sets: 0 }); o.vol += v * f; o.sets += sets.length * f }) })
  const l = Object.values(m).filter((x) => x.sets), t = l.reduce((a, x) => a + x.vol, 0) || 1; return l.map((x) => ({ ...x, pct: Math.round(x.vol / t * 100) })).sort((a, b) => b.vol - a.vol) }
const MuscleSplit = ({ exs, bw, media }) => { const l = splitOf(exs, bw)
  return l.length ? l.map((x) => <div className="msrow" key={x.m}><MuscleAvatar m={x.m} media={media} size={30} /><div className="grow"><div className="row between"><span>{x.m}</span><span className="num mut small">{x.pct}% · {Math.round(x.sets * 10) / 10} set{x.sets === 1 ? '' : 's'} · {Math.round(x.vol).toLocaleString('en')} kg</span></div><AniBar p={x.pct} /></div></div>) : <p className="mut small">No completed working sets.</p> }

function MusclePicker({ ex, onChange, onClose, media }) {
  const [q, setQ] = useState(''), sec = ex.secondary || []
  return <Sheet title="Muscles" onClose={onClose}><input placeholder="Search muscles" value={q} onChange={(e) => setQ(e.target.value)} />
    <p className="mut small">Primary counts 100%, secondary 50%.</p>
    {MUSCLES.filter((m) => m.toLowerCase().includes(q.toLowerCase())).map((m) => <div className="row between pr-row" key={m}><span className="row" style={{ gap: 10 }}><MuscleAvatar m={m} media={media} size={30} />{m}</span>
      <span className="row" style={{ gap: 6 }}><button className={'tg w' + (canon(ex.muscle) === m ? ' on2' : '')} onClick={() => onChange({ muscle: m, secondary: sec.filter((x) => x !== m) })}>Primary</button>
        <button className={'tg w' + (sec.includes(m) ? ' on2' : '')} onClick={() => onChange({ secondary: sec.includes(m) ? sec.filter((x) => x !== m) : [...sec, m] })}>Secondary</button></span></div>)}
    <button className="btn pri wide" onClick={onClose}>Done</button></Sheet> }

function FeedCard({ w, media, sets }) {
  const [o, setO] = useState(false), rec = (w.medals || []).length || w.pr_count || 0, { manage } = useContext(ExCtx), load = [n(w.rpe) > 0 && 'RPE ' + w.rpe, n(w.session_load) > 0 && 'Load ' + w.session_load].filter(Boolean).join(' · ')
  return <section className="card feed"><div className="row between"><div className="grow"><b style={{ fontSize: 17 }}>{w.title || w.session_type}</b><ModeTag w={w} /><div className="mut small">{dayLabel(w.workout_date)}{w.quick?.slot ? ' · ' + w.quick.slot : ''}{load ? ' · ' + load : ''}</div></div><button className="iconbtn" style={{ margin: '-8px -10px -8px 0' }} aria-label="Workout options" onClick={() => manage(w)}><Ico n="dots" /></button></div>
    <div className="m3"><div><span>Time</span><b>{w.duration_seconds ? clock(w.duration_seconds) : '\u2014'}</b></div><div><span>Volume</span><b>{Math.round(wVol(w)).toLocaleString('en')} kg</b></div><div><span>Records</span><b className={rec ? 'up' : ''}>{rec}</b></div></div>
    {(w.exercises || []).map((e, i) => <div className={'fx' + (e.superset ? ' ssx' : '')} key={i}><ExThumb e={e} media={media} size={40} /><div className="grow" style={{ padding: sets ? '6px 0' : 0 }}><ExName split name={e.name} />{sets && <div className="mut small num">{e.sets.map((s) => (s.warm ? 'W ' : '') + setLine(e, s)).join(', ')}</div>}</div>{!sets && <span className="mut small num">{((c) => `${c} set${c === 1 ? '' : 's'}`)(e.sets.filter((s) => !s.warm).length)}</span>}</div>)}
    {Object.keys(w.conditioning || {}).map((k) => <div className="pr-row row between" key={k}><b>{COND[k]?.label || k}</b><span className="mut">{COND[k]?.val(w.conditioning[k]) ? `${COND[k].metric} ${COND[k].val(w.conditioning[k])}` : n(w.conditioning[k].duration_min) ? w.conditioning[k].duration_min + ' min' : ''}</span></div>)}
    {w.mobility && <div className="pr-row row between"><b>Mobility</b><span className="mut">{w.mobility.duration_min || '\u2014'} min</span></div>}{w.sauna && <div className="pr-row row between"><b>Sauna</b><span className="mut">{w.sauna.duration_min || '\u2014'} min{w.sauna.temp_c ? `, ${w.sauna.temp_c} °C` : ''}</span></div>}
    {w.notes && <p className="mut small" style={{ margin: '8px 0 0' }}>{w.notes}</p>}
    {(w.exercises || []).length > 0 && <button className="ghostbtn" onClick={() => setO(!o)}>{o ? 'Hide muscle split' : 'Muscle split'}</button>}{o && <MuscleSplit exs={w.exercises} media={media} />}</section>
}

// Readiness, steps, bodyweight and recovery habits for today (Stats > Daily)
function DailyPanel({ data, saveDaily }) {
  const td = today(), dd = data.daily?.[td] || {}, [sheet, setSheet] = useState(null), [f, setF] = useState({})
  const rd = dd.readiness_score ?? readiness(dd)
  const bws = Object.values(data.daily || {}).filter((r) => r.bodyweight_kg).sort((a, b) => a.date.localeCompare(b.date))
  const avg = (a, b) => { const l = bws.filter((r) => r.date > dayStr(a) && r.date <= dayStr(b)); return l.length ? l.reduce((x, r) => x + n(r.bodyweight_kg), 0) / l.length : null }
  const a1 = avg(7, 0), a0 = avg(14, 7), last = bws[bws.length - 1], trend = a1 != null && a0 != null ? Math.round((a1 - a0) * 10) / 10 : null
  const rc = dd.recovery_checks || {}, tgl = (k) => saveDaily({ recovery_checks: { ...rc, [k]: !rc[k] } })
  const bwPts = bws.slice(-30).map((r) => ({ d: r.date.slice(5), v: n(r.bodyweight_kg) }))
  return (<>
    <section className="card tele" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
      <button onClick={() => { setF({ sleep: dd.sleep_hours ?? '', energy: dd.energy_score ?? 3, sore: dd.soreness_score ?? 2, hr: dd.resting_hr ?? '' }); setSheet('checkin') }}><span className="lb">Readiness</span><TRing size={84} font={26} v={(rd || 0) / 100} color={rd == null ? undefined : rd >= 67 ? 'var(--zone-optimal)' : rd >= 34 ? 'var(--zone-moderate)' : 'var(--zone-peak)'}>{rd ?? '\u2014'}</TRing><em>{rd == null ? 'Check in' : 'Update check-in'}</em></button>
      <button onClick={() => { setF({ kg: last?.bodyweight_kg ?? data.bodyweight }); setSheet('weight') }}><span className="lb">Body weight</span><span style={{ height: 84, display: 'grid', placeItems: 'center' }}><b className="kpi" style={{ fontSize: 30 }}>{last ? n(last.bodyweight_kg) : '\u2014'}{last && <small className="mut" style={{ fontSize: 14, fontWeight: 400 }}> kg</small>}</b></span><em>{trend !== null ? `${trend > 0 ? '+' : ''}${trend} kg this week` : 'Weigh in'}</em></button></section>
    {bwPts.length > 1 && <section className="card"><h2>Body weight</h2><TrendChart data={bwPts} height={160} unit=" kg" series={[{ key: 'v', name: 'Body weight' }]} /></section>}
    <h3 className="grp">Recovery habits today</h3>
    <div className="chips">{['Mobility', 'Sauna', 'Hydration', 'Sleep target'].map((k) => <button key={k} className={'chip' + (rc[k] ? ' on' : '')} onClick={() => tgl(k)}>{k}</button>)}</div>
    {sheet === 'checkin' && <Sheet title="Daily check-in" onClose={() => setSheet(null)}><label className="f"><span>Sleep (hours)</span><NumericInput max={24} value={f.sleep} onChange={(sleep) => setF({ ...f, sleep })} /></label>
      <p className="mut small">Energy (1 low, 5 high)</p><Seg opts={['1', '2', '3', '4', '5']} val={String(f.energy)} on={(v) => setF({ ...f, energy: +v })} />
      <p className="mut small">Soreness (1 none, 5 severe)</p><Seg opts={['1', '2', '3', '4', '5']} val={String(f.sore)} on={(v) => setF({ ...f, sore: +v })} />
      <label className="f"><span>Resting HR (bpm, optional)</span><NumericInput decimal={false} max={250} value={f.hr} onChange={(hr) => setF({ ...f, hr })} /></label>
      <button className="btn pri wide" disabled={f.sleep === '' && !n(f.hr)} onClick={() => { saveDaily({ ...(f.sleep === '' ? {} : { sleep_hours: n(f.sleep), energy_score: f.energy, soreness_score: f.sore }), ...(n(f.hr) ? { resting_hr: Math.round(n(f.hr)) } : {}) }); setSheet(null) }}>Save check-in</button></Sheet>}
    {sheet === 'weight' && <Sheet title="Weigh-in" onClose={() => setSheet(null)}><label className="f"><span>Body weight (kg)</span><NumericInput max={500} value={f.kg} onChange={(kg) => setF({ ...f, kg })} /></label>
      <p className="mut small">New weigh-ins apply to future sessions only. Saved sessions keep their original volume.</p><button className="btn pri wide" disabled={!n(f.kg)} onClick={() => { saveDaily({ bodyweight_kg: n(f.kg) }); setSheet(null) }}>Save weight</button></Sheet>}
  </>)
}

// This week's sessions by type, with the 4-week load change
function WeekLoad({ data }) {
  const wk = data.workouts.filter((w) => w.workout_date >= weekStart(today())), cnt = { Strength: 0, 'Speed & Plyo': 0, 'Conditioning / Combat': 0, Recovery: 0 }
  wk.forEach((w) => { if ((w.exercises || []).length) cnt.Strength++; if (w.conditioning?.sprints || w.conditioning?.plyo) cnt['Speed & Plyo']++; cnt['Conditioning / Combat'] += ['swim', 'run', 'boxing'].filter((k) => w.conditioning?.[k]).length; cnt.Recovery += (w.mobility ? 1 : 0) + (w.sauna ? 1 : 0) + (w.session_type === 'Recovery' ? 1 : 0) })
  const COL = { Strength: 'var(--accent-telemetry)', 'Speed & Plyo': 'var(--set-drop)', 'Conditioning / Combat': 'var(--zone-optimal)', Recovery: 'var(--text-secondary)' }, tot = Object.values(cnt).reduce((a, b) => a + b, 0)
  const mins = (a, b) => data.workouts.filter((w) => w.workout_date > dayStr(a) && w.workout_date <= dayStr(b)).reduce((x, w) => x + loadOf(w), 0), ld = pct(mins(28, 0), mins(56, 28))
  return <section className="card"><div className="row between"><h2 style={{ margin: 0 }}>Sessions by type</h2>{ld !== null && <span className="mut small">4-week load <Delta v={ld} /></span>}</div>
      <div className="stack">{tot ? Object.entries(cnt).map(([k, v]) => v > 0 && <i key={k} style={{ flex: v, background: COL[k] }} />) : <i style={{ flex: 1, background: 'var(--ring-track)' }} />}</div>
      <div className="legend">{Object.entries(cnt).map(([k, v]) => <span key={k}><u style={{ background: COL[k] }} />{k} {v}</span>)}</div></section>
}

function WorkoutLog({ data }) {
  const [lim, setLim] = useState(20)
  return data.workouts.length ? <>{data.workouts.slice(0, lim).map((w) => <FeedCard key={w.id} w={w} media={data.muscleMedia} />)}
    {data.workouts.length > lim && <button className="dk wide2" onClick={() => setLim(lim + 20)}>Show more ({data.workouts.length - lim})</button>}</> : <p className="mut">Finished workouts appear here.</p>
}

// ACWR needs about 4 weeks of history. Until 3 weeks exist the ratio is inflated, so Home says so instead of warning.
const loadState = (ws) => { const v = acwrAt(ws, 0); if (v === null) return { v: null, t: 'No data', c: 'var(--text-secondary)' }
  const first = ws.reduce((a, w) => (w.workout_date < a ? w.workout_date : a), today())
  if (first > dayStr(21)) return { v, t: 'Building', c: 'var(--text-secondary)' }
  return { v, t: v < 0.8 ? 'Low' : v <= 1.3 ? 'Optimal' : 'High', c: zoneOf(v).c } }

// Only a settled ratio leads to advice. In the first 3 weeks it always reads high.
const acwrTip = (ws) => { const l = loadState(ws); return l.t === 'Building' ? 0 : l.v || 0 }
// Reasons shown before a workout. They never block anything.
const easyTips = (data) => { const v = acwrTip(data.workouts); return [v > 1.3 && `ACWR ${v.toFixed(2)}`, ...recoveryNotes(data.daily?.[today()])].filter(Boolean) }

function Home({ data, go, saveDaily, gapi, plan, planApi, running, garmin }) {
  const dd = data.daily?.[today()] || {}, [sheet, setSheet] = useState(null), [steps, setSteps] = useState(''), [selM, setSelM] = useState(null)
  const target = n(data.profile?.step_target) || 10000, wk = data.workouts.filter((w) => w.workout_date >= weekStart(today())), ls = loadState(data.workouts), { done, goal } = getWeekProgress(today(), data)
  const more = (tab, sub, label) => <button className="dk wide2" onClick={() => { setSheet(null); go(tab, sub) }}>{label}</button>
  return (<div className="home">
    <section className="card gtele"><TelemetryStrip day={dd} target={target} onOpen={() => { setSteps(dd.steps ?? ''); setSheet('steps') }} />
      <div className="gtrain"><button aria-label="Weekly workouts" onClick={() => setSheet('week')}><span className="lb">Weekly</span><b className="num">{goal ? `${done} / ${goal}` : done}</b></button>
        <button aria-label="Load ratio" onClick={() => setSheet('load')}><span className="lb"><i style={{ background: ls.c }} />ACWR</span><b className="num">{ls.v === null ? '\u2014' : ls.v.toFixed(2)}</b></button></div></section>
    <TodayPlan plan={plan} templates={data.templates} sub={tplSub} sum={workoutSum} api={planApi} running={running}><Goals row={gapi.row} recs={data.recoveryTemplates || []} api={gapi} /></TodayPlan>
    <GarminActivities list={data.garminActivities || []} g={garmin} />
    <WeeklyBodyCard stats={muscleWeek(data, 'week')} onSelect={setSelM} />
    {selM && <MuscleSheet id={selM} stats={muscleWeek(data, 'week')} range="week" onClose={() => setSelM(null)} />}
    {sheet === 'steps' && <TelemetrySheet day={dd} target={target} g={garmin} onClose={() => setSheet(null)}>
      {!garmin.last && <><p className="mut small" style={{ marginTop: 16 }}>Until the first Garmin sync you can enter steps yourself.</p><div className="row gap"><NumericInput decimal={false} max={200000} placeholder="Enter steps" aria-label="Steps today" value={steps} onChange={setSteps} /><button className="btn" disabled={steps === ''} onClick={() => { saveDaily({ steps: n(steps), source: 'manual' }); setSheet(null) }}>Save</button></div></>}
      {more('Stats', 'Load', 'Daily check-in and body weight')}</TelemetrySheet>}
    {sheet === 'week' && <Sheet title="This week" onClose={() => setSheet(null)}><WeekLoad data={data} />
      {wk.length ? wk.map((w) => <div className="row between pr-row" key={w.id}><span>{w.title || w.session_type}</span><span className="mut">{new Date(w.workout_date + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' })} · {w.duration_seconds ? Math.round(w.duration_seconds / 60) + ' min' : '\u2014'}</span></div>) : <p className="mut">No workouts yet this week.</p>}
      <p className="mut small">{goal ? `${done} done, ${goal} planned. ` : ''}Recovery sessions are listed but not counted.</p>
      {more('Stats', 'History', 'All workouts')}</Sheet>}
    {sheet === 'load' && <Sheet title="Training load" onClose={() => setSheet(null)}><AcwrFull data={data} /></Sheet>}
  </div>)
}

/* Garmin Connect exports: TCX, GPX, CSV -> Conditioning workouts */
const hms = (t) => String(t).split(':').reduce((a, x) => a * 60 + n(x), 0)
function parseGarmin(text, fname) {
  const out = [], low = fname.toLowerCase()
  if (low.endsWith('.csv')) {
    const split = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = '' } else c += ch } o.push(c); return o }
    const L = text.trim().split(/\r?\n/), h = split(L[0]).map((x) => x.trim().toLowerCase()), ix = (...k) => h.findIndex((x) => k.includes(x))
    const [it, id, idi, ic, ihr, imx, ith] = [ix('activity type'), ix('date'), ix('distance'), ix('calories'), ix('avg hr'), ix('max hr'), ix('time')]
    L.slice(1).forEach((l) => { const r = split(l); if (id < 0 || !r[id]) return; out.push({ sport: r[it] || '', date: dayOfStamp(r[id]), secs: ith >= 0 ? hms(r[ith]) : 0, dist: n(r[idi]) * 1000, cal: n(r[ic]), avg: n(r[ihr]), max: n(r[imx]) }) })
  } else {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), all = [...doc.getElementsByTagName('*')]
    if (low.endsWith('.tcx')) {
      const laps = [...doc.getElementsByTagName('Lap')], val = (el, tag) => n(el.getElementsByTagName(tag)[0]?.textContent), hv = (el, tag) => n(el.getElementsByTagName(tag)[0]?.getElementsByTagName('Value')[0]?.textContent)
      const secs = laps.reduce((a, l) => a + val(l, 'TotalTimeSeconds'), 0)
      out.push({ sport: doc.getElementsByTagName('Activity')[0]?.getAttribute('Sport') || '', date: dayOfStamp(laps[0]?.getAttribute('StartTime')), secs, dist: laps.reduce((a, l) => a + val(l, 'DistanceMeters'), 0), cal: laps.reduce((a, l) => a + val(l, 'Calories'), 0),
        avg: secs ? Math.round(laps.reduce((a, l) => a + hv(l, 'AverageHeartRateBpm') * val(l, 'TotalTimeSeconds'), 0) / secs) : 0, max: Math.max(0, ...laps.map((l) => hv(l, 'MaximumHeartRateBpm'))) })
    } else {
      const pts = [...doc.getElementsByTagName('trkpt')], hr = all.filter((e) => e.localName === 'hr').map((e) => n(e.textContent)), t = pts.map((p) => p.getElementsByTagName('time')[0]?.textContent).filter(Boolean)
      const rad = (x) => x * Math.PI / 180; let d = 0
      for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], la = rad(n(a.getAttribute('lat'))), lb = rad(n(b.getAttribute('lat'))), dl = rad(n(b.getAttribute('lon')) - n(a.getAttribute('lon')))
        d += 6371000 * Math.acos(Math.min(1, Math.sin(la) * Math.sin(lb) + Math.cos(la) * Math.cos(lb) * Math.cos(dl))) || 0 }
      out.push({ sport: all.find((e) => e.localName === 'type')?.textContent || '', date: dayOfStamp(t[0]), secs: t.length > 1 ? (new Date(t[t.length - 1]) - new Date(t[0])) / 1000 : 0, dist: d, cal: 0, avg: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : 0, max: Math.max(0, ...hr) })
    }
  }
  return out.filter((a) => a.secs || a.dist).map((a) => { const k = /swim/i.test(a.sport) ? 'swim' : /box|fight|martial/i.test(a.sport) ? 'boxing' : 'run', mn = Math.round(a.secs / 6) / 10
    const hrf = { avg_hr: a.avg || '', max_hr: a.max || '', calories: a.cal || '' }
    const c = k === 'swim' ? { distance_m: Math.round(a.dist), duration_min: mn, ...hrf } : k === 'boxing' ? { duration_min: mn, ...hrf } : { distance_km: Math.round(a.dist / 10) / 100, duration_min: mn, pace: a.dist ? (a.secs / 60 / (a.dist / 1000)).toFixed(2) : '', ...hrf }
    return { workout_date: a.date || today(), title: 'Garmin ' + (a.sport || 'activity'), session_type: 'Conditioning', duration_seconds: Math.round(a.secs), conditioning: { [k]: c }, notes: `Imported from Garmin (${fname}). Avg HR ${a.avg || '--'}, max HR ${a.max || '--'}, ${a.cal || '--'} kcal.` } })
}
function GarminImport({ onImport }) {
  const pick = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return
    try { onImport(parseGarmin(await f.text(), f.name)) } catch { onImport([], 'Could not read that file.') } }
  return <section className="card"><h2>Garmin import</h2><p className="mut small">Upload a Garmin Connect export (.tcx, .gpx or .csv). Each activity becomes a Conditioning workout. CSV distances are read as kilometres.</p>
    <label className="btn wide" style={{ display: 'grid', placeItems: 'center' }}>Choose file<input type="file" accept=".tcx,.gpx,.csv" hidden onChange={pick} /></label></section>
}

// Supabase address and key. Tested before saving, then the app reloads and the queue drains with the new address.
function Connection({ waiting, say, data }) {
  const [url, setUrl] = useState(cloudUrl), [key, setKey] = useState(cloudKey), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [res, setRes] = useState(null)
  const clean = normalizeSupabaseUrl(url), changed = clean !== cloudUrl || key.trim() !== cloudKey, other = waiting > 0 && !!cloudUrl && clean !== cloudUrl
  const save = async () => { if (queueInfo().unsaved.length) return setErr('Sync first. Some changes are only in memory, and reconnecting reloads the app.'); setErr(''); setUrl(clean); setBusy(true); const e = await testCloud(clean, key); setBusy(false); if (e) return setErr(e)
    try { saveCloud(clean, key); window.location.reload() } catch { setErr('This phone could not save the setting.') } }
  const check = async () => { setErr(''); setRes(null); setBusy(true); const d = data, has = (o) => (Array.isArray(o) ? o.length : Object.keys(o || {}).length) > 0
    const r = await checkTables(waiting ? {} : { workouts: has(d.workouts), sets: d.workouts.some((w) => (w.exercises || []).length), personal_records: has(d.prs), templates: has(d.templates), exercise_notes: has(d.notes), daily_metrics: has(d.daily), recovery_templates: has(d.recoveryTemplates), daily_goals: has(d.dailyGoals) }); setBusy(false); setRes(r) }
  const copy = async () => { const text = [`Workout OS ${VERSION}, ${new Date().toISOString()}`, 'URL: ' + cloudUrl, `Waiting to sync: ${waiting}`, ...res.map((r) => `${r.table}: ${r.text}`)].join('\n'); try { await navigator.clipboard.writeText(text); say('Copied.') } catch { say('Copy failed.', 'err') } }
  return <div className="sect">
    <label className="f"><span>Supabase URL</span><input type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://your-project.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => setUrl(clean)} /></label>
    <label className="f"><span>Anon key</span><input autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} /></label>
    <p className="mut small">{cloudSource === 'phone' ? 'Using the connection saved on this phone.' : cloudSource === 'vercel' ? 'Using the connection from Vercel. Saving a change here overrides it on this phone only.' : 'Find both in Supabase under Project Settings, API.'}{envFixed && ' The Vercel URL has extra text after the project address. The app removes it for you.'}</p>
    {other && <p className="small amber">{waiting} waiting change{waiting === 1 ? '' : 's'} will be sent to this new address.</p>}
    {err && <p className="small red" role="alert">{err}</p>}
    <button className="btn pri wide" disabled={busy || !url.trim() || !key.trim()} onClick={changed ? save : check}>{busy ? 'Checking...' : changed ? 'Save and reconnect' : 'Test Connection'}</button>
    {res && <div style={{ marginTop: 12 }}>{res.map((r) => <div className="row between pr-row small" key={r.table}><span>{r.table}</span><span className={r.ok ? 'up' : 'red'} style={{ textAlign: 'right' }}>{r.text}</span></div>)}<button className="dk wide2" onClick={copy}>Copy summary</button></div>}
    {cloudSource === 'phone' && hasEnv && <button className="dk wide2" onClick={() => { clearCloud(); window.location.reload() }}>Use the Vercel connection</button>}</div>
}
function Integrations({ say, garmin }) {
  const url = isCloud ? restUrl(cloudUrl, 'daily_metrics', 'on_conflict=date') : 'Connect Supabase first', rows = [['URL (POST)', url], ['apikey', cloudKey || 'Connect Supabase first'], ['Authorization', cloudKey ? 'Bearer ' + cloudKey : ''], ['Content-Type', 'application/json'], ['Prefer', 'resolution=merge-duplicates'], ['JSON body', '{"date":"2026-01-31","steps":8420,"source":"apple_health"}']]
  const cp = async (t) => { try { await navigator.clipboard.writeText(t); say('Copied.') } catch { say('Copy failed. Select the text instead.', 'err') } }
  return <section className="card"><h2>Apple Health sync (steps)</h2>{garmin && <p className="mut small">Steps now come from Garmin. You can turn this Shortcut off.</p>}
    {rows.map(([k, v]) => <div className="kv" key={k}><span className="mut small">{k}</span><code>{v}</code><button className="tg" onClick={() => cp(v)}>Copy</button></div>)}
    <ol className="steps"><li>Shortcuts, then Automation, then New Automation, then Time of Day. Repeat it for the hours you want, and set it to Run Immediately.</li>
      <li>Add Find Health Samples (Steps, Start Date is today), then Calculate Statistics (Sum).</li>
      <li>Add Format Date (yyyy-MM-dd), then Get Contents of URL: method POST, the headers above, and a JSON body with date, steps (the Sum) and source apple_health.</li>
      <li>Run it once. Home shows today's steps with the last sync time.</li></ol></section>
}
function MuscleMedia({ data, onMedia }) {
  const [prefs, setPrefs] = usePrefs()
  return <section className="card"><h2>Muscle images</h2><Switch label="Use my images" note="Off: every exercise shows the built-in muscle figure." on={!!prefs.media} set={(v) => setPrefs({ media: v })} />
    {prefs.media && MUSCLES.map((m) => <div className="row between pr-row" key={m}><span className="row" style={{ gap: 10 }}><MuscleAvatar m={m} media={data.muscleMedia} size={30} />{m}</span>
      <span className="row" style={{ gap: 6 }}><label className="tg w" style={{ display: 'grid', placeItems: 'center' }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && thumb(e.target.files[0]).then((u) => onMedia(m, u))} /></label>
        {data.muscleMedia?.[m] && <button className="tg w" onClick={() => onMedia(m, null)}>Reset</button>}</span></div>)}</section>
}

/* ---------- v4.1: intervals, plyo, sRPE, heatmap, ACWR ---------- */
const ivStats = (iv) => { const W = n(iv.work), R = n(iv.rest), N = n(iv.rounds), cyc = W + R, el = (n(iv.acc) + (iv.start ? Date.now() - iv.start : 0)) / 1000, total = N * W + Math.max(0, N - 1) * R
  const done = !cyc || el < W ? 0 : Math.min(N, Math.floor((el - W) / cyc) + 1), fin = N > 0 && el >= total, w = cyc ? el % cyc : 0
  return { el, total, done, fin, phase: fin ? 'DONE' : w < W ? 'WORK' : 'REST', left: fin ? 0 : Math.ceil(w < W ? W - w : cyc - w) } }
function IntervalTimer({ s, setS }) {
  const iv = s.iv, [, tick] = useState(0), st = ivStats(iv), run = !!iv.start, set = (p) => setS({ ...s, iv: { ...iv, ...p } })
  useEffect(() => { if (!run) return; const i = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(i) }, [run])
  useEffect(() => { const sp = s.conditioning.sprints || {}, ch = st.done > 0 && String(st.done) !== String(sp.reps), stop = st.fin && run
    if (!ch && !stop) return
    setS({ ...s, ...(ch ? { conditioning: { ...s.conditioning, sprints: { ...sp, sets: '1', reps: String(st.done), sprint_sec: String(iv.work), rest_sec: String(iv.rest) } } } : {}), ...(stop ? { iv: { ...iv, acc: st.total * 1000, start: null } } : {}) }) }, [st.done, st.fin])
  const col = st.phase === 'WORK' ? 'var(--accent-btn)' : st.phase === 'REST' ? 'var(--bg-pressed)' : 'var(--zone-optimal)'
  return <section className="card">
    <div className="row between"><h2>Interval timer</h2><span className="mut small num">{st.done}/{n(iv.rounds)} rounds</span></div>
    <div className="ivbig" style={{ background: col }}><span>{!run && !st.el ? 'READY' : st.phase}</span><b>{st.phase === 'DONE' ? st.done : st.left}</b></div>
    <div className="grid3">{[['work', 'Work (s)'], ['rest', 'Rest (s)'], ['rounds', 'Rounds']].map(([k, l]) => <label className="f" key={k}><span>{l}</span><NumericInput decimal={false} max={k === 'rounds' ? 99 : 3600} disabled={run || st.el > 0} value={iv[k]} onChange={(v) => set({ [k]: v })} /></label>)}</div>
    <div className="row gap">{run ? <button className="btn grow" onClick={() => set({ acc: n(iv.acc) + Date.now() - iv.start, start: null })}>Pause</button>
      : <button className="btn pri grow" disabled={st.fin} onClick={() => set({ start: Date.now() })}>{st.el ? 'Resume' : 'Start'}</button>}<button className="btn" onClick={() => set({ acc: 0, start: null })}>Reset</button></div>
    <p className="mut small">Timestamp-based, so it stays accurate when the screen locks. Completed rounds are logged to Sprints.</p></section>
}

const loadOf = (w) => { if (n(w.session_load)) return n(w.session_load); const m = n(w.duration_seconds) / 60; if (n(w.rpe) && m) return m * n(w.rpe); if (w.session_type === 'Recovery') return 0; return m ? m * 5 : Math.min(wVol(w) / 100, 300) }
const acwrAt = (ws, off) => { const e = dayStr(off), a = dayStr(off + 7), c = dayStr(off + 28), sum = (lo) => ws.filter((w) => w.workout_date > lo && w.workout_date <= e).reduce((x, w) => x + loadOf(w), 0), ch = sum(c) / 4; return ch ? sum(a) / ch : null }
const zoneOf = (v) => v < 0.8 ? { c: 'var(--text-secondary)', t: 'Under-training / Deload' } : v <= 1.3 ? { c: 'var(--zone-optimal)', t: 'Optimal build' } : v <= 1.5 ? { c: 'var(--zone-moderate)', t: 'High load caution' } : { c: 'var(--zone-peak)', t: 'Overreach / injury risk' }


// ISO week number of the week that starts on this Sunday
const weekNo = (ds) => { const d = new Date(ds + 'T12:00'); d.setDate(d.getDate() + 4); const j = new Date(d.getFullYear(), 0, 1, 12); return 'W' + Math.ceil(((d - j) / 864e5 + 1) / 7) }
// Load ratio, its two halves, and lifted volume for the last 6 weeks
function AcwrFull({ data }) {
  const ws = data.workouts, ls = loadState(ws), e = dayStr(0), win = (lo) => ws.filter((w) => w.workout_date > dayStr(lo) && w.workout_date <= e), sum = (lo) => win(lo).reduce((x, w) => x + loadOf(w), 0)
  const pts = Array.from({ length: 29 }, (_, i) => { const o = 28 - i, x = acwrAt(ws, o); return { d: dayStr(o).slice(5), v: x === null ? null : Math.round(x * 100) / 100 } })
  const rpe = win(28).map((w) => n(w.rpe)).filter(Boolean), fmt = (v) => Math.round(v).toLocaleString('en')
  const weeks = Array.from({ length: 6 }, (_, i) => { const a = weekStart(dayStr((5 - i) * 7)), b = weekStart(dayStr((4 - i) * 7)); return { d: weekNo(a), v: ws.filter((w) => w.workout_date >= a && (i === 5 || w.workout_date < b)).reduce((x, w) => x + wVol(w), 0) } })
  return (<>
    <section className="card"><div className="row between"><h2>ACWR · Load ratio</h2><Status c={ls.c}>{ls.t}</Status></div>
      <b className="bignum">{ls.v === null ? '\u2014' : ls.v.toFixed(2)}</b>
      {ls.v === null ? <p className="mut small">Log workouts to see your ratio.</p> : <TrendChart hero data={pts} height={190} band={[0.8, 1.3]} domain={[0, Math.max(1.6, ...pts.map((x) => (x.v || 0) * 1.08))]} lastColor={ls.c} series={[{ key: 'v', name: 'ACWR' }]} />}
      {ls.t === 'Building' && <p className="mut small" style={{ marginTop: 10 }}>You have less than 3 weeks of history, so this reads high for now.</p>}</section>
    <section className="card hero"><div><span>Acute 7d</span><b>{fmt(sum(7))}</b></div><div><span>Chronic 28d</span><b>{fmt(sum(28) / 4)}</b></div><div><span>Avg <em className="lc">s</em>RPE</span><b>{rpe.length ? (rpe.reduce((a, b) => a + b, 0) / rpe.length).toFixed(1) : '\u2014'}</b></div></section>
    <section className="card"><h2>Weekly volume</h2><WeekBars rows={weeks} /></section>
    <p className="mut small" style={{ margin: '-4px 2px 16px' }}>Load is duration x session RPE. The green band, 0.8 to 1.3, is the optimal range. Chronic is the weekly average over 28 days.</p></>)
}

/* ---------- v4.1.1: anatomy ids, weekly body card, recovery protocols ---------- */
const MID = { Chest: 'chest', 'Shoulders (Front)': 'front_delts', 'Shoulders (Side)': 'side_delts', 'Shoulders (Rear)': 'rear_delts', Biceps: 'biceps', Forearms: 'forearms', Abdominals: 'abs', Obliques: 'obliques', Quadriceps: 'quads', Adductors: 'adductors', Tibialis: 'tibialis',
  Traps: 'traps', 'Upper Back': 'traps', Neck: 'traps', Lats: 'lats', 'Lower Back': 'lower_back', Triceps: 'triceps', Glutes: 'glutes', Abductors: 'glutes', Hamstrings: 'hamstrings', Calves: 'calves' }
const toId = (m) => MID[canon(m)] || null
const IDN = { chest: 'Chest', front_delts: 'Front delts', side_delts: 'Side delts', biceps: 'Biceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', quads: 'Quads', adductors: 'Adductors', tibialis: 'Tibialis', traps: 'Traps', rear_delts: 'Rear delts', lats: 'Lats', lower_back: 'Lower back', triceps: 'Triceps', glutes: 'Glutes', hamstrings: 'Hamstrings', calves: 'Calves' }
const muscleWeek = (data, range) => {
  const lo = range === 'week' ? weekStart(today()) : dayStr(14), st = {}, get = (id) => (st[id] = st[id] || { id, direct: 0, indirect: 0, last: null, ex: {} })
  data.workouts.forEach((w) => (w.exercises || []).forEach((e) => { const sets = e.sets.filter((s) => !s.warm && s.done !== false).length; if (!sets) return
    const inWin = range === 'week' ? w.workout_date >= lo : w.workout_date > lo
    ;[e.muscle, ...(e.secondary || [])].forEach((m, i) => { const id = toId(m); if (!id) return; const o = get(id); if (!o.last || w.workout_date > o.last) o.last = w.workout_date
      if (inWin) { if (i === 0) { o.direct += sets; o.ex[e.name] = (o.ex[e.name] || 0) + sets } else o.indirect += sets } }) }))
  Object.values(st).forEach((o) => { const v = o.direct + o.indirect * 0.5; o.level = v >= 12 ? 3 : v >= 6 ? 2 : v > 0 ? 1 : 0; o.top = Object.entries(o.ex).sort((a, b) => b[1] - a[1]).slice(0, 3) })
  return st }
function MuscleSheet({ id, stats, range, onClose }) {
  const o = stats[id] || { direct: 0, indirect: 0, last: null, top: [], level: 0 }, days = o.last ? daysBetween(o.last, today()) : null
  const rec = days === null ? 'Not trained yet' : days <= 1 ? 'Recovering' : days === 2 ? 'Mostly recovered' : 'Recovered'
  return <Sheet title={IDN[id]} onClose={onClose}>
    <div className="m3"><div><span>Direct sets</span><b>{o.direct}</b></div><div><span>Indirect sets</span><b>{o.indirect}</b></div><div><span>Load</span><b>{LEVEL_LABELS[o.level || 0]}</b></div></div>
    <p className="num">Last trained: {o.last ? `${o.last} (${days === 0 ? 'today' : days + ' days ago'})` : 'not yet'}</p><p>Recovery: <b>{rec}</b></p>
    <p className="mut small">Top exercises ({range === 'week' ? 'this week' : 'last 14 days'})</p>
    {o.top.length ? o.top.map(([nm, c]) => <div className="row between pr-row" key={nm}><span>{nm}</span><span className="mut num">{c} sets</span></div>) : <p className="mut small">None logged.</p>}
    <button className="btn wide" onClick={onClose}>Close</button></Sheet> }
const CATS = ['swim', 'sauna', 'stretch', 'cold', 'hydration', 'mobility', 'breathing', 'custom']
const CatIcon = ({ c }) => <span className="cat"><Ico n={CATS.includes(c) ? c : 'custom'} s={20} /></span>
const SEED_REC = { id: '00000000-0000-4000-8000-000000000001', title: 'Swim + Sauna + Mobility', description: 'Low-intensity recovery circuit', est_duration: '60-75 min', items: [
  { id: 'r1', title: 'Easy Swim', duration: '20–30 min', category: 'swim', note: '' }, { id: 'r2', title: 'Sauna', duration: '10–15 min (1–2 rounds)', category: 'sauna', note: '' },
  { id: 'r3', title: 'Full-Body Stretching & Mobility', duration: '15 min', category: 'mobility', note: '' }, { id: 'r4', title: 'Water & Electrolytes', duration: '', category: 'hydration', note: '' }] }

// Recovery part of Today's Plan. These steps are ticked by hand.
function Goals({ row, recs, api }) {
  const [sh, setSh] = useState(null), [txt, setTxt] = useState(''), [lg, setLg] = useState({ m: '30', r: 0, note: '' }), [open, setOpen] = useState(false), [step, setStep] = useState(false)
  const items = api.rows, dn = items.filter((i) => i.done).length, all = items.length > 0 && dn === items.length
  const add = () => { if (txt.trim()) { api.addStep(txt.trim()); setTxt('') } }
  return (<div className="sect">
    <div className="row between"><h2>Recovery</h2>{items.length > 0 && <span className="mut small num">{dn} / {items.length}</span>}</div>
    {!items.length ? <button className="dk" onClick={() => setSh('pick')}>+ Add Recovery Protocol</button> : <>
      {(!all || open) && items.map((i) => <button key={i.id} className={'gitem' + (i.done ? ' done' : '')} aria-pressed={!!i.done} onClick={() => api.toggle(i)}><Box round on={i.done} s={14} />
        <span className="grow">{i.title}{i.sub && <small>{i.sub}</small>}</span>{i.slot && <em className="slot">{i.scheduledTime || i.slot}</em>}</button>)}
      {all && <div className="complete"><Status c="optimal">Complete</Status>{row?.logged ? <span className="mut small">Session logged</span> : <button className="btn pri" onClick={() => setSh('log')}>Log Recovery Session</button>}</div>}
      {step && <div className="row gap"><input autoFocus placeholder="Step for today" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" disabled={!txt.trim()} onClick={add}>Add</button></div>}
      <div className="row between"><button className="ghostbtn" onClick={() => setStep(!step)}>{step ? 'Done' : '+ Add step'}</button><button className="ghostbtn" onClick={() => setSh('pick')}>+ Add protocol</button>{all && <button className="ghostbtn" onClick={() => setOpen(!open)}>{open ? 'Hide steps' : 'Show steps'}</button>}</div></>}
    {sh === 'pick' && <Sheet title="Add recovery protocol" onClose={() => setSh(null)}>
      {recs.map((t) => <button key={t.id} className="btn wide" style={{ marginBottom: 8 }} onClick={() => { api.addTemplate(t); setSh(null) }}>{t.title}</button>)}
      {!recs.length && <p className="mut small">No saved protocols yet. Create one in Workout, under Recovery Protocol.</p>}
      <p className="mut small" style={{ marginTop: 12 }}>Or add a quick one-off goal</p>
      <div className="row gap"><input placeholder="Goal" value={txt} onChange={(e) => setTxt(e.target.value)} /><button className="btn pri" disabled={!txt.trim()} onClick={() => { add(); setSh(null) }}>Add</button></div></Sheet>}
    {sh === 'log' && <Sheet title="Log recovery session" onClose={() => setSh(null)}>
      <div className="f"><span>Duration</span><DurationEditor picks={[15, 30, 45, 60, 90]} label="Duration, minutes" value={lg.m} onChange={(m) => setLg((c) => ({ ...c, m }))} /></div>
      <p className="mut small">Session RPE (optional). Passive recovery without a score does not count toward ACWR.</p><div className="rpe">{[1, 2, 3, 4, 5].map((v) => <button key={v} className={'chip' + (lg.r === v ? ' on' : '')} onClick={() => setLg({ ...lg, r: lg.r === v ? 0 : v })}>{v}</button>)}</div>
      <label className="f"><span>Note (optional)</span><input value={lg.note} onChange={(e) => setLg({ ...lg, note: e.target.value })} /></label>
      <button className="btn pri wide" disabled={!n(lg.m)} onClick={() => { api.log(n(lg.m), lg.r, lg.note); setSh(null) }}>Save session</button></Sheet>}
  </div>)
}

function RecoveryEditor({ t, setT, onSave, onClose }) {
  const up = (id, p) => setT({ ...t, items: t.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }), days = t.scheduledDays || [], put = (p) => setT({ ...t, ...p })
  const mv = (i, d) => { const a = [...t.items], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setT({ ...t, items: a }) }
  return <Sheet title="Recovery protocol" onClose={onClose}>
    <label className="f"><span>Title</span><input value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></label>
    <div className="grid"><label className="f"><span>Description</span><input value={t.description || ''} onChange={(e) => setT({ ...t, description: e.target.value })} /></label>
      <label className="f"><span>Estimated duration</span><input value={t.est_duration || ''} onChange={(e) => setT({ ...t, est_duration: e.target.value })} /></label></div>
    <p className="mut small">Repeat on (optional)</p><div className="chips tight"><button className={'chip' + (days.length === 7 ? ' on' : '')} onClick={() => put({ scheduledDays: days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6] })}>Daily</button>{DAYS.map((d, i) => <button key={d} className={'chip' + (days.includes(i) ? ' on' : '')} aria-pressed={days.includes(i)} onClick={() => put({ scheduledDays: days.includes(i) ? days.filter((x) => x !== i) : [...days, i] })}>{d.slice(0, 3)}</button>)}</div>
    {SlotFields({ slot: t.timeSlot, time: t.scheduledTime, on: put })}{DetailFields({ v: t.details, on: (details) => put({ details }) })}
    <label className="f"><span>Notes</span><textarea rows="2" value={t.details?.note || ''} onChange={(e) => put({ details: { ...t.details, note: e.target.value } })} /></label>
    <h3 className="grp">Steps</h3>
    {t.items.map((i, k) => <div className="card" key={i.id}>
      <input className="title" placeholder="Step title" value={i.title} onChange={(e) => up(i.id, { title: e.target.value })} />
      <div className="row gap"><input placeholder="Duration, e.g. 20–30 min" value={i.duration || ''} onChange={(e) => up(i.id, { duration: e.target.value })} /><select style={{ width: 'auto' }} value={i.category || 'custom'} onChange={(e) => up(i.id, { category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
      <input style={{ marginTop: 8 }} placeholder="Note (optional)" value={i.note || ''} onChange={(e) => up(i.id, { note: e.target.value })} />
      <div className="row gap"><button className="ghostbtn" disabled={k === 0} onClick={() => mv(k, -1)}>Up</button><button className="ghostbtn" disabled={k === t.items.length - 1} onClick={() => mv(k, 1)}>Down</button>
        <button className="ghostbtn" onClick={() => setT({ ...t, items: t.items.filter((x) => x.id !== i.id) })}>Remove</button></div></div>)}
    <button className="btn wide" onClick={() => setT({ ...t, items: [...t.items, { id: uid(), title: '', duration: '', category: 'custom', note: '' }] })}>Add step</button>
    <button className="btn pri wide" style={{ marginTop: 8 }} disabled={!t.title.trim()} onClick={onSave}>Save protocol</button></Sheet>
}
function RecoveryTemplates({ api }) {
  const [ed, setEd] = useState(null), [del, setDel] = useState(null)
  return (<>
    <button className="btn pri wide" onClick={() => setEd({ id: uid(), title: '', description: '', est_duration: '', items: [] })}>New recovery protocol</button>
    {!api.list.length && <p className="mut" style={{ marginTop: 14 }}>No recovery protocols yet.</p>}
    {api.list.map((t) => <section className="card" key={t.id} style={{ marginTop: 14 }}>
      <div className="row between"><h2>{t.title}</h2><span className="mut small">{t.est_duration}</span></div>{(scheduleText(t) || detailText(t.details)) && <p className="note small">{[scheduleText(t), detailText(t.details)].filter(Boolean).join(' · ')}</p>}{t.description && <p className="mut small">{t.description}</p>}
      <ol className="rsteps">{t.items.map((i) => <li key={i.id}><CatIcon c={i.category} /><span className="grow">{i.title}</span>{i.duration && <em className="pill">{i.duration}</em>}</li>)}</ol>
      <button className="btn pri wide" onClick={() => api.addToday(t)}>Add to Today's Plan</button>
      <div className="row gap"><button className="btn grow" onClick={() => setEd(JSON.parse(JSON.stringify(t)))}>Edit</button><button className="btn grow" onClick={() => api.dup(t)}>Duplicate</button>
        <button className="btn grow" onClick={() => (del === t.id ? (api.del(t.id), setDel(null)) : setDel(t.id))}>{del === t.id ? 'Confirm' : 'Delete'}</button></div></section>)}
    {ed && <RecoveryEditor t={ed} setT={setEd} onClose={() => setEd(null)} onSave={() => { api.save({ ...ed, scheduledDays: ed.scheduledDays || [] }); setEd(null) }} />}</>)
}

/* ---------- v4.1.3: Hevy-style exercise cards (template builder + live logger) ---------- */
const RESTS = [0, 45, 60, 90, 120, 180, 240], RLBL = { 0: 'OFF', 30: '30s', 45: '45s', 60: '60s', 90: '90s', 120: '2m', 180: '3m', 240: '4m', 300: '5m' }
const fmtRest = (v) => (!n(v) ? 'OFF' : n(v) < 60 ? `${n(v)}s` : `${Math.floor(n(v) / 60)}m ${String(n(v) % 60).padStart(2, '0')}s`)
const getWarmCount = () => { try { return localStorage.getItem('wos-warmcount') === '1' } catch (e) { return false } }
// Last rest length chosen for each exercise, on this phone
const restMem = () => { try { return JSON.parse(localStorage.getItem('wos-rest-by')) || {} } catch { return {} } }
const restFor = (name, fallback) => restMem()[exId(name)] ?? fallback
const keepRest = (name, v) => { try { localStorage.setItem('wos-rest-by', JSON.stringify({ ...restMem(), [exId(name)]: v })) } catch { /* private mode */ } }
const getDefRest = () => { try { return n(localStorage.getItem('wos-defrest')) } catch (e) { return 0 } }

// Safe normalizer: old flat templates (sets: 3, reps: 10) and v4.1 set rows become { id, type, kg, reps } rows. Legacy fields (weight, warm, drop) stay in sync.
const normSet = (s = {}) => { const type = s.type || (s.warm ? 'warmup' : s.drop ? 'drop' : 'normal'), kg = dotted(s.kg ?? s.weight ?? '')
  return { ...blankSet(), ...s, id: s.id || uid(), type, kg, weight: kg, warm: type === 'warmup', drop: type === 'drop' } }
// Records and notes keyed by exerciseId. Older name-based keys are merged, keeping the better record.
const byExId = (d) => { const prs = {}, notes = {}
  Object.entries(d.prs || {}).forEach(([k, r]) => { const id = exId(r.exercise_name || k), o = prs[id]; if (!o || n(r.best_set_volume) > n(o.best_set_volume)) prs[id] = r })
  Object.entries(d.notes || {}).forEach(([k, v]) => { const id = exId(k); if (id) notes[id] = v })
  return { ...d, prs, notes } }
const topSetText = (e) => { const ws = e.sets.filter((x) => !x.warm); if (!ws.length) return ''
  const f = e.mode === 'timed' ? 'sec' : e.mode === 'distance' || e.mode === 'broad' ? 'dist' : e.mode === 'height' ? 'height' : 'weight'
  return setLine(e, ws.reduce((b, x) => (n(x[f]) > n(b[f]) || (n(x[f]) === n(b[f]) && n(x.reps) > n(b.reps)) ? x : b))) }
const setLine = (e, x) => (!e.mode || e.mode === 'weight' ? `${n(x.weight)}kg \u00d7 ${n(x.reps)}` : txt0(e, x).replace(' x ', ' \u00d7 '))
const ExCtx = createContext({})
const Name = ({ name }) => { const [a, b] = nameParts(name); return <span className="nm"><span className="nm1">{a}</span>{b && <span className="nm2">{b}</span>}</span> }
const ExName = ({ name, className = '', split }) => { const { openEx } = useContext(ExCtx); return <button className={'exlink ' + className} onClick={(ev) => { ev.stopPropagation(); if (name) openEx(name) }}>{!name ? 'Unnamed exercise' : split ? <Name name={name} /> : name}</button> }
const Picker = (p) => { const { openEx, addCustom } = useContext(ExCtx); return <ExercisePickerModal {...p} muscles={MUSCLES} toId={toId} topSetText={topSetText} onInfo={openEx} onCreate={addCustom} /> }
const normEx = (e) => { let sets = e.sets
  if (!Array.isArray(sets)) sets = Array.from({ length: Math.max(1, n(sets) || 3) }, () => ({ reps: e.reps ?? '', weight: e.kg ?? e.weight ?? '' }))
  if (!sets.length) sets = [{}]
  return { ...e, id: e.id || uid(), exerciseId: exId(e.name || ''), mode: e.mode || 'weight', muscle: e.muscle || 'Chest', superset: e.superset || '', restSeconds: e.restSeconds ?? 0, note: e.note || '', ...rangeOf(e), sets: sets.map((x) => normSet(x)) } }
const normTpl = (t) => ({ ...t, days: normDays(t.days), exercises: (t.exercises || []).map(normEx) })
// History that counts for PREVIOUS, targets and plateaus. Cached until the list of workouts changes.
const histCache = new WeakMap()
const eligible = (workouts, name) => { const id = exId(name); let m = histCache.get(workouts); if (!m) histCache.set(workouts, m = new Map()); if (!m.has(id)) m.set(id, getEligibleHistory(workouts, id)); return m.get(id) }
// In a deload the grey numbers are lowered too, because ticking an empty row accepts them. The PREVIOUS column still shows what was really lifted.
const prevOf = (data, name, mode) => { const w = eligible(data.workouts, name)[0]; if (!w) return null; const sets = w.match.sets; return { date: w.workout_date, sets: mode === 'deload' ? sets.map((s) => (s.warm ? s : { ...s, weight: deloadKg(s.weight) })) : sets } }
// ex: the exercise in a template or a running workout. Its own rep range, step and load come before the general rule.
const prefFor = (data, name, ex) => ruleOf(data.profile?.progressionPrefs?.[exId(name)], name, ex)
const asMode = (p) => (p.weightModeOverride ? { weightModeOverride: p.weightModeOverride } : {}), noMode = ({ weightModeOverride, ...p }) => p // eslint-disable-line no-unused-vars
const asFields = (p) => ({ ...(p.repRangeMin ? { repMin: p.repRangeMin, repMax: p.repRangeMax, incrementKg: p.incrementKg } : {}), ...(p.loadMode ? { loadMode: p.loadMode } : {}), ...asMode(p) })
// Best results before this workout, cached until the list of workouts changes
const baseCache = new WeakMap()
const baseOf = (data, name, load) => { const k = [exId(name), load, data.bodyweight].join('|'); let m = baseCache.get(data.workouts); if (!m) baseCache.set(data.workouts, m = new Map()); if (!m.has(k)) m.set(k, recordBase(data.workouts, name, load, data.bodyweight)); return m.get(k) }
const hitsOf = (data, e) => { const load = prefFor(data, e.name, e).loadMode; return recordHits(baseOf(data, e.name, load), e, load, data.bodyweight) }
const hitList = (data, exercises) => exercises.flatMap((e) => hitsOf(data, e).filter((h) => h?.kinds).map((h) => ({ ...h, name: e.name, plus: e.mode === 'bodyweight' || prefFor(data, e.name, e).loadMode === 'bw_plus' })))
// Weights that look like typing mistakes stay out of records and targets until they are confirmed or corrected
const marked = (data, e) => { const h = hitsOf(data, e); return h.some((x) => x?.check) ? { ...e, sets: e.sets.map((s, i) => (h[i]?.check ? { ...s, unchecked: true } : s)) } : e }
// Setup note and chosen weight mode from the last time this exercise was logged
const lastSetup = (data, name) => { const id = exId(name), l = data.workouts.flatMap((w) => w.exercises || []).filter((x) => exId(x.name) === id), a = l.find((x) => x.setupNote), b = l.find((x) => x.weightModeOverride); return { ...(a ? { setupNote: a.setupNote } : {}), ...(b ? asMode(b) : {}) } }
// Records the set list does not show: volume, jumps, and reps at one exact weight
const otherMedals = (medals, hits) => { const ids = new Set(hits.map((h) => exId(h.name))); return medals.filter((m) => !['WEIGHT PR', 'REPS PR'].includes(m.type) || !ids.has(exId(m.name))) }
// The same set last time: warm-ups, drop sets and working sets are counted apart
const kindOf = (s) => (s.warm || s.type === 'warmup' ? 'w' : s.drop || s.type === 'drop' ? 'd' : 'n')
const prevFor = (pv, e, i) => { if (!pv) return null; const t = kindOf(e.sets[i]), k = e.sets.slice(0, i).filter((x) => kindOf(x) === t).length; return pv.sets.filter((x) => kindOf(x) === t)[k] || null }
// What each empty field would become if the set were ticked: same set last time, otherwise the set above it
const FIELDS = ['weight', 'reps', 'sec', 'dist', 'height'], blankV = (v) => v === undefined || v === null || String(v).trim() === ''
const hintsOf = (e, pv) => { const eff = []; return e.sets.map((r, i) => { const p = prevFor(pv, e, i), up = e.sets.slice(0, i).map((x, j) => (x.warm === r.warm ? eff[j] : null)).filter(Boolean).pop(), h = {}
  FIELDS.forEach((f) => { h[f] = p && !blankV(p[f]) ? String(n(p[f])) : up ? up[f] : '' }); if (r.pin) h.weight = ''; eff.push(Object.fromEntries(FIELDS.map((f) => [f, blankV(r[f]) ? h[f] : r[f]]))); return h }) }
const NEED = { weight: ['weight', 'reps'], bodyweight: ['reps'], timed: ['sec'], distance: ['dist'], height: ['height', 'reps'], broad: ['dist', 'reps'] }
// Fill the visible fields from the grey hints. `miss` lists what is still empty and required.
const acceptSet = (e, r, h) => { const k = fk(e), x = { ...r }; [k.a, k.b].forEach((f) => { if (blankV(x[f])) x[f] = h[f] }); x.kg = x.weight
  return { row: x, miss: NEED[e.mode || 'weight'].filter((f) => blankV(x[f])) } }
const allDone = (e) => e.sets.length > 0 && e.sets.every((x) => x.done)
const prevTxt = (e, s) => ((e.mode || 'weight') === 'weight' ? `${n(s.weight)} x ${n(s.reps)}` : txt0(e, s))

function SettingsSheet({ onClose }) {
  const [d, setD] = useState(getDefRest()), [wc, setWc] = useState(getWarmCount()), [prefs, setPrefs] = usePrefs()
  return <Sheet title="Settings" onClose={onClose}><p className="mut small">Default rest timer for new exercises</p>
    <div className="chips">{RESTS.map((v) => <button key={v} className={'chip' + (d === v ? ' on' : '')} onClick={() => { setD(v); try { localStorage.setItem('wos-defrest', String(v)) } catch (e) { /* ignore */ } }}>{RLBL[v]}</button>)}</div>
    <p className="mut small">Sets total in the workout bar</p><Seg opts={['Working only', 'Include warm-ups']} val={wc ? 'Include warm-ups' : 'Working only'} on={(v) => { setWc(v === 'Include warm-ups'); try { localStorage.setItem('wos-warmcount', v === 'Include warm-ups' ? '1' : '0') } catch (e) { /* ignore */ } }} />
    <Switch label="Keep screen on" on={prefs.wake} set={(v) => setPrefs({ wake: v })} /><Switch label="Rest timer sound" on={prefs.sound} set={(v) => { setPrefs({ sound: v }); if (v) unlockAudio() }} /><button className="btn pri wide" onClick={onClose}>Done</button></Sheet>
}
// Swipe left to reveal Delete. Position lives in state, so the running clock cannot reset a slow swipe.
function SwipeRow({ className, onDelete, children }) {
  const [dx, setDx] = useState(0), g = useRef(null), W = 88
  const start = (e) => { const t = e.touches[0]; g.current = { x: t.clientX, y: t.clientY, from: dx, axis: null, at: dx } }
  const move = (e) => { const o = g.current, t = e.touches[0]; if (!o) return; const mx = t.clientX - o.x, my = t.clientY - o.y
    if (!o.axis) { if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; o.axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y'; if (o.axis === 'x' && document.activeElement?.tagName === 'INPUT') document.activeElement.blur() }
    if (o.axis === 'x') { o.at = Math.max(-W - 24, Math.min(0, o.from + mx)); setDx(o.at) } }
  const end = () => { const o = g.current; g.current = null; if (!o) return; if (o.axis === 'x') setDx(o.at < -W / 2 ? -W : 0); else if (!o.axis && o.from) setDx(0) }
  return <div className={'swipe' + (dx ? ' open' : '')}>{dx !== 0 && <button className="swdel" style={{ width: Math.max(W, -dx) }} onClick={() => { setDx(0); onDelete() }}>Delete</button>}
    <div className={className} style={dx ? { transform: `translateX(${dx}px)`, transition: g.current ? 'none' : 'transform .2s' } : undefined} onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>{children}</div></div>
}

// Superset wiring shared by the workout, the template editor and the saved-workout editor
const ssProps = (o, set, i) => ({ joined: !!o.exercises[i].superset && o.exercises[i + 1]?.superset === o.exercises[i].superset, onLink: () => set({ ...o, exercises: linkNext(o.exercises, i) }), onUnlink: () => set({ ...o, exercises: unlink(o.exercises, i) }) })
// Sticky header of full-screen editors: back, title, one action
// live: getTarget of the set, or the numbers of last time. Tapping never moves the focus, so the keyboard stays as it is.
const FILL = ['weight', 'reps', 'sec', 'height', 'dist']
const Fill = ({ row, fill, kind, prev, plus, label, onFill }) => { const same = fill.pin ? !!row.pin && blankV(row.weight) && n(row.reps) === fill.reps : FILL.every((f) => fill[f] === undefined || (n(row[f]) === n(fill[f]) && !(n(fill[f]) && blankV(row[f])))) && !(fill.weight === 0 && blankV(row.weight) && !plus && !fill.sec)
  return <button type="button" className={'qf ' + kind + (same ? ' same' : '')} aria-label={`${label}: fill ${targetText(fill, plus)}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!same) onFill() }}><i><b className={fill.pin ? 'pin' : undefined}>{targetText(fill, plus)}</b>{prev && <small>{prev}</small>}</i></button> }
const Head = ({ title, back, onBack, action, onAction }) => { const { banner } = useContext(ExCtx); return <><div className="shead"><button className="iconbtn" aria-label={back} onClick={onBack}><Ico n="left" s={26} /></button><b className="grow">{title}</b><button className="finish" onClick={onAction}>{action}</button></div>{banner}</> }
function ExerciseCard({ ex, live, past, mode = 'standard', readiness, hits, onRule, skipAll, joined, onLink, onUnlink, onRest, data, onChange, onRestore, onRemove, onMove, first, last, onSetDone, onSaveSwap, tid }) {
  const [pop, setPop] = useState(null), [menu, setMenu] = useState(false), [sub, setSub] = useState(null), [noteOpen, setNoteOpen] = useState(!!ex.note), [cr, setCr] = useState(null), [noteEdit, setNoteEdit] = useState(false)
  const k = fk(ex), l = fl(ex), pv = prevOf(data, ex.name), { openEx, say, savePref } = useContext(ExCtx), hints = live ? hintsOf(ex, mode === 'deload' ? prevOf(data, ex.name, mode) : pv) : null, [swap, setSwap] = useState(null), [bad, setBad] = useState(null); let wn = 0
  const pref = prefFor(data, ex.name, past ? { mode: ex.mode } : ex), plus = ex.mode === 'bodyweight' || pref.loadMode === 'bw_plus', lift = ['weight', 'bodyweight'].includes(ex.mode || 'weight'), tracks = ex.mode !== 'distance', quiet = !live || mode !== 'standard' || skipAll || !!ex.skipProgression, past1 = eligible(data.workouts, ex.name), next = quiet ? null : getTarget({ history: past1, rule: pref, readiness, mode: ex.mode || 'weight', bodyweightKg: data.bodyweight }), stall = quiet ? null : detectPlateau(past1, pref)
  const setRow = (i, p) => onChange({ ...ex, sets: ex.sets.map((r, j) => (j === i ? { ...r, ...p, ...('weight' in p ? { kg: p.weight, unchecked: undefined, ...(p.weight === '' ? {} : { pin: undefined }) } : {}), ...p } : r)) })
  const setType = (i, type) => { setRow(i, { type, warm: type === 'warmup', drop: type === 'drop' }); setPop(null) }
  const rmSet = (i) => { const gone = ex.sets[i]; onChange({ ...ex, sets: ex.sets.filter((_, j) => j !== i) }); setPop(null); say('Set deleted.', 'undo', () => onRestore(ex.id, gone, i)) }
  const tick = (r, i) => { if (r.done) return setRow(i, { done: false })
    const { row, miss } = acceptSet(ex, r, hints[i]); if (miss.length) { setBad(r.id); return say('Enter ' + miss.map((f) => (f === 'weight' ? 'weight' : f === 'sec' ? 'seconds' : f === 'dist' ? 'distance' : f)).join(' and ') + ' first.', 'err') }
    setBad(null); setRow(i, { ...row, done: true }); if (onSetDone) onSetDone(ex, true) }
  const custom = data.profile?.custom_exercises || [], isBar = (ex.mode || 'weight') === 'weight' && ['Barbell', 'Smith Machine'].includes(equipmentOf(ex.name, custom))
  const gains = live ? setGains(ex, (i) => prevFor(pv, ex, i)) : [], easy = live && mode === 'deload' ? prevOf(data, ex.name, mode) : pv
  const quick = (r, i) => { if (!live || r.done || r.warm) return null // one tap: the target, or last time when there is none
    const k = ex.sets.slice(0, i).filter((x) => kindOf(x) === 'n').length, lead = next?.split ? r : ex.sets.find((x) => kindOf(x) === 'n'), typed = lead && (lead.done || lead.typed || n(lead.weight) > (next?.top || 0)) ? lead.weight : null
    const t = r.drop ? null : targetForSet(next, k, typed), p = prevFor(easy, ex, i); return t ? { fill: t, kind: t.type, label: 'Target', small: t.pin ? 'or +1 rep' : '' } : lift && p && n(p.reps) > 0 ? { fill: { weight: n(p.weight), reps: n(p.reps) }, kind: 'prev', label: 'Previous' } : null }
  const keep = (f) => { onChange({ ...ex, ...f }); if (live && onRule) onRule(tid, ex.tx, f) } // in this workout and in its template
  const saveRule = (p) => { if (!live && !past) { onChange({ ...ex, ...asFields(p) }); const g = prefFor(data, ex.name); if (p.enabled !== g.enabled || (p.plateauWindow && p.plateauWindow !== g.plateauWindow)) savePref(ex.name, { enabled: p.enabled, plateauWindow: p.plateauWindow || g.plateauWindow }); return }
    const f = !live ? {} : hasOwnRule(ex) ? asFields(p) : asMode(p); if (Object.keys(f).length) keep(f); savePref(ex.name, live ? noMode(p) : p) }
  const kgAt = (i) => (blankV(ex.sets[i]?.weight) ? hints?.[i]?.weight || prevFor(pv, ex, i)?.weight || '' : ex.sets[i].weight), active = Math.max(0, ex.sets.findIndex((x) => !x.done))
  const warmUp = (mode) => { const w = ex.sets.findIndex((x) => !x.warm), kg = n(kgAt(w)), rows = w < 0 ? [] : warmupsFor(kg); if (!rows.length) return say(w >= 0 && kg ? 'That weight is too light for warm-up steps.' : 'Enter the first working weight first.', 'err')
    const old = ex.sets.filter((x) => x.warm); if (old.length && !mode) return setSub('warm')
    onChange({ ...ex, sets: [...(mode === 'add' ? old : old.filter((x) => x.done)), ...rows.map((x) => normSet({ type: 'warmup', weight: String(x.weight), reps: String(x.reps) })), ...ex.sets.filter((x) => !x.warm)] }); setSub(null) }
  // Swapping keeps set count, rest and finished sets. Open sets lose their weight, because it belonged to the old exercise.
  const doSwap = (x, too) => { const nt = data.notes?.[x.exerciseId] || '', nx = { ...ex, ...x, incrementKg: undefined, loadMode: undefined, weightMode: undefined, weightModeOverride: undefined, setupNote: undefined, ...lastSetup(data, x.name), restSeconds: ex.restSeconds, swapped: true, note: nt, note0: nt, ...(ex.ov ? { ov: { ...ex.ov, kg: {}, removed: (ex.ov.removed || []).map(([i, r]) => [i, { ...r, weight: '', kg: '' }]) } } : {}), sets: ex.sets.map((r) => (r.done ? r : { ...r, weight: '', kg: '', ...(x.mode === ex.mode ? {} : { reps: '', sec: '', dist: '', height: '' }) })) }; onChange(nx); setSwap(null); if (too) onSaveSwap(tid, ex.tx, nx) }
  const addSet = () => { const src = [...ex.sets].reverse().find((r) => r.type !== 'warmup') || ex.sets[ex.sets.length - 1] || {}; onChange({ ...ex, sets: [...ex.sets, normSet({ weight: src.weight ?? '', reps: src.reps ?? '', sec: src.sec ?? '', dist: src.dist ?? '', height: src.height ?? '' })] }) }
  return (<section className={'card xcard' + (ex.superset ? ' ssx' : '') + (joined ? ' joined' : '') + (live && allDone(ex) ? ' fin' : '')}>
    <div className="xh"><span className="xthumb"><ExThumb e={ex} media={data.muscleMedia} />{live && allDone(ex) && <i className="xdone" aria-label="Exercise complete"><Ico n="check" s={12} w={3.5} /></i>}</span><ExName split name={ex.name} className="xname grow" />
      <button className="iconbtn" style={{ marginRight: -10 }} aria-label="Exercise menu" onClick={() => setMenu(true)}><Ico n="dots" /></button>
      {menu && <><div className="popbg" onClick={() => setMenu(false)} /><div className="pop right">
        {[['Swap Exercise', 'replace'], ['Muscles', 'muscles'], ['Exercise type', 'type']].map(([t, s]) => <button key={s} onClick={() => { setMenu(false); setSub(s) }}>{t}</button>)}
        {(ex.mode || 'weight') === 'weight' && <button onClick={() => { setMenu(false); warmUp() }}>Generate Warm-up Sets</button>}
        {ex.superset ? <button onClick={() => { setMenu(false); onUnlink() }}>Unlink Superset</button> : <button disabled={last} onClick={() => { setMenu(false); onLink() }}>Link as Superset</button>}
        {!past && lift && <WeightModeToggle value={pref.weightMode} onPick={(m) => { setMenu(false); keep({ weightModeOverride: m }) }} />}
        {tracks && <button onClick={() => { setMenu(false); setSub('rule') }}>Progression Rule</button>}
        {live && !skipAll && <button onClick={() => { setMenu(false); onChange({ ...ex, skipProgression: ex.skipProgression ? undefined : true }) }}>{ex.skipProgression ? 'Use for Progression' : 'Skip Progression Today'}</button>}
        {!past && <button onClick={() => { setMenu(false); setNoteEdit(true) }}>Setup Note</button>}
        <button onClick={() => { setMenu(false); openEx(ex.name) }}>History and Records</button>
        {live && ex.swapped && tid && ex.tx && <button onClick={() => { setMenu(false); onSaveSwap(tid, ex.tx, ex) }}>Save swap to template</button>}
        <button disabled={first} onClick={() => { setMenu(false); onMove(-1) }}>Move Up</button><button disabled={last} onClick={() => { setMenu(false); onMove(1) }}>Move Down</button>
        <button className="red" onClick={() => { setMenu(false); onRemove() }}>Remove Exercise</button></div></>}</div>
    {!past && <SetupNote value={ex.setupNote || ''} open={noteEdit} onOpen={setNoteEdit} onSave={(v) => { onChange({ ...ex, setupNote: v }); if (live && onRule) onRule(tid, ex.tx, { setupNote: v }) }} />}
    {(next || stall?.isStalled || (live && (ex.hint || ex.skipProgression))) && <div className="xmeta">{next && <Target t={next} />}{ex.hint && <span className="target">{ex.hint}</span>}{live && ex.skipProgression && !skipAll && <span className="advice off">Progression skipped</span>}{stall?.isStalled && <StalledBadge info={stall} onClick={() => setSub('stall')} />}</div>}
    <div className="pills">{ex.superset && <span className="ss" aria-label={'Superset ' + ex.superset}>SS {ex.superset}</span>}{!past && <button className="slim" onClick={() => setSub('rest')}><Ico n="timer" s={18} />Rest: {fmtRest(ex.restSeconds)}</button>}<button className={'slim' + (ex.note ? ' on' : '')} onClick={() => setNoteOpen(!noteOpen)}><Ico n="note" s={18} />Note</button>{!live && !past && tracks && <button className="slim num" aria-label="Rep range, step and load" onClick={() => setSub('rule')}>{!pref.enabled ? 'Rep range' : ex.mode === 'timed' ? '+5 s' : pref.weightMode === 'reps_or_time' ? '+1 rep' : `${pref.repRangeMin}-${pref.repRangeMax} reps`}{pref.weightMode === 'pin_stack' ? ' · Pin' : pref.loadMode === 'bw_plus' ? ' · BW' : ''}</button>}</div>
    {data.notes?.[exId(ex.name)] && data.notes[exId(ex.name)] !== ex.note && <p className="pinned">Pinned: {data.notes[exId(ex.name)]}</p>}
    {noteOpen && <input className="cnote" placeholder="Form cues, setup, execution notes" value={ex.note || ''} onChange={(e) => onChange({ ...ex, note: e.target.value })} />}
    <div className={'srow2 hdr' + (live ? ' live' : '')}><span>SET</span><span>{next ? 'TARGET' : 'PREVIOUS'}</span>{isBar ? <button className="kgbtn" aria-label="Plate calculator" onClick={() => setSub('plates')}>KG<Ico n="plates" s={18} /></button> : <span>{l.a.toUpperCase()}</span>}<span>{l.b.toUpperCase()}</span>{live && <span><Ico n="check" s={18} /></span>}</div>
    {ex.sets.map((r, i) => { const no = r.type === 'warmup' || r.type === 'drop' ? 0 : ++wn, lab = r.type === 'warmup' ? 'W' : r.type === 'drop' ? 'D' : r.type === 'failure' ? 'F' : String(no), p = prevFor(pv, ex, i), q = quick(r, i), hit = live ? hits?.[i] : null, h = hints?.[i], ph = (f) => (r.pin && f === 'weight' ? 'Pin' : h && !blankV(h[f]) ? h[f] : ''), odd = hit?.check || (past && r.unchecked), miss = (f) => (bad === r.id && blankV(r[f]) && NEED[ex.mode || 'weight'].includes(f) ? ' miss' : '')
      return (<SwipeRow key={r.id} className={'srow2' + (live ? ' live' : '') + (r.done && live ? ' done' : '')} onDelete={() => rmSet(i)}>
        <SetBadge type={r.type} label={lab} onType={(t) => setType(i, t)} onMenu={() => setPop(i)} />
        {odd ? <button type="button" className="wcheck" aria-label={`Check weight: ${n(r.weight)} kg. Tap to confirm it`} onMouseDown={(ev) => ev.preventDefault()} onClick={() => setRow(i, { unchecked: undefined, weightOk: n(r.weight) })}><i><b>Check weight?</b><small className="num">{n(r.weight)} kg</small></i></button> : hit ? <button type="button" className="prhit" aria-label={'Personal record: ' + hitText(hit)} onClick={() => say(`${setText(hit.weight, hit.reps, plus)}: ${hitText(hit)}.`)}><b>PR</b><small className="num">{hit.tag}</small></button>
          : q ? <Fill row={r} {...q} plus={plus} prev={q.small || (q.kind !== 'prev' && lift && p && !(n(p.weight) === q.fill.weight && n(p.reps) === q.fill.reps) ? `Last ${setText(p.weight, n(p.reps), plus)}` : '')} onFill={() => { setBad(null); setRow(i, q.fill.pin ? { weight: '', reps: String(q.fill.reps), pin: true } : Object.fromEntries(FILL.filter((f) => q.fill[f] !== undefined).map((f) => [f, f !== 'weight' || n(q.fill.weight) || (ex.mode || 'weight') === 'weight' ? String(n(q.fill[f])) : '']))) }} />
            : <span className="prevc">{p ? prevTxt(ex, p) : '\u2014'}{gains[i] && <b className="gain">{gains[i]}</b>}</span>}
        <NumericInput className={'pill2' + miss(k.a)} data-step={k.a === 'weight' ? 'kg' : undefined} placeholder={ph(k.a)} aria-label={`Set ${lab} ${l.a}`} max={k.a === 'weight' ? 1000 : 99999} value={r[k.a]} onChange={(v) => setRow(i, { [k.a]: v, ...(live && k.a === 'weight' ? { typed: v !== '' } : {}) })} />
        <NumericInput className={'pill2' + miss(k.b)} decimal={k.b !== 'reps'} data-step={k.b} placeholder={ph(k.b)} aria-label={`Set ${lab} ${l.b}`} max={k.b === 'reps' ? 999 : 36000} value={r[k.b]} onChange={(v) => setRow(i, { [k.b]: v })} />
        {live && <button className={'ck2' + (r.done ? ' on' : '')} aria-label="Complete set" aria-pressed={!!r.done} onClick={() => tick(r, i)}><i>{r.done && <Ico n="check" s={18} w={3} />}</i></button>}
        {pop === i && <><div className="popbg" onClick={() => setPop(null)} /><div className="pop">
          <button onClick={() => setType(i, 'warmup')}><b className="tW">W</b>Warm-up</button><button onClick={() => setType(i, 'normal')}><b>1</b>Working set</button>
          <button onClick={() => setType(i, 'drop')}><b className="tD">D</b>Drop set</button><button onClick={() => setType(i, 'failure')}><b className="tF">F</b>Failure set</button>
          <button className="red" onClick={() => rmSet(i)}>Remove Set</button></div></>}</SwipeRow>) })}
    <button className="addset plus" onClick={addSet}><Ico n="plus" s={18} />Add Set</button>
    {sub === 'rest' && <Sheet title="Rest timer" onClose={() => { setCr(null); setSub(null) }}>{onRest && <button className="addx" style={{ marginBottom: 16 }} onClick={() => { onRest(n(ex.restSeconds) || 90); setSub(null) }}>Start {fmtRest(n(ex.restSeconds) || 90)} rest now</button>}<p className="mut small">Starts automatically after each ticked set</p><div className="chips">{RESTS.map((v) => <button key={v} className={'chip' + (n(ex.restSeconds) === v ? ' on' : '')} onClick={() => { keepRest(ex.name, v); onChange({ ...ex, restSeconds: v }); setSub(null) }}>{RLBL[v]}</button>)}</div>
      <p className="mut small">Custom time</p><DurationEditor unit="s" label="Rest, seconds" value={cr ?? String(n(ex.restSeconds) || 90)} onChange={setCr} />
      <button className="dk" disabled={cr === null || cr === ''} onClick={() => { keepRest(ex.name, n(cr)); onChange({ ...ex, restSeconds: n(cr) }); setCr(null); setSub(null) }}>Set {cr ? fmtRest(cr) : 'custom time'}</button></Sheet>}
    {sub === 'replace' && <Picker single title="Swap exercise" group={groupOf(ex.name, custom) || undefined} data={data} onAdd={([x]) => (live && tid && ex.tx ? setSwap(x) : doSwap(x))} onClose={() => setSub(null)} />}
    {sub === 'muscles' && <MusclePicker ex={ex} media={data.muscleMedia} onChange={(q) => onChange({ ...ex, ...q })} onClose={() => setSub(null)} />}
    {sub === 'type' && <Sheet title="Exercise type" onClose={() => setSub(null)}><div className="chips">{MODES.map((m) => <button key={m} className={'chip' + (m === ex.mode ? ' on' : '')} onClick={() => onChange({ ...ex, mode: m })}>{{ weight: 'Weight', bodyweight: 'Bodyweight', timed: 'Time', distance: 'Distance', height: 'Jump height', broad: 'Jump distance' }[m]}</button>)}</div><button className="btn pri wide" onClick={() => setSub(null)}>Done</button></Sheet>}
    {swap && <Sheet title={'Swap for ' + swap.name} onClose={() => setSwap(null)}><p className="mut">Set count and rest time stay the same.</p><button className="addx" onClick={() => doSwap(swap)}>Today only</button><button className="dk" onClick={() => doSwap(swap, true)}>Update template too</button></Sheet>}
    {sub === 'warm' && <Sheet title="Warm-up sets already exist" onClose={() => setSub(null)}><p className="mut">Ticked warm-ups are always kept.</p><button className="addx" onClick={() => warmUp('replace')}>Replace them</button><button className="dk" onClick={() => warmUp('add')}>Add to them</button></Sheet>}
    {sub === 'rule' && <ProgressionRuleSheet name={ex.name} pref={pref} mode={ex.mode || 'weight'} bw={n(data.bodyweight)} scope={past ? '' : !live ? 'Rep range, step and load are saved with this template.' : hasOwnRule(ex) && tid && ex.tx ? 'This exercise has its own rule in the template. Saving updates it there too.' : ''} onSave={saveRule} onClose={() => setSub(null)} />}
    {sub === 'stall' && stall && <PlateauSheet name={ex.name} info={stall} onSwap={() => setSub('replace')} onRule={() => setSub('rule')} onDismiss={() => { savePref(ex.name, { plateauDismissedAt: new Date().toISOString() }); setSub(null) }} onClose={() => setSub(null)} />}
    {sub === 'plates' && <PlateCalculatorSheet start={kgAt(active)} onUse={(kg) => setRow(active, { weight: kg })} onClose={() => setSub(null)} />}
  </section>)
}

const putBack = (cur, exIdV, set, i) => (cur ? { ...cur, exercises: cur.exercises.map((e) => (e.id === exIdV ? { ...e, sets: [...e.sets.slice(0, i), set, ...e.sets.slice(i)] } : e)) } : cur)
function TemplateEditor({ t, setT, data, isNew, onDelete, onClose }) {
  const [add, setAdd] = useState(false), [cfg, setCfg] = useState(false), [sure, setSure] = useState(false), gym = domOf(t) === 'Gym', plan = t.exercises.flatMap((e) => e.sets.filter((x) => !x.warm).map((x) => setVol(e, x, eff(data))))
  const mv = (i, d) => { const a = [...t.exercises], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setT({ ...t, exercises: a }) }
  return (<>
    {gym && <section className="card hero"><div><span>Exercises</span><b>{t.exercises.length}</b></div><div><span>Volume</span><b>{Math.round(plan.reduce((a, b) => a + b, 0)).toLocaleString('en')} kg</b></div><div><span>Sets</span><b>{plan.length}</b></div></section>}
    <section className="card">
      <label className="f"><span>Template name</span><input value={t.name} placeholder="Upper" onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
      <label className="f"><span>Session type</span><select value={t.session_type} onChange={(e) => setT({ ...t, session_type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
      <p className="mut small">Weekdays: {daysText(t.days)}</p><DayChips days={t.days} on={(days) => setT({ ...t, days })} />
    </section>
    {gym && t.exercises.map((e, i) => <ExerciseCard key={e.id} ex={e} data={data} onRestore={(id, set, k) => setT((c) => putBack(c, id, set, k))} first={i === 0} last={i === t.exercises.length - 1} onChange={(x) => setT({ ...t, exercises: t.exercises.map((y) => (y.id === e.id ? x : y)) })} onMove={(d) => mv(i, d)} onRemove={() => setT({ ...t, exercises: tidySupersets(t.exercises.filter((y) => y.id !== e.id)) })} {...ssProps(t, setT, i)} />)}
    {gym && <button className="addx" onClick={() => setAdd(true)}>+ Add Exercise</button>}
    {!gym && <Blocks o={t} set={setT} only={domOf(t) === 'Mobility' ? ['mobility', 'sauna'] : Object.keys(COND)} />}
    <div className="row2"><button className="dk" onClick={() => setCfg(true)}>Settings</button>
      {isNew ? <button className="dk red" onClick={onClose}>Discard Changes</button> : <button className="dk red" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? 'Tap again to delete' : 'Delete Template'}</button>}</div>
    {!isNew && <button className="dk red wide2" onClick={onClose}>Discard Changes</button>}
    {add && <Picker data={data} onAdd={(l) => setT({ ...t, exercises: [...t.exercises, ...l.map((x) => normEx({ ...x, ...lastSetup(data, x.name), restSeconds: restFor(x.name, getDefRest()), sets: [{}] }))] })} onClose={() => setAdd(false)} />}
    {cfg && <SettingsSheet onClose={() => setCfg(false)} />}
  </>)
}

// ---------- Editing saved workouts ----------
const bwOf = (w, data) => (w.bw_counted === false ? 0 : n(w.bw_kg) || eff(data))
const byDate = (a, b) => String(b.workout_date).localeCompare(String(a.workout_date)) || String(b.created_at).localeCompare(String(a.created_at))
// Replays history for these exercises, oldest first, and returns corrected medals, PR flags and records
const rebuild = (workouts, ids, data) => {
  const past = [], changed = [], recs = {}
  const next = [...workouts].sort((a, b) => byDate(b, a)).map((w) => {
    if (!(w.exercises || []).some((e) => ids.has(exId(e.name)))) { past.push(w); return w }
    const got = [], exercises = w.exercises.map((e) => { const id = exId(e.name); if (!ids.has(id)) return e
      const ms = detect({ workouts: past }, { ...e, sets: e.sets.map((s) => ({ ...s, done: true })) }, bwOf(w, data)), ws = e.sets.filter(real), top = Math.max(0, ...ws.map((s) => n(s.volume))); got.push(...ms)
      if (top > 0) { const b = ws.find((s) => n(s.volume) === top), o = recs[id], better = !o || top > o.best_set_volume, tot = ws.reduce((x, s) => x + n(s.volume), 0)
        recs[id] = { exercise_name: e.name, best_set_volume: better ? top : o.best_set_volume, best_weight_kg: better ? n(b.weight) : o.best_weight_kg, best_reps: better ? n(b.reps) : o.best_reps, achieved_at: better ? w.workout_date : o.achieved_at,
          best_exercise_volume: Math.max(tot, o?.best_exercise_volume || 0), last_pr_type: ms.length ? ms[0].type : o?.last_pr_type || null, medal_count: (o?.medal_count || 0) + ms.length } }
      return { ...e, sets: e.sets.map((s) => ({ ...s, is_pr: ms.length > 0 && real(s) && top > 0 && n(s.volume) === top })) } })
    const medals = [...(w.medals || []).filter((m) => !ids.has(exId(m.name))), ...got], out = { ...w, exercises, medals, pr_count: w.medals?.length ? medals.length : Math.max(n(w.pr_count), medals.length) }
    if (JSON.stringify([w.exercises, w.medals || []]) !== JSON.stringify([exercises, medals])) changed.push(out)
    past.push(out); return out })
  return { workouts: next.sort(byDate), changed, recs }
}
const setSig = (e, s) => [e.mode, s.weight, s.reps, s.sec, s.dist, s.height].join('|')
const toDraft = (w) => { const d = JSON.parse(JSON.stringify(w)); return { ...d, title: d.title || d.session_type || '', notes: d.notes || '', rpe: d.rpe ?? '', dur: n(d.duration_seconds), conditioning: d.conditioning || {}, exercises: (d.exercises || []).map((raw) => { const e = normEx(raw); return { ...e, sets: e.sets.map((s, i) => ({ ...s, done: true, sig: String(raw.sets?.[i]?.weight ?? '').includes(',') ? '' : setSig(e, s) })) } }) } } // a weight saved with a comma gets its volume recalculated on Save

function WorkoutEditor({ w, setW, data, onSave, onCancel, onDelete }) {
  const [add, setAdd] = useState(false), older = { ...data, workouts: data.workouts.filter((x) => x.id !== w.id && byDate(w, x) < 0) }
  const mv = (i, d) => { const a = [...w.exercises], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setW({ ...w, exercises: a }) }
  return (<>
    <Head title="Edit workout" back="Cancel" onBack={onCancel} action="Save" onAction={onSave} />
    <section className="card">
      <label className="f"><span>Title</span><input value={w.title} onChange={(e) => setW({ ...w, title: e.target.value })} /></label>
      <div className="grid"><label className="f"><span>Date</span><input type="date" max={today()} value={w.workout_date} onChange={(e) => e.target.value && setW({ ...w, workout_date: e.target.value })} /></label>
        <DurationInput secs={secsOf(w.dur)} onChange={(dur) => setW((c) => ({ ...c, dur }))} /></div>
      <label className="f"><span>Session RPE</span><select value={String(w.rpe)} onChange={(e) => setW({ ...w, rpe: e.target.value })}><option value="">Not set</option>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="f"><span>Notes</span><textarea rows="2" value={w.notes} onChange={(e) => setW({ ...w, notes: e.target.value })} /></label></section>
    {w.exercises.length > 0 && <section className="card slimcard"><SkipSwitch on={isSkipped(w)} set={(v) => setW({ ...w, sessionMode: w.sessionMode || 'standard', overrideMeta: { ...(w.overrideMeta || {}), skipProgression: v } })} /></section>}
    {w.exercises.map((e, i) => <ExerciseCard key={e.id} past ex={e} data={older} onRestore={(id, set, k) => setW((c) => putBack(c, id, set, k))} first={i === 0} last={i === w.exercises.length - 1} onChange={(x) => setW({ ...w, exercises: w.exercises.map((y) => (y.id === e.id ? x : y)) })} onMove={(d) => mv(i, d)} onRemove={() => setW({ ...w, exercises: tidySupersets(w.exercises.filter((y) => y.id !== e.id)) })} {...ssProps(w, setW, i)} />)}
    <button className="dk" style={{ marginBottom: 16 }} onClick={() => setAdd(true)}>+ Add Exercise</button>
    <Blocks o={w} set={setW} />
    <button className="dk red" onClick={onDelete}>Delete Workout</button>
    {add && <Picker data={data} onAdd={(l) => setW({ ...w, exercises: [...w.exercises, ...l.map((x) => normEx({ ...x, sets: [{}] }))] })} onClose={() => setAdd(false)} />}
  </>)
}

function Session({ data, s, setS, timer, rest, onFinish, onDiscard, onSaveSwap, onRule, onCollapse }) {
  const [sure, setSure] = useState(false), [review, setReview] = useState(false), [dur, setDur] = useState(0), [add, setAdd] = useState(false), [cfg, setCfg] = useState(false), [rs, setRs] = useState(false), [ask, setAsk] = useState(false)
  const mode = modeOf(s), [mp, setMp] = useState(false)
  // The mode is fixed from the first ticked working set, for the rest of the workout
  const upd = (id, x) => setS({ ...s, ...(x.sets.some((r) => r.done && !r.warm) ? { modeLocked: true } : {}), exercises: s.exercises.map((e) => (e.id === id ? x : e)) })
  const setMode = (m) => { const o = applySessionOverride(revertSessionOverride(s.exercises), m); setS({ ...s, sessionMode: m, overrideMeta: o.overrideMeta, exercises: o.exercises }) }
  const restore = (id) => setS({ ...s, exercises: s.exercises.map((e) => (e.id === id ? { ...e, optional: false } : e)), overrideMeta: { ...s.overrideMeta, optionalExerciseIds: (s.overrideMeta?.optionalExerciseIds || []).filter((x) => x !== id) } })
  const mv = (i, d) => { const a = [...s.exercises], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setS({ ...s, exercises: a }) }
  const wd = (e) => e.sets.filter((x) => x.done && !x.warm)
  const vol = s.exercises.reduce((a, e) => a + wd(e).reduce((b, x) => b + setVol(e, x, eff(data)), 0), 0), setsDone = s.exercises.reduce((a, e) => a + (getWarmCount() ? e.sets.filter((x) => x.done).length : wd(e).length), 0)
  const medals = s.exercises.flatMap((e) => detect(data, marked(data, e), eff(data))), hits = hitList(data, s.exercises), records = hits.length + otherMedals(medals, hits).length, readiness = readinessOf(data.daily, today())
  const lit = {}; s.exercises.forEach((e) => { if (wd(e).length) [e.muscle, ...(e.secondary || [])].forEach((m, i) => { const id = toId(m); if (id) lit[id] = Math.max(lit[id] || 0, i ? 2 : 3) }) })
  const toReview = () => { setAsk(false); setDur(timer.elapsed); setReview(true); scrollTop() }
  const open = s.exercises.filter((e) => !e.optional).flatMap((e) => { const h = hintsOf(e, prevOf(data, e.name, mode)); return e.sets.map((x, i) => (x.done ? null : acceptSet(e, x, h[i]))).filter(Boolean) }), noData = open.filter((x) => x.miss.length).length
  const anything = s.exercises.some((e) => e.sets.some((x) => x.done)) || Object.values(s.conditioning).some(filled) || filled(s.mobility) || filled(s.sauna)
  const completeAll = () => { setS({ ...s, exercises: s.exercises.map((e) => { if (e.optional) return e; const h = hintsOf(e, prevOf(data, e.name, mode)); return { ...e, sets: e.sets.map((x, i) => { if (x.done) return x; const a = acceptSet(e, x, h[i]); return a.miss.length ? x : { ...a.row, done: true } }) } }) }); toReview() }
  if (review) return <Review s={s} setS={setS} data={data} hits={hits} medals={medals} prevMedals={data.workouts[0]?.medals?.length || 0} dur={dur} setDur={setDur} onSave={() => onFinish(dur)} onBack={() => { setReview(false) }} />
  return (<>
    <Head title={<ModeTitle title={s.title} mode={mode} skip={!!s.skipProgression} locked={!!s.modeLocked} onClick={() => setMp(true)} />} back="Collapse workout" onBack={onCollapse} action="Finish" onAction={() => (open.length ? setAsk(true) : toReview())} />
    <section className="card hero"><div><span>Duration</span><b>{clock(timer.elapsed)}</b></div><div><span>Volume</span><b>{Math.round(vol).toLocaleString('en')} kg</b></div><div><span>Sets</span><b>{setsDone}</b></div></section>
    {s.exercises.map((e, i) => e.optional ? <section className="card optcard" key={e.id}><ExThumb e={e} media={data.muscleMedia} size={40} /><span className="grow"><Name name={e.name} /><small className="mut">Optional · {((c) => `${c} set${c === 1 ? '' : 's'}`)(e.sets.filter((x) => !x.warm).length)}</small></span><button className="slim" onClick={() => restore(e.id)}>Restore</button></section> : <ExerciseCard key={e.id} live mode={mode} readiness={readiness} hits={hitsOf(data, e)} onRule={onRule} skipAll={!!s.skipProgression} onRest={rest.start} ex={e} data={data} onRestore={(id, set, k) => setS((c) => putBack(c, id, set, k))} tid={s.tid} first={i === 0} last={i === s.exercises.length - 1} onChange={(x) => upd(e.id, x)} onMove={(d) => mv(i, d)} onRemove={() => setS({ ...s, exercises: tidySupersets(s.exercises.filter((y) => y.id !== e.id)) })} {...ssProps(s, setS, i)}
      onSetDone={(ex, d) => { if (d && n(ex.restSeconds) > 0) rest.start(n(ex.restSeconds)); else if (d) unlockAudio() }} onSaveSwap={onSaveSwap} />)}
    <button className="addx" onClick={() => setAdd(true)}>+ Add Exercise</button>
    <div className="chips"><button className="chip" onClick={() => setRs(true)}>Rest timer</button><button className={'chip' + (s.iv ? ' on' : '')} onClick={() => setS({ ...s, iv: s.iv ? null : { work: 10, rest: 90, rounds: 10, acc: 0, start: null } })}>Interval timer</button></div>
    {s.iv && <IntervalTimer s={s} setS={setS} />}
    <Blocks o={s} set={(o) => setS(o)} />
    {Object.keys(lit).length > 0 && <section className="card wbc"><div className="row between"><h2>Muscles this session</h2>{records > 0 && <Status c="optimal">{records} PR{records === 1 ? '' : 's'}</Status>}</div><BodyPair levels={lit} /></section>}
    <div className="row2"><button className="dk" onClick={() => setCfg(true)}>Settings</button><button className="dk red" onClick={() => setSure(true)}>Discard Workout</button></div>
    <RestBar rest={rest} clock={clock} />
    {sure && <Sheet title="Discard this workout?" onClose={() => setSure(false)}><p className="mut">Nothing from this session will be saved.</p><button className="addx" onClick={() => setSure(false)}>Keep going</button><button className="dk red" onClick={onDiscard}>Discard workout</button></Sheet>}
    {add && <Picker data={data} onAdd={(l) => setS({ ...s, exercises: [...s.exercises, ...l.map((x) => { const nt = data.notes?.[x.exerciseId] || ''; return normEx({ ...x, ...lastSetup(data, x.name), note: nt, note0: nt, restSeconds: restFor(x.name, getDefRest()), sets: [{}] }) })] })} onClose={() => setAdd(false)} />}
    {cfg && <SettingsSheet onClose={() => setCfg(false)} />}
    {ask && <Sheet title={open.length === 1 ? '1 set is not ticked' : `${open.length} sets are not ticked`} onClose={() => setAsk(false)}>
      <p className="mut">{noData === open.length ? 'They have no numbers yet, so they cannot be completed for you.' : 'Complete all uses the numbers you entered, or the grey ones from last time.' + (noData ? ` ${noData} without any numbers will be left out.` : '')}</p>
      {noData < open.length && <button className="addx" onClick={completeAll}>Complete all</button>}
      {anything && <button className="dk wide2" onClick={toReview}>Discard them</button>}
      <button className="dk wide2" onClick={() => setAsk(false)}>Go back</button></Sheet>}
    {mp && <Sheet title="Session mode" onClose={() => setMp(false)}><ModePicker mode={mode} locked={!!s.modeLocked} onPick={setMode} tips={easyTips(data)} /><SkipSwitch on={s.skipProgression} set={(v) => setS({ ...s, skipProgression: v })} /><button className="addx" onClick={() => setMp(false)}>Done</button></Sheet>}
    {rs && <Sheet title="Start a rest" onClose={() => setRs(false)}><div className="grid3">{[30, 60, 90, 120, 180, 240].map((v) => <button key={v} className="btn" onClick={() => { rest.start(v); setRs(false) }}>{RLBL[v]}</button>)}</div><p className="mut small" style={{ marginTop: 14 }}>Set a rest time on an exercise to start it automatically with every ticked set.</p></Sheet>}
  </>)
}

export default function App() {
  const [tab, setTab] = useState('Today'), [data, setData] = useState(null), [status, setStatus] = useState(isCloud ? 'offline' : 'local')
  const [session, setSession] = useLocal('wos-session', null), [mini, setMini] = useLocal('wos-mini', false)
  const [name, setName] = useLocal('wos-name', '')
  const [edit, setEdit] = useLocal('wos-edit', null), [editBase, setEditBase] = useLocal('wos-edit-base', ''), [leave, setLeave] = useState(false), [summary, setSummary] = useState(null), [queue, setQueue] = useState(queueInfo), [qSheet, setQSheet] = useState(false), [toast, setToast] = useState(null), [exName, setExName] = useState(null), [statSub, setStatSub] = useState('History'), [profSub, setProfSub] = useState('Body')
  const [wEdit, setWEdit] = useLocal('wos-wedit', null), [wBase, setWBase] = useLocal('wos-wedit-base', ''), [tplDiff, setTplDiff] = useState(null), [starting, setStarting] = useState(null), [restored, setRestored] = useState(null), [logAt, setLogAt] = useState(null), [view, setView] = useState(null), [, setDay] = useState(today), [manage, setManage] = useState(null), [kill, setKill] = useState(null)
  const timer = useTimer(), rest = useRest(), update = useUpdate(), lastPull = useRef(0)
  useWakeLock(!!session)
  useKeyboard()
  // A new day begins while the app is open: show the new plan
  useEffect(() => { const f = () => setDay(today()), t = setInterval(f, 20000); document.addEventListener('visibilitychange', f); try { localStorage.removeItem('wos-goals') } catch { /* old manual ticks, no longer used */ } return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [])
  useEffect(() => { if (session && session.exercises.some((e) => !Array.isArray(e.sets) || e.sets.some((x) => !x.id || !x.type))) setSession({ ...session, exercises: session.exercises.map(normEx) }) }, [])
  // Open instantly from the phone's copy, then bring in the cloud copy. A cloud result is skipped if something was saved while it loaded.
  const seq = useRef(0), fromCloud = useRef(!isCloud), pulling = useRef(false)
  const hydrate = (raw, seed) => { let d = { templates: [], recoveryTemplates: [], dailyGoals: {}, ...raw }; const r = reconcile(d.templates.map(normTpl), d.schedule); d = byExId({ ...d, templates: r.templates, schedule: r.schedule })
    if (seed) { r.changed.forEach(pushTemplate); if (r.scheduleChanged) pushSchedule(r.schedule) } // sent only when the newest data is loaded
    if (seed && !d.recSeeded) { d = { ...d, recSeeded: true, recoveryTemplates: d.recoveryTemplates.length ? d.recoveryTemplates : [SEED_REC] }; if (d.recoveryTemplates[0] === SEED_REC) pushRecTemplate({ ...SEED_REC, sort_order: 0 }) }
    return d }
  // After a failed write: try again to store the newest data and the queue
  const keepOnPhone = () => { if (storageState().failing && latest.current) { saveLocal(latest.current); persistQueue() } }
  const pull = async () => { if (pulling.current) return; pulling.current = true
    try { const at = seq.current, r = await load(), ok = r.status !== 'offline'
      if (!ok) { setStatus('offline'); setData((d) => d || hydrate(r.data, false)) }
      else if (seq.current === at) { const d = hydrate(r.data, true); setData(d); saveLocal(d); setStatus(r.status); fromCloud.current = true; lastPull.current = Date.now() }
    } finally { pulling.current = false }
    if (queueInfo().items.length) flushQueue() }
  useEffect(() => {
    if (hasLocal()) setData(hydrate(readLocal(), !isCloud))
    pull(); if (!isCloud) return undefined
    const off = onQueue((q) => { setQueue(q); if (!q.items.length && fromCloud.current) setStatus('cloud'); else if (q.items.length && q.error) setStatus('offline') })
    const retry = () => { if (document.visibilityState !== 'visible') return; keepOnPhone(); if (!fromCloud.current || Date.now() - lastPull.current > 300000) pull(); else if (queueInfo().items.length) flushQueue() }
    window.addEventListener('online', retry); document.addEventListener('visibilitychange', retry); const t = setInterval(retry, 30000)
    return () => { off(); window.removeEventListener('online', retry); document.removeEventListener('visibilitychange', retry); clearInterval(t) } }, [])
  // ---------- Garmin ----------
  const [gBusy, setGBusy] = useState(false), [gNote, setGNote] = useState(null)
  // Reads what the server stored and lays it over the newest data on the phone
  const refreshGarmin = async () => { const r = await loadGarmin(), cur = latest.current; if (r && cur) commit({ ...cur, daily: mergeDaily(cur.daily, r.daily), garminActivities: mergeActivities(cur.garminActivities, r.activities) }) }
  const runGarmin = async (o, quiet) => { if (!quiet) setGNote(null); setGBusy(true)
    try { const r = await syncGarmin(o), other = r.project && cloudUrl && r.project !== new URL(cloudUrl).host; if (r.ok) await refreshGarmin()
      if (!quiet) setGNote(other ? { ok: false, text: 'Vercel saved to a different Supabase project than this phone uses. Check SUPABASE_URL in Vercel.' } : { ok: r.ok, text: r.text, detail: r.detail }) } finally { setGBusy(false) } }
  // On open and on return to the app, at most every 2 hours. It waits for the cloud copy, so a recent sync by the daily job is seen.
  useEffect(() => { if (!isCloud || status !== 'cloud') return undefined
    const f = () => { if (document.visibilityState === 'visible' && navigator.onLine !== false && getPrefs().garminAutoSync !== false && !syncing() && latest.current && autoDue(latest.current)) runGarmin({ days: 2, activityLimit: 10 }, true) }
    const t = setTimeout(f, 1500); document.addEventListener('visibilitychange', f); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', f) } }, [status])
  // Unfinished edits survive a reload
  useEffect(() => { if (wEdit && JSON.stringify(wEdit) === wBase) setWEdit(null) }, [])
  useEffect(() => { if (!edit) return; if (JSON.stringify(edit) === editBase) setEdit(null); else if (!session) { setTab('Templates'); say('Your unsaved template was restored.') } }, [])
  const tt = useRef(0), latest = useRef(null) // latest: newest data for actions that run later, such as Undo
  const say = (msg, kind = 'ok', undo) => { clearTimeout(tt.current); setToast({ msg, kind, undo }); tt.current = setTimeout(() => setToast(null), kind === 'ok' ? 3500 : kind === 'medal' || kind === 'undo' ? 5000 : 7000) }
  if (!data) return <div className="boot">Loading</div>

  latest.current = data
  const commit = (next) => { seq.current++; latest.current = next; setData(next); saveLocal(next) }
  // true = synced, 'device' = optional SQL not run yet, anything else = waiting in the queue
  const sync = (r, m) => say(r === true ? m : r === 'device' ? m + ' Kept on this phone only until you run the latest SQL.' : m + (queueInfo().unsaved.length ? ' Not saved on this phone. Keep the app open.' : ' Waiting to sync.'), r !== true && queueInfo().unsaved.length ? 'err' : 'ok')

  // Templates with exercises ask for the session mode first. Everything else starts right away.
  const start = (t, mode) => {
    if (session) { say('Finish or discard this workout first.', 'err'); return setMini(false) }
    if (t?.exercises?.length && !mode) return setStarting(t)
    setStarting(null)
    const { exercises, overrideMeta } = applySessionOverride((t?.exercises || []).map((e0) => { const e = normEx(e0); return { ...e, id: uid(), tx: e0.id, done: false, restSeconds: restFor(e.name, e.restSeconds), note: e.note || data.notes?.[exId(e.name)] || '', note0: e.note || data.notes?.[exId(e.name)] || '', sets: e.sets.map((x) => normSet({ ...x, id: uid(), done: false })) } }), mode)
    setSession({ startedAt: new Date().toISOString(), sessionMode: mode || 'standard', overrideMeta, tid: t?.id || null, title: t?.name || 'Quick session', session_type: t?.session_type || 'Strength', exercises, conditioning: JSON.parse(JSON.stringify(t?.conditioning || {})),
      mobility: t?.mobility ? { ...t.mobility } : null, sauna: t?.sauna ? { ...t.sauna } : null, notes: '', resting_hr: '', rpe: '' })
    timer.reset(); timer.start(); setMini(false); unlockAudio(); scrollTop()
  }
  const openEdit = (t) => { setEdit(t); setEditBase(JSON.stringify(t)); scrollTop() }
  const closeEdit = () => { setEdit(null); setLeave(false); scrollTop() }
  const tryClose = () => (JSON.stringify(edit) === editBase ? closeEdit() : setLeave(true))
  const saveTemplate = async (t) => {
    if (!t.name.trim()) return say('Give the template a name.', 'err')
    const old = data.templates.find((x) => x.id === t.id), ex = !!old, tpl = withFormerName({ ...t, name: t.name.trim(), days: normDays(t.days) }, old)
    commit({ ...data, templates: ex ? data.templates.map((x) => (x.id === t.id ? tpl : x)) : [...data.templates, tpl] }); setEdit(null)
    sync(await pushTemplate(tpl), 'Template saved.')
  }
  const dupTemplate = (t) => saveTemplate({ ...JSON.parse(JSON.stringify(t)), id: uid(), name: copyName(t.name, data.templates), formerNames: [], days: [], exercises: t.exercises.map((e) => ({ ...e, id: uid() })) })
  const delTemplate = async (id) => { const cur = latest.current, rows = Object.values(cur.dailyGoals || {}).filter((g) => mentions(g.plan, id)).map((g) => ({ ...g, plan: forget(g.plan, id) }))
    commit({ ...cur, templates: cur.templates.filter((t) => t.id !== id), dailyGoals: { ...cur.dailyGoals, ...Object.fromEntries(rows.map((g) => [g.goal_date, g])) } }); rows.forEach(pushGoals); sync(await deleteTemplate(id), 'Template deleted.') }
  const setDays = async (id, days) => { const cur = latest.current, t = cur.templates.find((x) => x.id === id); if (!t) return; const tpl = { ...t, days: normDays(days) }
    commit({ ...cur, templates: cur.templates.map((x) => (x.id === id ? tpl : x)) }); sync(await pushTemplate(tpl), `${tpl.name}: ${daysText(tpl.days)}.`) }
  // Typed plan of a weekday. A title that names a template is stored as a weekday of that template.
  const saveWeekday = async (schedule) => { const cur = latest.current, r = reconcile(cur.templates, schedule); commit({ ...cur, templates: r.templates, schedule: r.schedule }); const res = await Promise.all([pushSchedule(r.schedule), ...r.changed.map(pushTemplate)]); sync(res.find((x) => x !== true) || true, 'Schedule saved.') }

  const saveProfile = async (p0) => { const p = { ...p0, training_block: data.profile?.training_block, progressionPrefs: data.profile?.progressionPrefs } // edited elsewhere, never by this form
    setName(p.name || ''); commit({ ...data, profile: p, bodyweight: n(p.weight_kg) || data.bodyweight }); sync(await pushProfile(p), 'Profile saved.') }
  const savePref = async (name, patch) => { const cur = latest.current, id = exId(name), map = cur.profile?.progressionPrefs || {}, profile = { ...cur.profile, progressionPrefs: { ...map, [id]: { ...map[id], ...patch } } }
    commit({ ...cur, profile }); sync(await pushProfile(profile), patch.plateauDismissedAt ? 'Dismissed. Counting starts again.' : 'Progression rule saved.') }
  const saveDaily = async (patch) => {
    const date = today(), send = { ...patch, date, updated_at: new Date().toISOString() }; delete send.source
    if (patch.steps !== undefined) send.source = patch.source || 'manual'
    const rd = readiness({ ...(data.daily?.[date] || {}), ...send }); if (rd !== null) send.readiness_score = rd
    const row = { ...(data.daily?.[date] || {}), ...send }
    const next = { ...data, daily: { ...data.daily, [date]: row } }
    if (patch.bodyweight_kg) { next.bodyweight = n(patch.bodyweight_kg); next.profile = { ...data.profile, weight_kg: n(patch.bodyweight_kg) } }
    commit(next); if (patch.bodyweight_kg) pushProfile(next.profile)
    sync(await pushDaily(send), 'Saved.')
  }
  const saveMedia = async (m, url) => { const mm = { ...(data.muscleMedia || {}) }; if (url) mm[m] = url; else delete mm[m]; commit({ ...data, muscleMedia: mm }); sync(await pushMedia(m, url), url ? 'Image saved.' : 'Default avatar restored.') }
  const importWorkouts = async (ws, err) => {
    if (err || !ws.length) return say(err || 'No activities found in that file.', 'err')
    const full = ws.map((w) => ({ id: uid(), exercises: [], mobility: null, sauna: null, pr_count: 0, medals: [], resting_hr: null, rpe: null, created_at: new Date().toISOString(), ...w }))
    commit({ ...data, workouts: [...full, ...data.workouts].sort((a, b) => b.workout_date.localeCompare(a.workout_date) || b.created_at.localeCompare(a.created_at)) })
    let r = true; for (const w of full) { const x = await pushWorkout(w, {}); if (x !== true) r = x }
    sync(r, `Imported ${full.length} Garmin activit${full.length > 1 ? 'ies' : 'y'}.`)
  }
  // ---------- Saved workouts: edit, delete, restore ----------
  const openWorkout = (w) => { const d = toDraft(w); setManage(null); setWEdit(d); setWBase(JSON.stringify(d)); scrollTop() }
  const closeWorkout = () => { setWEdit(null); setLeave(false); scrollTop() }
  const idsOf = (...ws) => new Set(ws.flatMap((w) => (w?.exercises || []).map((e) => exId(e.name))))
  // Applies a changed workout list: corrects medals and records for these exercises, saves, and queues every row that changed
  const settle = async (workouts, ids, direct) => {
    const r = rebuild(workouts, ids, data), prs = { ...data.prs }; ids.forEach((id) => { if (r.recs[id]) prs[id] = r.recs[id]; else delete prs[id] })
    commit({ ...data, workouts: r.workouts, prs })
    const push = [...new Set([...direct, ...r.changed.map((w) => w.id)])].map((id) => r.workouts.find((w) => w.id === id)).filter(Boolean)
    const res = await Promise.all([...push.map(replaceWorkout), ...[...ids].map((id) => pushRecord(id, r.recs[id] || null))]); return res.find((x) => x !== true) || true }
  const saveWorkout = async () => {
    const old = data.workouts.find((w) => w.id === wEdit.id), { dur, ...d } = wEdit, secs = secsOf(dur), bw = bwOf(d, data); let left = 0
    const exercises = d.exercises.map((e) => ({ ...e, name: e.name.trim(), done: true, sets: e.sets.filter((x) => { const ok = (x.sig === setSig(e, x) && x.volume != null) || !(NEED[e.mode] || NEED.weight).some((k) => String(x[k] ?? '').trim() === ''); if (!ok) left++; return ok }).map(({ sig, ...x }) => ({ ...x, done: true, volume: sig === setSig(e, x) && x.volume != null ? x.volume : setVol(e, x, bw) })) })).filter((e) => e.name && e.sets.length)
    const conditioning = Object.fromEntries(Object.entries(d.conditioning || {}).filter(([, v]) => filled(v)))
    if (!exercises.length && (old?.exercises || []).length && !Object.keys(conditioning).length) return say('Keep at least one set, or delete the workout.', 'err')
    const w = { ...d, title: d.title.trim() || d.session_type, rpe: d.rpe ? n(d.rpe) : null, duration_seconds: secs, session_load: Math.round(secs / 60 * n(d.rpe)) || null, exercises, conditioning, mobility: filled(d.mobility) ? d.mobility : null, sauna: filled(d.sauna) ? d.sauna : null }
    closeWorkout(); sync(await settle([...data.workouts.filter((x) => x.id !== w.id), w], idsOf(old, w), [w.id]), 'Workout updated.' + (left ? ` ${left} empty set${left === 1 ? ' was' : 's were'} left out.` : '')) }
  const removeWorkout = async (w) => { setKill(null); if (wEdit) closeWorkout()
    const gone = deleteWorkout(w), r = await settle(data.workouts.filter((x) => x.id !== w.id), idsOf(w), []), g = await gone; sync(g === true ? r : g, 'Workout deleted.') }
  // ---------- Backup ----------
  const retryStorage = () => { saveLocal(latest.current); persistQueue(); Object.entries({ 'wos-session': session, 'wos-edit': edit, 'wos-wedit': wEdit }).forEach(([k, v]) => { if (storageState().keys.includes(k)) safeSet(k, JSON.stringify(v)) }) }
  const stored0 = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? undefined } catch { return undefined } }
  const phoneSettings = () => ({ rest_by_exercise: restMem(), default_rest: stored0('wos-defrest'), warmups_in_count: stored0('wos-warmcount'), preferences: stored0('wos-prefs'), plates: stored0('wos-plates') })
  const exportBackup = () => { dlFile(`workout-os-backup-${today()}.json`, JSON.stringify(buildBackup(latest.current, { version: VERSION, name, phone: phoneSettings(), ...(session ? { active_workout: session } : {}) }), null, 2), 'application/json'); say('Backup created.') }
  const restore = async (j) => {
    const cur = latest.current, m = mergeBackup(cur, j, { ...phoneSettings(), name }); if (!m) return say('That file is not a Workout OS backup.', 'err')
    const ts = m.templates.map(normTpl), ids = idsOf(...m.workouts), r = rebuild([...m.workouts, ...cur.workouts], ids, cur), prs = { ...cur.prs }; ids.forEach((id) => { if (r.recs[id]) prs[id] = r.recs[id] })
    const rec = mergeRecords(m.records, prs, r.workouts), dailyNext = { ...cur.daily }; Object.entries(m.daily).forEach(([d, x]) => { dailyNext[d] = { ...(cur.daily?.[d] || {}), ...x } }); Object.assign(prs, rec.records)
    const report = [...m.report.slice(0, 1), { name: 'Records', added: Object.keys(rec.records).length, kept: rec.kept, invalid: rec.bad, extra: ids.size ? 'others recalculated from workouts' : '', absent: !m.hasRecords }, ...m.report.slice(1)]
    const linked = reconcile([...cur.templates, ...ts], m.schedule), sent = new Set([...ts, ...linked.changed].map((t) => t.id)); m.schedule = linked.schedule
    commit({ ...cur, garminActivities: mergeActivities(m.garmin, cur.garminActivities), workouts: r.workouts, prs, templates: linked.templates, recoveryTemplates: [...(cur.recoveryTemplates || []), ...m.recovery], daily: dailyNext, dailyGoals: { ...cur.dailyGoals, ...m.goals }, notes: { ...cur.notes, ...Object.fromEntries(m.notes) }, profile: m.profile, bodyweight: n(m.profile.weight_kg) || cur.bodyweight, schedule: m.schedule, muscleMedia: { ...(cur.muscleMedia || {}), ...Object.fromEntries(m.images) } })
    if (m.name) setName(m.name)
    if (Object.keys(m.rest).length) safeSet('wos-rest-by', JSON.stringify({ ...restMem(), ...m.rest }))
    Object.entries({ default_rest: 'wos-defrest', warmups_in_count: 'wos-warmcount', preferences: 'wos-prefs', plates: 'wos-plates' }).forEach(([k, key]) => { if (k in m.settings) safeSet(key, JSON.stringify(m.settings[k])) }); window.dispatchEvent(new Event('wos-prefs'))
    if (j.active_workout && !session && Array.isArray(j.active_workout.exercises)) { setSession({ notes: '', rpe: '', resting_hr: '', ...j.active_workout, conditioning: j.active_workout.conditioning || {}, exercises: j.active_workout.exercises.filter((e) => e?.name).map(normEx) }); setMini(true); timer.reset(); timer.start(); report.push({ name: 'Workout in progress', added: 1, kept: 0, invalid: 0 }) }
    setRestored(report)
    const push = new Set([...m.workouts, ...r.changed].map((w) => w.id)), recIds = new Set([...[...ids].filter((id) => r.recs[id]), ...Object.keys(rec.records)])
    const res = await Promise.all([...r.workouts.filter((w) => push.has(w.id)).map(replaceWorkout), ...[...recIds].map((id) => pushRecord(id, prs[id])), ...linked.templates.filter((t) => sent.has(t.id)).map(pushTemplate), ...m.recovery.map((t, i) => pushRecTemplate({ ...t, sort_order: (cur.recoveryTemplates || []).length + i })), ...Object.entries(m.daily).map(([d, x]) => pushDaily({ ...x, date: d })), ...Object.values(m.goals).map(pushGoals),
      ...(m.profileChanged ? [pushProfile(m.profile)] : []), ...(m.scheduleChanged || linked.scheduleChanged ? [pushSchedule(m.schedule)] : []), ...m.images.filter(([, u]) => u.startsWith('data:')).map(([k, u]) => pushMedia(k, u)), pushNotes(m.notes.map(([k, v]) => ({ exercise_name: r.recs[k]?.exercise_name || k, note: v })))])
    sync(res.find((x) => x !== true) || true, 'Backup restored.') }
  const blankRow = (date) => ({ goal_date: date, protocol_title: '', items: [], tpl_ids: [], logged: false })
  const mutGoals = async (fn, date = today()) => { const d = latest.current, row = fn(d.dailyGoals?.[date] || blankRow(date)); commit({ ...d, dailyGoals: { ...d.dailyGoals, [date]: row } }); return pushGoals(row) }
  // One stored row on a date. A scheduled protocol gets its own stored item the first time it is changed.
  const putRow = (row, date) => { const it = stored(row, uid()); return mutGoals((c) => ({ ...c, items: c.items.some((i) => i.id === it.id) ? c.items.map((i) => (i.id === it.id ? it : i)) : [...c.items.filter((i) => !(it.pid && i.pid === it.pid)), it] }), date) }
  const rday = { toggle: (r, date = today()) => putRow({ ...r, done: !r.done }, date),
    save: async (date, r) => { setLogAt(null); const old = r.pid && !r.id && recoveryOn(latest.current, date).find((x) => x.pid === r.pid); if (old) return say(`${old.title} is already on that day.`, 'err'); sync(await putRow({ ...r, id: r.id || uid() }, date), r.id ? 'Recovery updated.' : 'Recovery added.') },
    del: (date, r) => { setLogAt(null); const undo = latest.current.dailyGoals?.[date]?.items.find((i) => i.id === r.id)
      const gone = r.kind === 'proto' ? { ...r, skipped: true, done: false } : null; if (gone) putRow(gone, date); else mutGoals((c) => ({ ...c, items: c.items.filter((i) => i.id !== r.id) }), date)
      say('Recovery removed.', 'undo', () => mutGoals((c) => { const l = c.items.filter((i) => (r.pid ? i.pid !== r.pid : i.id !== r.id)); return { ...c, items: undo ? [...l, undo] : l } }, date)) } }
  // Quick log: a normal workout row without exercises, so it never touches lifted volume or records
  const logSession = async (f) => { const now = new Date(), at = f.date === today() ? now : new Date(`${f.date}T${{ Morning: '08', Afternoon: '14', Evening: '19' }[f.slot] || '12'}:00`), base = { duration_min: String(f.min), ...(f.rpe ? { rpe: String(f.rpe) } : {}) }, r = f.rounds ? String(f.rounds) : ''
    const conditioning = { Boxing: { boxing: { ...base, ...(r && { rounds: r }) } }, Swimming: { swim: { ...base, ...(f.distance && { distance_m: String(f.distance) }) } }, Sprints: { sprints: { ...base, ...(r && { sets: '1', reps: r }) } }, 'Plyo / Conditioning': { plyo: { ...base, ...(r && { rounds: r }) } } }[f.kind]
    const w = { id: uid(), workout_date: f.date, title: f.kind, session_type: 'Conditioning', quick: { kind: f.kind, slot: f.slot }, duration_seconds: Math.round(f.min * 60), rpe: f.rpe || null, session_load: f.rpe ? Math.round(f.min * f.rpe) : null, notes: f.notes, exercises: [], conditioning, mobility: null, sauna: null, pr_count: 0, medals: [], created_at: at.toISOString() }
    setLogAt(null); commit({ ...data, workouts: [w, ...data.workouts].sort(byDate) }); sync(await pushWorkout(w, {}), f.kind + ' logged.') }
  const saveBlock = async (b) => { const profile = { ...data.profile, training_block: b }; commit({ ...data, profile }); sync(await pushProfile(profile), b ? 'Block saved.' : 'Block removed.') }
  const recApi = {
    list: data.recoveryTemplates || [],
    save: async (t) => { const l = data.recoveryTemplates || [], tpl = { ...t, title: t.title.trim() }; commit({ ...data, recoveryTemplates: l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? tpl : x)) : [...l, tpl] }); sync(await pushRecTemplate({ ...tpl, sort_order: l.length }), 'Protocol saved.') },
    del: async (id) => { commit({ ...data, recoveryTemplates: (data.recoveryTemplates || []).filter((x) => x.id !== id) }); sync(await deleteRecTemplate(id), 'Protocol deleted.') },
    dup: (t) => recApi.save({ ...JSON.parse(JSON.stringify(t)), id: uid(), title: t.title + ' copy', items: t.items.map((i) => ({ ...i, id: uid() })) }),
    addToday: async (t) => { const cur = data.dailyGoals?.[today()] || blankRow(today()); if (cur.tpl_ids.includes(t.id)) return say("Already in today's plan.", 'err')
      const r = await mutGoals((c) => ({ ...c, logged: false, protocol_title: c.protocol_title ? c.protocol_title + ' + ' + t.title : t.title, tpl_ids: [...c.tpl_ids, t.id], items: [...c.items, ...t.items.map((i) => ({ ...i, id: uid(), done: false }))] }))
      sync(r, `Added ${t.items.length} steps to Today's Plan.`) } }
  const garmin = { last: lastSynced(data), busy: gBusy, note: gNote, run: () => (isCloud ? runGarmin({ days: 7, activityLimit: 25 }) : setGNote({ ok: false, text: 'Connect Supabase first, under Profile, Integrations.' })) }
  // ---------- Today's plan ----------
  const plan = getDayPlanWithStatus(today(), data)
  const changePlan = async (fn, msg) => { const date = today(), row = latest.current.dailyGoals?.[date] || blankRow(date), next = fn(cleanPlan(row.plan)); const res = await mutGoals((c) => ({ ...c, plan: next }), date); if (msg || queueInfo().unsaved.length) sync(res, msg || 'Plan changed.') }
  const startItem = (i) => (session && session.tid && session.tid === i.templateId ? (setMini(false), scrollTop()) : start(i.template || { name: i.title, session_type: i.session_type, exercises: [] }))
  const planApi = { start: startItem, view: (w) => setView(w.id), empty: () => start(null), quick: () => setLogAt({ date: today() }),
    swap: (i, t) => changePlan((p) => swapItem(p, i, t.id), `${t.name} replaces ${i.title} today.`), add: (t) => { const i = plan.items.find((x) => x.templateId === t.id) // finished once already: just start a second session
      if (!i) changePlan((p) => addItem(p, t.id), session ? `${t.name} added to today.` : ''); else if (i.status === 'skipped') changePlan((p) => restoreItem(p, i), session ? `${t.name} is back on today's plan.` : '')
      if (!session) start(t); else if (i) say('Finish or discard this workout first.', 'err') },
    skip: (l) => changePlan((p) => skipItems(p, l), l.length === 1 ? `${l[0].title} skipped today.` : 'Today is a rest day.'), restore: (i) => changePlan((p) => restoreItem(p, i), `${i.title} is back on today's plan.`), reset: () => changePlan(() => null, "Today's plan is back to your schedule.") }
  const goalRow = data.dailyGoals?.[today()], logged = !!goalRow?.logged && data.workouts.some((w) => w.workout_date === today() && w.session_type === 'Recovery') // false again when that session is deleted
  const viewing = view && data.workouts.find((w) => w.id === view)
  const gApi = { row: goalRow && { ...goalRow, logged }, rows: recoveryOn(data, today(), true), addTemplate: recApi.addToday,
    toggle: (r) => rday.toggle(r),
    addStep: (title) => mutGoals((c) => ({ ...c, logged: false, items: [...c.items, { id: uid(), title, duration: '', category: 'custom', note: '', done: false }] })),
    log: async (mins, rpe, note) => { const date = today(), row = { ...(data.dailyGoals?.[date] || blankRow(date)), logged: true }
      const w = { id: uid(), workout_date: date, title: row.protocol_title || 'Recovery session', session_type: 'Recovery', duration_seconds: Math.round(mins * 60), rpe: rpe || null, session_load: rpe ? Math.round(mins * rpe) : null,
        notes: [note, 'Completed: ' + recoveryOn(data, date, true).filter((i) => i.done).map((i) => i.title).join(', ')].filter(Boolean).join('. '), exercises: [], conditioning: {}, mobility: null, sauna: null, pr_count: 0, medals: [], created_at: new Date().toISOString() }
      commit({ ...data, workouts: [w, ...data.workouts].sort(byDate), dailyGoals: { ...data.dailyGoals, [date]: row } }); pushGoals(row); sync(await pushWorkout(w, {}), 'Recovery session logged.') } }
  const saveNote = async (nm, note) => { commit({ ...data, notes: { ...data.notes, [exId(nm)]: note } }); sync(await pushNotes([{ exercise_name: nm, note }]), 'Note saved.') }
  const addCustom = async (x) => { const profile = { ...data.profile, custom_exercises: [...(data.profile?.custom_exercises || []).filter((c) => c.id !== x.id), x] }; commit({ ...data, profile }); sync(await pushProfile(profile), 'Custom exercise saved.') }
  const saveSwap = async (tid, tx, x0) => {
    const t = data.templates.find((x) => x.id === tid); if (!t) return say('Template not found.', 'err')
    const tpl = { ...t, exercises: t.exercises.map((e) => (e.id === tx ? normEx({ ...e, incrementKg: undefined, loadMode: undefined, weightMode: undefined, weightModeOverride: x0.weightModeOverride, setupNote: x0.setupNote, name: x0.name, muscle: x0.muscle, secondary: x0.secondary || [], mode: x0.mode, exerciseId: exId(x0.name), sets: e.sets.map((y) => ({ ...y, weight: '', kg: '', ...(x0.mode === e.mode ? {} : { reps: '', sec: '', dist: '', height: '' }) })) }) : e)) }
    commit({ ...data, templates: data.templates.map((x) => (x.id === tid ? tpl : x)) }); sync(await pushTemplate(tpl), 'Template updated with swap.')
  }
  // A rule changed during a workout, for an exercise that has its own rule in the template
  const saveRule = (tid, tx, f) => { const cur = latest.current, t = tid && tx && cur.templates.find((x) => x.id === tid); if (!t) return; const tpl = { ...t, exercises: t.exercises.map((e) => (e.id === tx ? { ...e, ...f } : e)) }; commit({ ...cur, templates: cur.templates.map((x) => (x.id === tid ? tpl : x)) }); pushTemplate(tpl) }
  const ruleEx = exName && (session?.exercises.find((e) => exId(e.name) === exId(exName)) || data.templates.flatMap((t) => t.exercises).find((e) => exId(e.name) === exId(exName) && (hasOwnRule(e) || e.weightModeOverride)))
  const ruleTpl = ruleEx && data.templates.find((t) => (ruleEx.tx ? t.id === session?.tid : t.exercises.includes(ruleEx)))
  const updateTemplate = async (k) => { if (k === 'keep') return; const t = data.templates.find((x) => x.id === tplDiff.t.id); if (!t) return say('Template not found.', 'err')
    const tpl = k === 'all' ? applyAll(t, tplDiff.logged, uid) : applyNumbers(t, tplDiff.logged); commit({ ...data, templates: data.templates.map((x) => (x.id === t.id ? tpl : x)) }); sync(await pushTemplate(tpl), 'Template updated.') }
  const finish = (secs) => {
    const s = session, date = workoutDay(s.startedAt), prs = { ...data.prs }, changed = {}, medals = [], nn = { ...(data.notes || {}) }, nrows = []
    const mode = modeOf(s), planRest = Object.fromEntries(revertSessionOverride(s.exercises).map((e) => [e.id, e.restSeconds]))
    const exercises = s.exercises.map(({ ov, optional, hint, ...e }) => marked(data, { ...e, name: e.name.trim(), sets: e.sets.filter((x) => x.done).map(({ pin, typed, ...x }) => x) })).filter((e) => e.name && e.sets.length).map((e) => {
      const ms = detect(data, e, eff(data)), k = exId(e.name), p0 = prs[k]
      medals.push(...ms)
      const sets = e.sets.map((x) => ({ ...x, volume: setVol(e, x, eff(data)) })), ws = sets.filter(real), top = Math.max(0, ...ws.map((x) => x.volume))
      if (ws.length && top > 0) {
        const b = ws.find((x) => x.volume === top), better = !p0 || top > p0.best_set_volume
        prs[k] = { ...(p0 || {}), exercise_name: e.name, best_set_volume: better ? top : p0.best_set_volume, best_weight_kg: better ? n(b.weight) : p0.best_weight_kg, best_reps: better ? n(b.reps) : p0.best_reps,
          achieved_at: better ? date : p0.achieved_at, best_exercise_volume: Math.max(ws.reduce((a, x) => a + x.volume, 0), p0?.best_exercise_volume || 0),
          last_pr_type: ms.length ? ms[0].type : p0?.last_pr_type || null, medal_count: (p0?.medal_count || 0) + ms.length }
        changed[k] = prs[k]
      }
      if ((e.note || '') !== (e.note0 ?? nn[k] ?? '')) { // only when edited in this workout, so a pinned note is never overwritten by an old template note
        nn[k] = e.note || ''; nrows.push({ exercise_name: e.name, note: e.note || '' }) }
      return { ...e, done: allDone(s.exercises.find((q) => q.id === e.id)), sets: sets.map((x) => ({ ...x, is_pr: ms.length > 0 && real(x) && x.volume === top })) }
    })
    const pc = medals.length

    const conditioning = Object.fromEntries(Object.entries(s.conditioning).filter(([, v]) => filled(v)))
    const mobility = filled(s.mobility) ? s.mobility : null, sauna = filled(s.sauna) ? s.sauna : null
    if (!exercises.length && !Object.keys(conditioning).length && !mobility && !sauna) return say('Check off at least one set or fill in a block before finishing.', 'err')
    const overrideMeta = { changedSetsCount: 0, suggestedRestCapSec: null, ...(s.overrideMeta || {}), optionalExerciseIds: s.exercises.filter((e) => e.optional).map((e) => e.id), ...(s.skipProgression ? { skipProgression: true } : {}) }
    const w = { id: uid(), templateId: s.tid || null, sessionMode: mode, overrideMeta, workout_date: date, title: s.title, session_type: s.session_type, resting_hr: n(s.resting_hr) || data.daily?.[date]?.resting_hr || null, rpe: s.rpe ? n(s.rpe) : null,
      notes: s.notes, duration_seconds: secs ?? timer.elapsed, exercises, conditioning, mobility, sauna, pr_count: pc, medals, session_load: Math.round(((secs ?? timer.elapsed) / 60) * n(s.rpe)) || null, intervals: s.iv ? { work: n(s.iv.work), rest: n(s.iv.rest), rounds: n(s.iv.rounds), done: ivStats(s.iv).done } : null, bw_kg: data.bodyweight, bw_counted: data.profile?.bw_in_volume !== false, created_at: new Date().toISOString() }
    commit({ ...data, workouts: [w, ...data.workouts].sort(byDate), prs, notes: nn }); setSession(null); timer.reset(); rest.stop()
    const tpl = s.tid && data.templates.find((t) => t.id === s.tid), logged = exercises.map((e) => ({ ...e, restSeconds: planRest[e.id] ?? e.restSeconds })), d = tpl && exercises.length && (diffTemplate(tpl, logged) || (mode !== 'standard' ? { lines: [], numbers: false } : null)); setTplDiff(d ? { ...d, t: tpl, logged, override: mode !== 'standard' || !!s.skipProgression } : null)
    setSummary(w); scrollTop(); pushWorkout(w, changed); if (nrows.length) pushNotes(nrows)
  }

  const live = !!session && !mini, imm = !!summary || live || !!wEdit || (tab === 'Templates' && !!edit), go = (t, sub) => { if (sub) (t === 'Profile' ? setProfSub : setStatSub)(sub); setTab(t); scrollTop() }
  const banner = <StorageBanner cloud={isCloud} unsaved={queue.unsaved.length} busy={queue.busy} onExport={exportBackup} onRetry={async () => { retryStorage(); await flushQueue(); retryStorage(); if (!storageState().failing && !queueInfo().items.length) say('Everything is saved.') }} />
  return (<ExCtx.Provider value={{ banner, savePref, openEx: setExName, addCustom, say, manage: (w) => { setView(null); setManage(w) }, openLog: setLogAt }}><div className={'app' + (imm ? ' live' : '')}>
    {toast && <div className={'toast ' + toast.kind} role="status">{toast.kind === 'medal' && <Ico n="medal" />}<span className="grow">{toast.msg}</span>{toast.undo && <button onClick={() => { toast.undo(); setToast(null) }}>Undo</button>}</div>}
    {!imm && <header className="topbar"><h1 className={tab === 'Today' ? 'date' : ''}>{tab === 'Today' ? new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) : LBL[tab]}</h1>
      {queue.items.length ? <button className="status mod tap" onClick={() => { flushQueue(); setQSheet(true) }}><i />{queue.items.length} waiting to sync</button> : <span className={'status ' + (status === 'cloud' ? 'opt' : status === 'offline' ? 'mod' : '')}><i />{status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local only'}</span>}</header>}
    {(!imm || summary) && banner}
    <main><ErrorBoundary key={summary ? 'summary' : live ? 'live' : wEdit ? 'edit' : edit && imm ? 'template' : tab} onExit={!imm ? undefined : () => (summary ? setSummary(null) : live ? setMini(true) : wEdit ? closeWorkout() : closeEdit())}>
      {summary ? <Summary w={summary} data={data} queue={queue} diff={tplDiff} onTemplate={updateTemplate} onDone={() => { setSummary(null); setTplDiff(null); go('Today') }} /> : <>
      {live && <Session s={session} setS={setSession} timer={timer} rest={rest} data={data} onCollapse={() => { setMini(true); scrollTop() }} onFinish={finish} onSaveSwap={saveSwap} onRule={saveRule}
        onDiscard={() => { setSession(null); setMini(false); timer.reset(); rest.stop(); say('Workout discarded.') }} />}
      {!live && wEdit && <WorkoutEditor w={wEdit} setW={setWEdit} data={data} onSave={saveWorkout} onCancel={() => (JSON.stringify(wEdit) === wBase ? closeWorkout() : setLeave(true))} onDelete={() => setKill(wEdit)} />}
      {!live && !wEdit && <>
      {tab === 'Today' && <Home data={data} go={go} saveDaily={saveDaily} gapi={gApi} plan={plan} planApi={planApi} running={session?.tid} garmin={garmin} />}
      {tab === 'Templates' && (edit
        ? <><Head title={edit.name || 'New template'} back="Cancel" onBack={tryClose} action="Save" onAction={() => saveTemplate(edit)} /><TemplateEditor t={edit} setT={setEdit} data={data} isNew={!data.templates.some((x) => x.id === edit.id)} onDelete={() => { delTemplate(edit.id); closeEdit() }} onClose={tryClose} />
          </>
        : <Templates data={data} start={start} onEdit={(t) => openEdit(normTpl(JSON.parse(JSON.stringify(t))))} onNew={(d, day) => openEdit({ ...mkT(d), days: typeof day === 'number' ? [day] : [] })} onDup={dupTemplate} onDelete={delTemplate} onDays={setDays} onImport={importWorkouts} rec={recApi} plan={plan} />)}
      {tab === 'Calendar' && <Calendar data={data} saveWeekday={saveWeekday} onDays={setDays} start={startItem} rday={rday} />}
      {tab === 'Stats' && <Stats data={data} sub={statSub} setSub={setStatSub} saveDaily={saveDaily} saveBlock={saveBlock} />}
      {tab === 'Profile' && <Profile garmin={garmin} key={fromCloud.current ? 'cloud' : 'phone'} sec={profSub} setSec={setProfSub} data={data} name={name} queue={queue} status={status} onSave={saveProfile} say={say} onImport={importWorkouts} onMedia={saveMedia} onRestore={restore} onExport={exportBackup} />}
      </>}</>}
    </ErrorBoundary></main>
    {session && !imm && <button className="resume" onClick={() => { setMini(false); scrollTop() }}><i />Resume workout<b>{rest.left > 0 ? 'Rest ' + clock(rest.left) : clock(timer.elapsed)}</b></button>}
    {update && !session && !imm && !queue.unsaved.length && <button className="update" onClick={update}><Ico n="refresh" s={18} />Update ready. Tap to refresh</button>}
    {!imm && <nav>{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} aria-current={t === tab ? 'page' : undefined} onClick={() => go(t)}><Ico n={TAB_ICON[t]} s={25} />{LBL[t]}</button>)}</nav>}
    {qSheet && <Sheet title="Waiting to sync" onClose={() => setQSheet(false)}><p className="mut">{queue.unsaved.length ? 'Some items could not be saved on this phone. Keep the app open until they sync.' : 'Everything here is saved on this phone. It syncs by itself when you are online and the app is open.'}</p>
      {queue.items.map((q) => <div className="pr-row" key={q.id}><b style={{ fontWeight: 500 }}>{q.label}</b>{queue.unsaved.includes(q.id) && <small className="amber" style={{ display: 'block' }}>Only in memory</small>}{q.error && <small className="mut" style={{ display: 'block' }}>{/fetch|load failed|abort|network/i.test(q.error) ? 'No connection' : q.error}</small>}</div>)}
      {!queue.items.length && <p>All synced.</p>}<button className="addx" style={{ marginTop: 14 }} disabled={queue.busy || !queue.items.length} onClick={() => flushQueue()}>{queue.busy ? 'Syncing...' : 'Sync now'}</button></Sheet>}
    {restored && <RestoreReport report={restored} onClose={() => setRestored(null)} />}
    {starting && <StartSheet t={starting} tips={easyTips(data)} onStart={(m) => start(starting, m)} onClose={() => setStarting(null)} />}
    {logAt && <LogSheet at={logAt} today={today()} protocols={data.recoveryTemplates || []} onSession={logSession} onRecovery={rday.save} onDelete={rday.del} onClose={() => setLogAt(null)} />}
    {viewing && <Sheet title="Completed workout" onClose={() => setView(null)}><FeedCard w={viewing} sets media={data.muscleMedia} /></Sheet>}
    {manage && <Sheet title={manage.title || manage.session_type} onClose={() => setManage(null)}><p className="mut">{dayLabel(manage.workout_date)}</p>
      <button className="dk" onClick={() => openWorkout(manage)}>Edit workout</button><button className="dk wide2" onClick={() => { icsFor(manage); setManage(null) }}>Add to iPhone Calendar (.ics)</button><button className="dk red wide2" onClick={() => { setKill(manage); setManage(null) }}>Delete workout</button></Sheet>}
    {kill && <Sheet title="Delete this workout?" onClose={() => setKill(null)}><p className="mut">{kill.title || kill.session_type}, {dayLabel(kill.workout_date)}. This cannot be undone. Personal records set in it will be recalculated.</p>
      <button className="addx" onClick={() => setKill(null)}>Keep it</button><button className="dk red" onClick={() => removeWorkout(kill)}>Delete workout</button></Sheet>}
    {leave && <Sheet title="Discard your changes?" onClose={() => setLeave(false)}><p className="mut">Your edits have not been saved.</p><button className="addx" onClick={() => setLeave(false)}>Keep editing</button><button className="dk red" onClick={wEdit ? closeWorkout : closeEdit}>Discard changes</button></Sheet>}
    <StepperBar rest={rest} clock={clock} />
    {exName && <ExerciseDetailSheet history={eligible(data.workouts, exName)} pref={prefFor(data, exName, ruleEx || { mode: eligible(data.workouts, exName)[0]?.match.mode })} readiness={readinessOf(data.daily, today())} scope={hasOwnRule(ruleEx) && ruleTpl ? `Has its own rule in ${ruleTpl.name}. Saving updates it there too.` : ''} onPref={(p) => { const f = hasOwnRule(ruleEx) ? asFields(p) : ruleEx ? asMode(p) : {}
      if (Object.keys(f).length) { if (session) setSession((c) => (c ? { ...c, exercises: c.exercises.map((e) => (e.id === ruleEx.id ? { ...e, ...f } : e)) } : c)); if (ruleTpl) saveRule(ruleTpl.id, ruleEx.tx || ruleEx.id, f) }
      savePref(exName, ruleEx ? noMode(p) : p) }} key={exName} data={data} name={exName} toId={toId} setText={setLine} onNote={saveNote} onClose={() => setExName(null)} />}
  </div></ExCtx.Provider>)
}
