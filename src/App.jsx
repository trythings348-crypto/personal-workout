import WeeklyBodyCard from './components/WeeklyBodyCard.jsx'
import { AnatomyFigure, AnatomyThumb, LEVEL_LABELS } from './components/AnatomyFigure.jsx'
import { useEffect, useRef, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { isCloud, load, saveLocal, pushWorkout, pushSchedule, pushTemplate, deleteTemplate, pushNotes, pushProfile, pushDaily, pushMedia, cloudUrl, cloudKey, pushRecTemplate, deleteRecTemplate, pushGoals } from './supabaseClient'

/* ---------- helpers ---------- */
const n = (v) => parseFloat(v) || 0
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))
const today = () => new Date().toLocaleDateString('en-CA')
const clock = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (v) => String(v).padStart(2, '0'); return (h ? h + ':' : '') + p(m) + ':' + p(x) }
const key = (s) => s.trim().toLowerCase()
const MUSCLES = ['Abdominals', 'Abductors', 'Adductors', 'Biceps', 'Calves', 'Cardio', 'Chest', 'Forearms', 'Full Body', 'Glutes', 'Hamstrings', 'Lats', 'Lower Back', 'Neck', 'Obliques', 'Quadriceps', 'Shoulders (Front)', 'Shoulders (Side)', 'Shoulders (Rear)', 'Tibialis', 'Traps', 'Triceps', 'Upper Back']
const CANON = { Quads: 'Quadriceps', 'Abs/Core': 'Abdominals', Back: 'Upper Back', Shoulders: 'Shoulders (Front)' }
const canon = (m) => CANON[m] || m
const TYPES = ['Strength', 'Conditioning', 'Recovery', 'Mixed', 'Rest']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const COND = {
  swim: { label: 'Swimming', metric: 'Distance (m)', val: (d) => n(d.distance_m), f: [['distance_m', 'Distance (m)'], ['laps', 'Laps / intervals'], ['duration_min', 'Duration (min)'], ['rpe', 'RPE'], ['equipment', 'Equipment / fins', 't']] },
  run: { label: 'Running', metric: 'Distance (km)', val: (d) => n(d.distance_km), f: [['distance_km', 'Distance (km)'], ['pace', 'Pace (min/km)', 't'], ['duration_min', 'Duration (min)'], ['rpe', 'RPE']] },
  sprints: { label: 'Sprints', metric: 'Total reps', val: (d) => n(d.sets) * n(d.reps), f: [['sets', 'Sets'], ['reps', 'Reps'], ['sprint_sec', 'Sprint (sec)'], ['rest_sec', 'Rest (sec)'], ['rpe', 'RPE'], ['notes', 'Incline / surface', 't']] },
  boxing: { label: 'Boxing', metric: 'Rounds', val: (d) => n(d.rounds), f: [['rounds', 'Rounds'], ['round_min', 'Round (min)'], ['rest_sec', 'Rest (sec)'], ['rpe', 'RPE'], ['notes', 'Drill / bag / spar notes', 't']] },
}
const MOB = [['duration_min', 'Duration (min)'], ['readiness', 'Readiness (1-5)'], ['focus', 'Routine / focus', 't']]
const SAU = [['duration_min', 'Duration (min)'], ['temp_c', 'Temperature (C)'], ['rounds', 'Rounds'], ['recovery', 'Recovery (1-5)'], ['notes', 'Contrast / notes', 't']]
const filled = (o) => Object.values(o || {}).some((v) => String(v).trim() !== '')
const newDraft = () => ({ session_type: 'Strength', resting_hr: '', rpe: '', notes: '', exercises: [], conditioning: {}, mobility: {}, sauna: {} })
const newEx = (muscle) => ({ id: uid(), name: '', muscle, mode: 'weight', image: '', superset: '', sets: [{ weight: '', reps: '', sec: '', drop: false, dropNote: '' }] })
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
  useEffect(() => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }, [k, v])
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
const ICON = {
  Today: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" /></>,
  Log: <path d="M12 5v14M5 12h14" />,
  History: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  Stats: <path d="M5 19V9M12 19V5M19 19v-7" />,
  Schedule: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
}
const Icon = ({ name }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICON[name]}</svg>
const Seg = ({ opts, val, on }) => <div className={'seg' + (opts.length > 3 ? ' tight' : '')}>{opts.map((o) => <button key={o} className={o === val ? 'on' : ''} onClick={() => on(o)}>{o}</button>)}</div>
const Fields = ({ defs, v, set }) => <div className="grid">{defs.map(([k, l, t]) =>
  <label className="f" key={k}><span>{l}</span><input value={v[k] || ''} inputMode={t ? 'text' : 'decimal'} onChange={(e) => set({ ...v, [k]: e.target.value })} /></label>)}</div>

/* ---------- v2 ---------- */
Object.assign(ICON, { Templates: <path d="M5 7h14M5 12h14M5 17h9" />, Calendar: ICON.Schedule, Profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></> })
const AC = '#0A84FF', DIM = '#8e8e93'
const AX = { stroke: '#8e8e93', fontSize: 11, tickLine: false, axisLine: false }
const MODES = ['weight', 'bodyweight', 'timed', 'distance', 'height', 'broad']
const eff = (d) => (d.profile?.bw_in_volume === false ? 0 : d.bodyweight)
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
const pad = (v) => String(v).padStart(2, '0')
const fk = (e) => ({ a: e.mode === 'height' ? 'height' : e.mode === 'distance' || e.mode === 'broad' ? 'dist' : 'weight', b: e.mode === 'timed' || e.mode === 'distance' ? 'sec' : 'reps' })
const fl = (e) => ({ a: e.mode === 'weight' ? 'kg' : e.mode === 'height' ? 'cm' : e.mode === 'distance' || e.mode === 'broad' ? 'm' : '+ kg', b: fk(e).b })
const wVol = (w) => (w.exercises || []).reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.warm ? 0 : s.volume || 0), 0), 0)
const blankSet = () => ({ weight: '', reps: '', sec: '', dist: '', drop: false, dropNote: '', done: false, warm: false, height: '' })
const mkEx = (muscle) => ({ id: uid(), name: '', muscle, mode: 'weight', superset: '', sets: [blankSet()] })
const mkT = (domain = 'Gym') => ({ id: uid(), name: '', domain, days: [], session_type: domain === 'Gym' ? 'Strength' : domain === 'Mobility' ? 'Recovery' : 'Conditioning', exercises: [], conditioning: {}, mobility: domain === 'Mobility' ? {} : null, sauna: null })
const domOf = (t) => t.domain || (t.exercises?.length ? 'Gym' : Object.keys(t.conditioning || {}).length ? 'Conditioning' : t.mobility || t.sauna ? 'Mobility' : 'Gym')
const condMin = (w) => Object.entries(w.conditioning || {}).reduce((a, [k, v]) => a + n(v.duration_min) + (k === 'boxing' ? n(v.rounds) * n(v.round_min) : 0), 0)
const unitLabel = (f) => f === 'all' || f.startsWith('ex:') ? 'Volume (kg x reps)' : f.startsWith('dom:') || f === 'blk:mobility' || f === 'blk:sauna' ? 'Minutes' : COND[f.slice(4)].metric
const weekStart = (ds) => { const d = new Date(ds + 'T00:00'); d.setDate(d.getDate() - d.getDay()); return d.toLocaleDateString('en-CA') }

function downloadIcs(title, start, end, desc, id) {
  const f = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/[;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n')
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Workout OS//EN', 'BEGIN:VEVENT', `UID:${id}@workout-os`, `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, 'END:VEVENT', 'END:VCALENDAR']
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' }))
  a.download = 'workout.ics'; document.body.appendChild(a); a.click(); a.remove()
}
function useRest() {
  const [end, setEnd] = useState(0), [, t] = useState(0)
  useEffect(() => { if (!end) return; const i = setInterval(() => { if (Date.now() >= end) setEnd(0); t((x) => x + 1) }, 250); return () => clearInterval(i) }, [end])
  return { left: end ? Math.max(0, Math.ceil((end - Date.now()) / 1000)) : 0, start: (s) => setEnd(Date.now() + s * 1000),
    add: (s) => setEnd((e) => (e ? e + s * 1000 : Date.now() + s * 1000)), stop: () => setEnd(0) }
}

/* Shared by template editor and live session: conditioning / mobility / sauna blocks */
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
    <p className="mut">Blocks</p>
    <div className="chips">{blocks.map((k) => <button key={k} className={'chip' + ((COND[k] ? k in (o.conditioning || {}) : !!o[k]) ? ' on' : '')} onClick={() => toggle(k)}>{COND[k]?.label || (k === 'mobility' ? 'Mobility' : 'Sauna')}</button>)}</div>
  </>)
}

function Calendar({ data, setData, say }) {
  const [mode, setMode] = useState('Month'), [sel, setSel] = useState(today())
  const [mo, setMo] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const y = mo.getFullYear(), m = mo.getMonth(), di = new Date(sel + 'T00:00').getDay()
  const done = new Set(data.workouts.map((w) => w.workout_date))
  const planned = (dow) => data.schedule[dow].title || data.schedule[dow].session_type
  const cells = [...Array(new Date(y, m, 1).getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)]
  const shift = (k) => { const d = new Date(sel + 'T00:00'); d.setDate(d.getDate() + k); setSel(d.toLocaleDateString('en-CA')); setMo(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const ws = data.workouts.filter((w) => w.workout_date === sel), sc = data.schedule[di]
  const editSc = (p) => setData({ ...data, schedule: data.schedule.map((d, i) => (i === di ? { ...d, ...p } : d)) })
  const saveSc = async () => { saveLocal(data); const r = await pushSchedule(data.schedule); r === true ? say('Schedule saved.') : say('Saved on device. Sync failed: ' + r, 'err') }
  const expW = (w) => { const end = new Date(w.created_at); downloadIcs(w.title || w.session_type, new Date(end - (w.duration_seconds || 2700) * 1000), end, (w.exercises || []).map((e) => e.name).join(', '), w.id) }
  const expP = () => { const st = new Date(sel + 'T18:00'); downloadIcs(sc.title || sc.session_type, st, new Date(+st + 36e5), sc.reminder_note, 'plan-' + sel) }
  return (<>
    <h1>Calendar</h1>
    <Seg opts={['Month', 'Day']} val={mode} on={setMode} />
    {mode === 'Month' ? <>
      <div className="row between"><button className="ghostbtn" onClick={() => setMo(new Date(y, m - 1, 1))}>Previous</button><b>{mo.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button className="ghostbtn" onClick={() => setMo(new Date(y, m + 1, 1))}>Next</button></div>
      <div className="cal">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div className="h" key={i}>{d}</div>)}
        {cells.map((d, i) => { if (!d) return <span key={i} />; const s = `${y}-${pad(m + 1)}-${pad(d)}`; return (
          <button key={i} className={'cell' + (s === sel ? ' sel' : '') + (s === today() ? ' today' : '')} onClick={() => setSel(s)}>{d}
            <span className="dots">{done.has(s) && <i className="dot on" />}{planned(new Date(s + 'T00:00').getDay()) && <i className="dot ring" />}</span></button>) })}</div>
      <p className="mut small">Filled dot: workout logged. Ring: session planned.</p>
    </> : <div className="row between"><button className="ghostbtn" onClick={() => shift(-1)}>Previous day</button><button className="ghostbtn" onClick={() => shift(1)}>Next day</button></div>}
    <h2>{new Date(sel + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    {ws.map((w) => <section className="card" key={w.id}>
      <div className="row between"><b>{w.title || w.session_type}</b><span className="mut">{w.duration_seconds ? clock(w.duration_seconds) : '--'}</span></div>
      <p className="mut">Volume {Math.round(wVol(w))} kg{w.pr_count ? ` | ${w.pr_count} PR` : ''}{w.rpe ? ` | RPE ${w.rpe}` : ''}</p>
      {(w.exercises || []).map((e) => <p className="line" key={e.id || e.name}><b>{e.name}</b> {e.sets.map((s) => setTxt(e, s)).join(', ')}</p>)}
      {Object.entries(w.conditioning || {}).map(([k, v]) => <p className="line" key={k}><b>{COND[k]?.label}</b> {COND[k]?.metric} {COND[k]?.val(v)}</p>)}
      {w.mobility && <p className="line"><b>Mobility</b> {w.mobility.duration_min || '--'} min</p>}
      {w.sauna && <p className="line"><b>Sauna</b> {w.sauna.duration_min || '--'} min {w.sauna.temp_c ? `at ${w.sauna.temp_c} C` : ''}</p>}
      <p className="mut small" style={{ marginTop: 10 }}>Muscle split</p><MuscleSplit exs={w.exercises} media={data.muscleMedia} />
      <button className="btn wide" onClick={() => expW(w)}>Add to iPhone Calendar (.ics)</button></section>)}
    {!ws.length && <p className="mut">No workout logged on this day.</p>}
    <section className="card"><p className="mut">Planned every {DAYS[di]}</p>
      <div className="row gap"><input className="grow" placeholder="Title" value={sc.title || ''} onChange={(e) => editSc({ title: e.target.value })} />
        <select value={sc.session_type || ''} onChange={(e) => editSc({ session_type: e.target.value })}><option value="">Type</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
      <input style={{ marginTop: 8 }} placeholder="Reminder / gear notes" value={sc.reminder_note || ''} onChange={(e) => editSc({ reminder_note: e.target.value })} />
      <div className="row gap"><button className="btn grow" onClick={saveSc}>Save plan</button><button className="btn grow" disabled={!planned(di)} onClick={expP}>Add .ics</button></div></section>
  </>)
}

const series = (ws, f, per) => {
  const map = new Map()
  ;[...ws].reverse().forEach((w) => {
    let v = 0, pr = false
    const sum = (list) => list.forEach((e) => e.sets.forEach((s) => { if (s.warm) return; v += s.volume || 0; pr = pr || !!s.is_pr }))
    if (f === 'all') sum(w.exercises || [])
    else if (f.startsWith('ex:')) sum((w.exercises || []).filter((e) => key(e.name) === key(f.slice(3))))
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

function Stats({ data }) {
  const [sub, setSub] = useState('Volume'), [per, setPer] = useState('Session'), [f, setF] = useState('all'), [ex, setEx] = useState('')
  const names = [...new Set(data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)))]
  const cur = ex || names[0] || ''
  const opts = [['all', 'Gym: all strength'], ['dom:cond', 'Conditioning: total minutes'], ['dom:mob', 'Mobility and recovery: minutes'], ...names.map((x) => ['ex:' + x, x]), ...Object.entries(COND).map(([k, c]) => ['blk:' + k, c.label]), ['blk:mobility', 'Mobility'], ['blk:sauna', 'Sauna']]
  const pts = series(data.workouts, f, per)
  const sess = data.workouts.filter((w) => (w.exercises || []).some((e) => key(e.name) === key(cur))).map((w) => {
    const e = w.exercises.find((x) => key(x.name) === key(cur)), vols = e.sets.map((s) => (s.warm ? 0 : s.volume || 0)), bi = vols.indexOf(Math.max(...vols))
    return { d: w.workout_date, e, best: vols[bi], bs: e.sets[bi], pr: e.sets.some((s) => s.is_pr) }
  })
  const pr = data.prs[key(cur)]
  const since = new Date(Date.now() - 30 * 864e5).toLocaleDateString('en-CA'), rw = data.workouts.filter((w) => w.workout_date >= since)
  return (<>
    <h1>Stats</h1>
    <Rolling data={data} />
    <Seg opts={['Volume', 'Exercises', 'Muscles', 'Progress', 'Heatmap', 'ACWR']} val={sub} on={setSub} />
    {sub === 'Heatmap' ? <Heatmap data={data} /> : sub === 'ACWR' ? <AcwrFull data={data} /> : sub === 'Muscles' ? <Muscles data={data} /> : sub === 'Progress' ? <Progress data={data} /> : sub === 'Volume' ? <section className="card">
      <Seg opts={['Session', 'Week', 'Month']} val={per} on={setPer} />
      <select value={f} onChange={(e) => setF(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <p className="mut">{unitLabel(f)}</p>
      {pts.length ? <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={pts}><CartesianGrid stroke="#1f2128" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={44} />
        <Tooltip contentStyle={{ background: '#111214', border: '1px solid #2a2d35', borderRadius: 8 }} />
        <Line type="monotone" dataKey="v" stroke={AC} strokeWidth={2} dot={({ cx, cy, payload, index }) => <circle key={index} cx={cx} cy={cy} r={payload.pr ? 6 : 3} fill={payload.pr ? AC : '#070b12'} stroke={AC} strokeWidth={2} />} /></LineChart></ResponsiveContainer></div>
        : <p className="mut">Nothing logged for this filter yet.</p>}
      <p className="mut small">Large filled points mark sessions with a personal record.</p>
      {pts.length > 1 && <p className="mut small">Latest vs previous: {Math.round(pts[pts.length - 1].v - pts[pts.length - 2].v)}</p>}
    </section> : names.length ? <>
      <select value={cur} onChange={(e) => setEx(e.target.value)}>{names.map((x) => <option key={x}>{x}</option>)}</select>
      <ExerciseHistory data={data} name={cur} />
      {pr && <section className="card"><p className="mut">Personal record</p><h2>{pr.best_weight_kg} kg x {pr.best_reps}</h2><p className="mut">Set volume {pr.best_set_volume} on {pr.achieved_at}</p></section>}
      {sess.map((x, i) => { const dl = sess[i + 1] ? x.best - sess[i + 1].best : null; return (
        <section className="card" key={i}><div className="row between"><b>{x.d}</b>
          <span className={'delta' + (dl > 0 ? ' up' : ' mut')}>{dl === null ? 'First session' : (dl > 0 ? '+' : '') + Math.round(dl) + ' vs previous'}</span>{x.pr && <em className="pill amber">PR {x.d}</em>}</div>
          <p className="line">{x.e.sets.map((s) => setTxt(x.e, s)).join(', ')}</p><p className="mut small">Best set {x.bs ? setTxt(x.e, x.bs) : '--'} (volume {Math.round(x.best)})</p></section>) })}
    </> : <p className="mut">Finish a workout to build your exercise log.</p>}
    {sub === 'Volume' && <PRList prs={data.prs} />}
  </>)
}

const DOMS = ['Gym', 'Mobility', 'Conditioning', 'Recovery Protocol']
function Ring({ value, max, label, sub }) {
  const r = 34, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, value / max))
  return <div className="ring"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r={r} fill="none" stroke="#1f2128" strokeWidth="5" />
    <circle cx="42" cy="42" r={r} fill="none" stroke="#0A84FF" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform="rotate(-90 42 42)" /></svg>
    <div><b>{label}</b><span>{sub}</span></div></div>
}
const PRList = ({ prs }) => {
  const l = Object.values(prs).sort((a, b) => b.achieved_at.localeCompare(a.achieved_at)).slice(0, 6)
  return l.length ? <><h2 style={{ marginTop: 18 }}>Personal records</h2>{l.map((p) => <div key={p.exercise_name} className="row between pr-row"><span>{p.exercise_name}</span>
    <span className="mut">{p.best_weight_kg} x {p.best_reps}<em className="pill amber" style={{ marginLeft: 8 }}>{p.achieved_at}</em></span></div>)}</> : null
}

const GROUPS = { Chest: ['Chest'], Back: ['Lats', 'Upper Back', 'Lower Back', 'Traps'], Shoulders: ['Shoulders (Front)', 'Shoulders (Side)', 'Shoulders (Rear)'], Arms: ['Biceps', 'Triceps', 'Forearms'], Quads: ['Quadriceps'], Hamstrings: ['Hamstrings'], Glutes: ['Glutes'], Calves: ['Calves'], Core: ['Abdominals'] }
const parseDur = (t) => { const p = String(t).split(':').map(n); return Math.max(0, Math.round(p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60)) }
const MedalIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="15" r="5" /><path d="M9 3l3 6 3-6M12 12.5v5" /></svg>

/* Working-set history for one exercise (warm-ups excluded) */
const hist = (data, name) => {
  const k = key(name); let mw = 0, mv = 0, mh = 0, md = 0, any = false; const rm = {}
  data.workouts.forEach((w) => (w.exercises || []).filter((e) => key(e.name) === k).forEach((e) => {
    any = true; let v = 0
    e.sets.filter((s) => !s.warm).forEach((s) => { v += s.volume || 0; mw = Math.max(mw, n(s.weight)); mh = Math.max(mh, n(s.height)); md = Math.max(md, n(s.dist)); rm[n(s.weight)] = Math.max(rm[n(s.weight)] || 0, n(s.reps)) })
    mv = Math.max(mv, v) }))
  return { any, mw, mv, rm, mh, md }
}
/* Weight PR, reps PR (at the same load) and volume PR vs previous sessions. Working sets only. */
const detect = (data, e, bw) => {
  if (e.mode === 'height' || e.mode === 'broad') {
    const h = hist(data, e.name), ws = e.sets.filter((s) => s.done && !s.warm); if (!h.any || !ws.length) return []
    const h1 = e.mode === 'height', top = Math.max(...ws.map((s) => n(h1 ? s.height : s.dist))), prior = h1 ? h.mh : h.md
    return top > prior ? [{ type: h1 ? 'HEIGHT PR' : 'DISTANCE PR', name: e.name, delta: top - prior, u: h1 ? 'cm' : 'm' }] : []
  }
  if (e.mode === 'timed' || e.mode === 'distance') return []
  const h = hist(data, e.name), ws = e.sets.filter((s) => s.done && !s.warm)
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
  const [m, setM] = useState('Volume'), k = key(name)
  const rows = [...data.workouts].reverse().map((w) => {
    const e = (w.exercises || []).find((x) => key(x.name) === k), ws = e ? e.sets.filter((s) => !s.warm) : []
    if (!ws.length) return null
    return { d: w.workout_date.slice(5), Volume: Math.round(ws.reduce((a, s) => a + (s.volume || 0), 0)), 'Top weight': Math.max(...ws.map((s) => n(s.weight))),
      'Est. 1RM': e.mode === 'bodyweight' ? Math.max(...ws.map((s) => n(s.reps))) : Math.round(Math.max(...ws.map((s) => n(s.weight) * (1 + n(s.reps) / 30))) * 10) / 10 }
  }).filter(Boolean)
  const dl = rows.length > 1 ? rows[rows.length - 1][m] - rows[rows.length - 2][m] : null
  return (<div className="hist">
    <Seg opts={['Volume', 'Top weight', 'Est. 1RM']} val={m} on={setM} />
    {rows.length ? <>
      <div style={{ height: 190 }}><ResponsiveContainer><LineChart data={rows}><CartesianGrid stroke="#1f2128" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={40} />
        <Tooltip contentStyle={{ background: '#111214', border: '1px solid #2a2d35', borderRadius: 8 }} /><Line type="monotone" dataKey={m} stroke={AC} strokeWidth={2} dot={{ r: 3, fill: '#070b12', stroke: AC }} /></LineChart></ResponsiveContainer></div>
      <p className="mut small">{m === 'Est. 1RM' ? 'Epley estimate; max reps for bodyweight' : m + ' (kg)'}{dl !== null ? ` | vs previous ${dl > 0 ? '+' : ''}${Math.round(dl * 10) / 10}` : ''}</p>
      {[...rows].reverse().slice(0, 6).map((r, i) => <p className="line mono" key={i}>{r.d} | vol {r.Volume} | top {r['Top weight']} | 1RM {r['Est. 1RM']}</p>)}
    </> : <p className="mut small">No history yet for this exercise.</p>}
  </div>)
}

function Review({ s, setS, data, medals, prevMedals, dur, setDur, onSave, onBack, busy }) {
  const rows = Object.entries(GROUPS).map(([g, ms]) => { let v = 0, c = 0; s.exercises.forEach((e) => { if (ms.includes(e.muscle)) e.sets.filter((x) => x.done && !x.warm).forEach((x) => { v += setVol(e, x, eff(data)); c++ }) }); return { g, v, c } }).filter((r) => r.c)
  const tot = rows.reduce((a, r) => a + r.v, 0) || 1
  const mv = (i, d) => { const a = [...s.exercises], j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; setS({ ...s, exercises: a }) }
  return (<>
    <h1>Workout review</h1>
    <section className="card"><label className="f"><span>Duration (MM:SS, edit to override)</span><input className="mono" value={dur} onChange={(e) => setDur(e.target.value)} /></label></section>
    <section className="card"><h2>Session RPE</h2><p className="mut small">How hard was the whole session? 1 is easy, 10 is maximal.</p>
      <div className="rpe">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <button key={v} className={'chip' + (n(s.rpe) === v ? ' on' : '')} onClick={() => setS({ ...s, rpe: String(v) })}>{v}</button>)}</div>
      <p className="mut small num">{n(s.rpe) ? `Training load ${Math.round(parseDur(dur) / 60 * n(s.rpe))} (minutes x sRPE)` : 'Not set: load will be estimated from duration.'}</p></section>
    <section className="card"><h2>Medals earned</h2>
      <p><span className="big-n">{medals.length}</span> <span className="mut">vs {prevMedals} in your previous workout</span></p>
      <p className="mut small">{['WEIGHT PR', 'REPS PR', 'VOLUME PR', 'HEIGHT PR', 'DISTANCE PR'].map((t) => `${t.split(' ')[0]} ${medals.filter((m) => m.type === t).length}`).join(' | ')}</p>
      {medals.map((m, i) => <p className="line amber" key={i}>{m.type} | {m.name} | +{Math.round(m.delta * 10) / 10} {m.u}</p>)}</section>
    <section className="card"><h2>Exercise order</h2>
      {s.exercises.map((e, i) => <div className="row between pr-row" key={e.id}><span>{e.name || 'Unnamed'}</span><span className="row gap" style={{ margin: 0 }}>
        <button className="ghostbtn" onClick={() => mv(i, -1)}>Up</button><button className="ghostbtn" onClick={() => mv(i, 1)}>Down</button>
        <button className="ghostbtn" onClick={() => setS({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) })}>Remove</button></span></div>)}
      <p className="mut small">To add sets or swap an exercise, go back to the session.</p></section>
    <section className="card"><h2>Muscle split</h2><MuscleSplit exs={s.exercises} bw={eff(data)} media={data.muscleMedia} /></section>
    {s.exercises.some((e) => e.mode === 'bodyweight' && e.sets.some((x) => x.done && !x.warm)) && <p className="mut small">Bodyweight exercises count {eff(data) ? `body weight (${eff(data)} kg) plus added load` : 'added load only'} in volume. Weight and reps PRs use added load only.</p>}
    <div style={{ height: 84 }} />
    <div className="dock"><button className="btn" onClick={onBack}>Back</button><button className="btn pri grow" disabled={busy} onClick={onSave}>{busy ? 'Saving' : 'Save & Sync Workout'}</button></div>
  </>)
}

function TodayHome({ data, go, start, goals, setGoals }) {
  const d = new Date(), dow = d.getDay(), sc = data.schedule[dow], tw = data.workouts.filter((w) => w.workout_date === today())
  const g = goals.date === today() ? goals : { date: today(), checked: [] }
  const rows = data.templates.filter((t) => (t.days || []).includes(dow)).map((t) => ({ id: 't:' + t.id, label: t.name, sub: domOf(t), t }))
  if ((sc.title || sc.session_type) && !rows.some((r) => key(r.label) === key(sc.title || '')))
    rows.push({ id: 's:' + dow, label: sc.title || sc.session_type, sub: 'Schedule', t: null })
  const isDone = (r) => g.checked.includes(r.id) || tw.some((w) => key(w.title || '') === key(r.label) || (!r.t && sc.session_type && w.session_type === sc.session_type))
  const toggle = (r) => setGoals({ date: today(), checked: g.checked.includes(r.id) ? g.checked.filter((x) => x !== r.id) : [...g.checked, r.id] })
  const next = rows.find((r) => !isDone(r)), nd = rows.filter(isDone).length
  return (<>
    <section className="card accent">
      <div className="row between"><h2>Today's workouts</h2><span className="mut mono">{nd}/{rows.length}</span></div>
      {rows.length ? rows.map((r) => <div className="goalrow" key={r.id}>
        <button className="goal" onClick={() => toggle(r)}><span className={'box' + (isDone(r) ? ' on' : '')}>{isDone(r) ? '\u2713' : ''}</span><span><b>{r.label}</b><br /><span className="mut small">{r.sub}</span></span></button>
        {!isDone(r) && <button className="btn" onClick={() => start(r.t)}>Start</button>}</div>)
        : <p className="mut">Nothing scheduled today. Assign weekdays to a template, or plan a day in Calendar.</p>}
      {sc.reminder_note && <p className="note" style={{ marginTop: 10 }}>Gear: {sc.reminder_note}</p>}
    </section>
    <button className="btn pri wide big" onClick={() => start(next ? next.t : null)}>{next ? 'Start ' + next.label : rows.length ? 'Goals complete. Start another session' : 'Start empty session'}</button>
    <button className="btn wide" style={{ marginTop: 8 }} onClick={() => go('Calendar')}>Open calendar</button>
  </>)
}

function Templates({ data, start, onEdit, onNew, onDup, onDelete, onImport, rec }) {
  const [dom, setDom] = useState('Gym'), [day, setDay] = useState('All'), [del, setDel] = useState(null)
  if (dom === 'Recovery Protocol') return <><h1>Templates</h1><Seg opts={DOMS} val={dom} on={setDom} /><RecoveryTemplates api={rec} /></>
  const list = data.templates.filter((t) => domOf(t) === dom && (day === 'All' || (t.days || []).includes(day)))
  const groups = day === 'All' ? [...DAYS.map((x, i) => [x, list.filter((t) => (t.days || []).includes(i))]), ['Any day', list.filter((t) => !(t.days || []).length)]] : [[DAYS[day], list]]
  const sum = (t) => dom === 'Gym' ? `${t.exercises.length} exercises` : dom === 'Conditioning' ? Object.keys(t.conditioning || {}).map((k) => COND[k]?.label).join(', ') || 'No disciplines'
    : [t.mobility && 'Mobility' + (t.mobility.duration_min ? ` ${t.mobility.duration_min} min` : ''), t.sauna && 'Sauna'].filter(Boolean).join(', ')
  return (<>
    <h1>Templates</h1>
    <Seg opts={DOMS} val={dom} on={setDom} />
    {dom === 'Conditioning' && <GarminImport onImport={onImport} />}
    <div className="days">{['All', 0, 1, 2, 3, 4, 5, 6].map((d) => <button key={d} className={'chip' + (day === d ? ' on' : '')} onClick={() => setDay(d)}>{d === 'All' ? 'All' : DAYS[d].slice(0, 3)}</button>)}</div>
    <button className="btn pri wide" onClick={() => onNew(dom)}>New {dom.toLowerCase()} template</button>
    {!list.length && <p className="mut" style={{ marginTop: 14 }}>No {dom.toLowerCase()} templates{day === 'All' ? '' : ' for ' + DAYS[day]}.</p>}
    {groups.filter(([, l]) => l.length).map(([g, l]) => <div key={g}><h3 className="grp">{g}</h3>{l.map((t) => <section className="card" key={t.id}>
      <div className="row between"><h2>{t.name}</h2><span className="mut small">{t.session_type}</span></div><p className="mut">{sum(t)}</p>
      <div className="row gap"><button className="btn pri grow" onClick={() => start(t)}>Start</button><button className="btn" onClick={() => onEdit(t)}>Edit</button><button className="btn" onClick={() => onDup(t)}>Copy</button>
        <button className="btn" onClick={() => (del === t.id ? (onDelete(t.id), setDel(null)) : setDel(t.id))}>{del === t.id ? 'Confirm' : 'Delete'}</button></div></section>)}</div>)}
  </>)
}

const PAL = ['#0A84FF', '#818cf8', '#2dd4bf', '#a3e635', '#f472b6', '#fb923c', '#94a3b8', '#c084fc', '#67e8f9']
const dlFile = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove() }
const dayStr = (off) => new Date(Date.now() - off * 864e5).toLocaleDateString('en-CA')
const pct = (c, p) => (p ? Math.round((c - p) / p * 100) : null)
const Delta = ({ v, suffix = '%' }) => v === null ? <span className="mut small">no prior data</span> : <span className={'delta ' + (v >= 0 ? 'up' : 'dn')}>{v > 0 ? '+' : ''}{v}{suffix}</span>

function Rolling({ data }) {
  const a = dayStr(28), b = dayStr(56)
  const cur = data.workouts.filter((w) => w.workout_date > a), prv = data.workouts.filter((w) => w.workout_date > b && w.workout_date <= a)
  const sum = (l, f) => l.reduce((x, w) => x + f(w), 0), med = (w) => (w.medals || []).length || w.pr_count || 0, mob = (w) => n(w.mobility?.duration_min) + n(w.sauna?.duration_min)
  const M = [['Volume (kg)', sum(cur, wVol), sum(prv, wVol)], ['Sessions', cur.length, prv.length], ['Medals', sum(cur, med), sum(prv, med)]]
  const D = [['Gym', 'kg', sum(cur, wVol), sum(prv, wVol)], ['Conditioning', 'min', sum(cur, condMin), sum(prv, condMin)], ['Mobility, recovery', 'min', sum(cur, mob), sum(prv, mob)]]
  return (<>
    <section className="card"><p className="mut small">Last 4 weeks vs the 4 weeks before</p>
      <div className="grid3">{M.map(([l, c, p]) => <div key={l}><span className="mut small">{l}</span><b className="kpi">{Math.round(c).toLocaleString()}</b>
        {l === 'Sessions' ? <Delta v={c - p} suffix="" /> : <Delta v={pct(c, p)} />}</div>)}</div></section>
    <div className="grid3">{D.map(([l, u, c, p]) => <section className="card stat" key={l}><span>{l}</span><b>{Math.round(c).toLocaleString()} {u}</b><Delta v={pct(c, p)} /></section>)}</div>
  </>)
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
      <div style={{ height: 230 }}><ResponsiveContainer><LineChart data={rows}><CartesianGrid stroke="#1f2128" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={44} />
        <Tooltip contentStyle={{ background: '#111214', border: '1px solid #2a2d35', borderRadius: 8 }} />
        {on.map((g) => <Line key={g} type="monotone" dataKey={g} stroke={PAL[keys.indexOf(g)]} strokeWidth={2} dot={false} />)}</LineChart></ResponsiveContainer></div>
      <p className="mut small">Weekly working volume (kg), last 8 weeks. Warm-ups excluded.</p></section>
    <section className="card"><p className="mut small">Last 4 weeks by muscle group</p>
      {tot.map(([g, c, p]) => <div className="row between pr-row" key={g}><span>{g}</span><span className="mut">{Math.round(c).toLocaleString()} kg, {Math.round(c / all * 100)}% <Delta v={pct(c, p)} /></span></div>)}</section>
  </>)
}

function Progress({ data }) {
  const m = {}
  ;[...data.workouts].reverse().forEach((w) => (w.exercises || []).forEach((e) => { const ws = e.sets.filter((s) => !s.warm); if (!ws.length) return
    const k = key(e.name); (m[k] = m[k] || { name: e.name, rows: [] }).rows.push({ vol: ws.reduce((a, s) => a + (s.volume || 0), 0),
      e1: e.mode === 'bodyweight' ? Math.max(...ws.map((s) => n(s.reps))) : Math.max(...ws.map((s) => n(s.weight) * (1 + n(s.reps) / 30))) }) }))
  const list = Object.values(m).filter((x) => x.rows.length > 1).map((x) => { const r = x.rows.slice(-6), g = r[0].e1 ? (r[r.length - 1].e1 - r[0].e1) / r[0].e1 * 100 : 0
    let st = 0; for (let i = x.rows.length - 1; i > 0 && x.rows[i].vol > x.rows[i - 1].vol; i--) st++; return { name: x.name, c: x.rows.length, g, st } }).sort((a, b) => b.g - a.g)
  return (<section className="card"><p className="mut small">Estimated 1RM change over the last 6 sessions (max reps for bodyweight). Streak: consecutive sessions with more volume than the one before.</p>
    {list.length ? list.map((x) => <div className="row between pr-row" key={x.name}><span>{x.name}<br /><span className="mut small">{x.c} sessions</span></span>
      <span className="num"><span className={x.g >= 0 ? 'up' : 'dn'}>{x.g > 0 ? '+' : ''}{Math.round(x.g * 10) / 10}%</span><span className="mut small"> | {x.st ? x.st + ' session streak' : 'no streak'}</span></span></div>)
      : <p className="mut">Each exercise needs two sessions to show progress.</p>}</section>)
}

function Profile({ data, name, onSave, say, onImport, onMedia }) {
  const [p, setP] = useState({ ...data.profile, name }), lb = p.units === 'lb'
  const [wt, setWt] = useState(String(lb ? Math.round(n(p.weight_kg) * 22.046) / 10 : p.weight_kg ?? ''))
  const bmi = n(p.weight_kg) && n(p.height_cm) ? Math.round(n(p.weight_kg) / ((n(p.height_cm) / 100) ** 2) * 10) / 10 : null
  const F = (k, label, mode = 'decimal') => <label className="f"><span>{label}</span><input inputMode={mode} value={p[k] ?? ''} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>
  const units = (u) => { setP({ ...p, units: u }); setWt(String(u === 'lb' ? Math.round(n(p.weight_kg) * 22.046) / 10 : p.weight_kg ?? '')) }
  const json = () => dlFile(`workout-os-backup-${today()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), profile: data.profile, workouts: data.workouts, personal_records: data.prs, templates: data.templates, schedule: data.schedule, exercise_notes: data.notes }, null, 2), 'application/json')
  const csv = () => { const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"', L = ['date,workout,exercise,muscle,set_type,weight_kg,reps,seconds,distance_m,volume,pr']
    data.workouts.forEach((w) => (w.exercises || []).forEach((e) => e.sets.forEach((s) => L.push([w.workout_date, w.title || w.session_type, e.name, e.muscle, s.warm ? 'warmup' : s.drop ? 'drop' : 'working', s.weight, s.reps, s.sec, s.dist, s.volume, s.is_pr ? 1 : 0].map(q).join(',')))))
    dlFile(`workout-os-sets-${today()}.csv`, L.join('\n'), 'text/csv') }
  return (<>
    <h1>Profile</h1>
    <section className="card">
      <label className="f"><span>Name</span><input value={p.name || ''} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
      <p className="mut small">Weight unit</p><Seg opts={['kg', 'lb']} val={p.units || 'kg'} on={units} />
      <div className="grid"><label className="f"><span>Body weight ({lb ? 'lb' : 'kg'})</span><input inputMode="decimal" value={wt} onChange={(e) => { setWt(e.target.value); setP({ ...p, weight_kg: lb ? Math.round(n(e.target.value) / 2.2046 * 10) / 10 : e.target.value }) }} /></label>{F('height_cm', 'Height (cm)')}</div>
      <div className="grid">{F('resting_hr', 'Resting HR (bpm, optional)', 'numeric')}{F('step_target', 'Weekly step target (optional)', 'numeric')}</div>
      {bmi && <p className="mut small">BMI {bmi}. Weight is stored in kg.</p>}
      <p className="mut small">Count body weight in bodyweight-exercise volume</p><Seg opts={['On', 'Off']} val={p.bw_in_volume === false ? 'Off' : 'On'} on={(v) => setP({ ...p, bw_in_volume: v === 'On' })} />
      <p className="mut small">Weight and reps PRs always use added load only. This setting only changes volume totals and the volume PR for bodyweight exercises.</p>
      <button className="btn pri wide" onClick={() => onSave(p)}>Save profile</button></section>
    <section className="card"><h2>Backup</h2><p className="mut small">Download all workouts, PRs, templates, schedule, notes and profile.</p>
      <div className="row gap"><button className="btn grow" onClick={() => { json(); say('Backup downloaded.') }}>Export JSON</button><button className="btn grow" onClick={() => { csv(); say('Sets CSV downloaded.') }}>Export CSV</button></div></section>
    <Integrations say={say} /><GarminImport onImport={onImport} /><MuscleMedia data={data} onMedia={onMedia} />
  </>)
}

/* ---------- v4: Athlete OS ---------- */
const TABS = ['Today', 'Templates', 'Calendar', 'Stats', 'Profile'], LBL = { Today: 'Home', Templates: 'Workout', Calendar: 'Calendar', Stats: 'Stats', Profile: 'Profile' }
const REG = { Chest: [[44, 30, 7, 5], [56, 30, 7, 5]], 'Shoulders (Front)': [[31, 26, 5, 4], [69, 26, 5, 4]], 'Shoulders (Side)': [[27, 28, 4, 5], [73, 28, 4, 5]], 'Shoulders (Rear)': [[31, 24, 5, 3], [69, 24, 5, 3]],
  Biceps: [[25, 37, 3.5, 7], [75, 37, 3.5, 7]], Triceps: [[27, 39, 3, 7], [73, 39, 3, 7]], Forearms: [[24, 51, 3, 6], [76, 51, 3, 6]], Abdominals: [[50, 44, 6, 9]], Lats: [[40, 36, 5, 9], [60, 36, 5, 9]],
  'Upper Back': [[50, 28, 10, 5]], 'Lower Back': [[50, 52, 8, 4]], Traps: [[50, 22, 9, 3]], Neck: [[50, 19, 3, 3]], Glutes: [[44, 61, 6, 5], [56, 61, 6, 5]], Quadriceps: [[43, 75, 5, 12], [57, 75, 5, 12]],
  Hamstrings: [[43, 77, 4, 11], [57, 77, 4, 11]], Calves: [[43, 90, 3.5, 7], [57, 90, 3.5, 7]], Abductors: [[38, 66, 3, 6], [62, 66, 3, 6]], Adductors: [[47, 70, 2.5, 7], [53, 70, 2.5, 7]], Cardio: [[46, 31, 3, 3]] }
const MuscleAvatar = ({ m, media, size = 36 }) => { const c = canon(m), img = media?.[c]
  return img ? <span className="mav" style={{ width: size, height: size }}><img src={img} alt="" /></span> : <AnatomyThumb id={toId(c)} full={c === 'Full Body'} size={size} /> }
const Trophy = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M9 20h6" /></svg>
const AniBar = ({ p }) => { const [w, setW] = useState(0); useEffect(() => { const t = setTimeout(() => setW(p), 40); return () => clearTimeout(t) }, [p]); return <div className="bar"><i style={{ width: w + '%' }} /></div> }
const readiness = (d) => d && d.sleep_hours != null && d.sleep_hours !== '' && d.energy_score && d.soreness_score ? Math.round(Math.min(1, n(d.sleep_hours) / 8) * 40 + n(d.energy_score) / 5 * 35 + (6 - n(d.soreness_score)) / 5 * 25) : null
const splitOf = (exs, bw = 0) => { const m = {}
  ;(exs || []).forEach((e) => { const sets = e.sets.filter((s) => !s.warm && s.done !== false), v = sets.reduce((a, s) => a + (s.volume ?? setVol(e, s, bw)), 0)
    ;[[e.muscle, 1], ...(e.secondary || []).map((x) => [x, 0.5])].forEach(([k, f]) => { if (!k) return; const c = canon(k), o = (m[c] = m[c] || { m: c, vol: 0, sets: 0 }); o.vol += v * f; o.sets += sets.length * f }) })
  const l = Object.values(m).filter((x) => x.sets), t = l.reduce((a, x) => a + x.vol, 0) || 1; return l.map((x) => ({ ...x, pct: Math.round(x.vol / t * 100) })).sort((a, b) => b.vol - a.vol) }
const MuscleSplit = ({ exs, bw, media }) => { const l = splitOf(exs, bw)
  return l.length ? l.map((x) => <div className="msrow" key={x.m}><MuscleAvatar m={x.m} media={media} size={30} /><div className="grow"><div className="row between"><span>{x.m}</span><span className="num mut small">{x.pct}% | {Math.round(x.sets * 10) / 10} sets | {Math.round(x.vol)} kg</span></div><AniBar p={x.pct} /></div></div>) : <p className="mut small">No completed working sets.</p> }

function Sheet({ title, onClose, children }) { return <div className="sheet-bg" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}><div className="grab" /><h2>{title}</h2>{children}</div></div> }
function MusclePicker({ ex, onChange, onClose, media }) {
  const [q, setQ] = useState(''), sec = ex.secondary || []
  return <Sheet title="Muscles" onClose={onClose}><input placeholder="Search muscles" value={q} onChange={(e) => setQ(e.target.value)} />
    <p className="mut small">Primary counts 100%, secondary 50%.</p>
    {MUSCLES.filter((m) => m.toLowerCase().includes(q.toLowerCase())).map((m) => <div className="row between pr-row" key={m}><span className="row" style={{ gap: 10 }}><MuscleAvatar m={m} media={media} size={30} />{m}</span>
      <span className="row" style={{ gap: 6 }}><button className={'tg w' + (canon(ex.muscle) === m ? ' on2' : '')} onClick={() => onChange({ muscle: m, secondary: sec.filter((x) => x !== m) })}>Primary</button>
        <button className={'tg w' + (sec.includes(m) ? ' on2' : '')} onClick={() => onChange({ secondary: sec.includes(m) ? sec.filter((x) => x !== m) : [...sec, m] })}>Secondary</button></span></div>)}
    <button className="btn pri wide" onClick={onClose}>Done</button></Sheet> }

function Ring2({ v, size = 96 }) { const [p, setP] = useState(0); useEffect(() => { const t = setTimeout(() => setP(v || 0), 40); return () => clearTimeout(t) }, [v]); const r = size / 2 - 7, c = 2 * Math.PI * r, h = size / 2
  return <div className="ring2" style={{ width: size, height: size }}><svg width={size} height={size}><circle cx={h} cy={h} r={r} fill="none" stroke="#1f2128" strokeWidth="7" />
    <circle cx={h} cy={h} r={r} fill="none" stroke="#0A84FF" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} transform={`rotate(-90 ${h} ${h})`} className="arc" /></svg><div><b>{v ?? '--'}</b><span>Readiness</span></div></div> }

function FeedCard({ w, media }) {
  const [o, setO] = useState(false), rec = (w.medals || []).length || w.pr_count || 0
  return <section className="card feed"><div className="row between"><b>{w.title || w.session_type}</b><span className="mut small">{new Date(w.workout_date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>
    <div className="m3"><div><span>Time</span><b>{w.duration_seconds ? clock(w.duration_seconds) : '--'}</b></div><div><span>Volume</span><b>{Math.round(wVol(w)).toLocaleString()} kg</b></div><div><span>Records</span><b><Trophy /> {rec}</b></div></div>
    {(w.exercises || []).map((e, i) => <div className={'fx' + (e.superset ? ' ssx' : '')} key={i}><MuscleAvatar m={e.muscle} media={media} /><span className="grow">{e.name}</span><span className="mut small num">{e.sets.filter((s) => !s.warm).length} sets</span></div>)}
    {Object.keys(w.conditioning || {}).map((k) => <p className="line" key={k}><b>{COND[k]?.label}</b> {COND[k]?.metric} {COND[k]?.val(w.conditioning[k])}</p>)}
    {(w.exercises || []).length > 0 && <button className="ghostbtn" onClick={() => setO(!o)}>{o ? 'Hide muscle split' : 'Muscle split'}</button>}{o && <MuscleSplit exs={w.exercises} media={media} />}</section>
}

function Home({ data, go, start, goals, setGoals, saveDaily, gapi }) {
  const td = today(), dd = data.daily?.[td] || {}, [sheet, setSheet] = useState(null), [f, setF] = useState({}), [rng, setRng] = useState('week'), [selM, setSelM] = useState(null)
  const rd = dd.readiness_score ?? readiness(dd), target = n(data.profile?.step_target) || 10000, steps = n(dd.steps)
  const bws = Object.values(data.daily || {}).filter((r) => r.bodyweight_kg).sort((a, b) => a.date.localeCompare(b.date))
  const avg = (a, b) => { const l = bws.filter((r) => r.date > dayStr(a) && r.date <= dayStr(b)); return l.length ? l.reduce((x, r) => x + n(r.bodyweight_kg), 0) / l.length : null }
  const a1 = avg(7, 0), a0 = avg(14, 7), last = bws[bws.length - 1], trend = a1 != null && a0 != null ? Math.round((a1 - a0) * 10) / 10 : null
  const wk = data.workouts.filter((w) => w.workout_date >= weekStart(td)), cnt = { Strength: 0, 'Speed & Plyo': 0, 'Conditioning / Combat': 0, Recovery: 0 }
  wk.forEach((w) => { if ((w.exercises || []).length) cnt.Strength++; if (w.conditioning?.sprints) cnt['Speed & Plyo']++; cnt['Conditioning / Combat'] += ['swim', 'run', 'boxing'].filter((k) => w.conditioning?.[k]).length; cnt.Recovery += (w.mobility ? 1 : 0) + (w.sauna ? 1 : 0) + (w.session_type === 'Recovery' ? 1 : 0) })
  const COL = { Strength: '#0A84FF', 'Speed & Plyo': '#a855f7', 'Conditioning / Combat': '#2dd4bf', Recovery: '#64748b' }, tot = Object.values(cnt).reduce((a, b) => a + b, 0)
  const mins = (a, b) => data.workouts.filter((w) => w.workout_date > dayStr(a) && w.workout_date <= dayStr(b)).reduce((x, w) => x + loadOf(w), 0), ld = pct(mins(28, 0), mins(56, 28)), ac = acwrAt(data.workouts, 0)
  const rc = dd.recovery_checks || {}, tgl = (k) => saveDaily({ recovery_checks: { ...rc, [k]: !rc[k] } })
  const sync = dd.updated_at ? (dd.source === 'apple_health' ? 'Apple Health' : 'Manual') + ' ' + new Date(dd.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not synced'
  return (<>
    <div className="pulse">
      <div className="glass" role="button" onClick={() => { setF({ sleep: dd.sleep_hours ?? '', energy: dd.energy_score ?? 3, sore: dd.soreness_score ?? 2 }); setSheet('checkin') }}><Ring2 v={rd} /><span className="mut small">{rd == null ? 'Tap to check in' : 'Tap to update'}</span></div>
      <div className="glass" role="button" onClick={() => { setF({ steps: dd.steps ?? '' }); setSheet('steps') }}><span className="mut small">Steps</span><b className="kpi">{steps.toLocaleString()}</b><span className="mut small">of {target.toLocaleString()}</span><AniBar p={Math.min(100, steps / target * 100)} /><span className="mut small">{sync}</span></div>
    </div>
    <div className="glass strip" role="button" onClick={() => { setF({ kg: last?.bodyweight_kg ?? data.bodyweight }); setSheet('weight') }}><span className="mut small">Bodyweight</span>
      <b className="num">{last ? n(last.bodyweight_kg) + ' kg' : '--'}{trend !== null && <span className="mut"> · {trend > 0 ? '+' : ''}{trend}/wk</span>}</b><span className="mut small">Tap to weigh in</span></div>
    <section className="glass strip"><div className="row between"><span className="mut small">Weekly hybrid load</span><span className="row" style={{ gap: 8 }}>{ac !== null && <span className="pill" style={{ borderColor: zoneOf(ac).c, color: zoneOf(ac).c }}>ACWR {ac.toFixed(2)}</span>}{ld !== null && <Delta v={ld} />}</span></div>
      <div className="stack">{tot ? Object.entries(cnt).map(([k, v]) => v > 0 && <i key={k} style={{ flex: v, background: COL[k] }} />) : <i style={{ flex: 1, background: '#1f2128' }} />}</div>
      <div className="legend">{Object.entries(cnt).map(([k, v]) => <span key={k}><u style={{ background: COL[k] }} />{k} {v}</span>)}</div></section>
    <WeeklyBodyCard stats={muscleWeek(data, rng)} range={rng} onRange={setRng} onSelect={setSelM} />
    <GoalsCard row={gapi.row} recs={data.recoveryTemplates || []} api={gapi} />
    <TodayHome data={data} go={go} start={start} goals={goals} setGoals={setGoals} />
    <p className="mut small" style={{ margin: '18px 0 8px' }}>Recovery</p>
    <div className="days">{['Mobility', 'Sauna', 'Hydration', 'Sleep target'].map((k) => <button key={k} className={'chip' + (rc[k] ? ' on' : '')} onClick={() => tgl(k)}>{k}</button>)}</div>
    <h2 style={{ margin: '18px 0 10px' }}>Recent workouts</h2>
    {data.workouts.length ? data.workouts.slice(0, 5).map((w) => <FeedCard key={w.id} w={w} media={data.muscleMedia} />) : <p className="mut">Your sessions will appear here.</p>}
    {selM && <MuscleSheet id={selM} stats={muscleWeek(data, rng)} range={rng} onClose={() => setSelM(null)} />}
    {sheet === 'checkin' && <Sheet title="Daily check-in" onClose={() => setSheet(null)}><label className="f"><span>Sleep (hours)</span><input inputMode="decimal" value={f.sleep} onChange={(e) => setF({ ...f, sleep: e.target.value })} /></label>
      <p className="mut small">Energy (1 low, 5 high)</p><Seg opts={['1', '2', '3', '4', '5']} val={String(f.energy)} on={(v) => setF({ ...f, energy: +v })} />
      <p className="mut small">Soreness (1 none, 5 severe)</p><Seg opts={['1', '2', '3', '4', '5']} val={String(f.sore)} on={(v) => setF({ ...f, sore: +v })} />
      <button className="btn pri wide" disabled={f.sleep === ''} onClick={() => { saveDaily({ sleep_hours: n(f.sleep), energy_score: f.energy, soreness_score: f.sore }); setSheet(null) }}>Save check-in</button></Sheet>}
    {sheet === 'steps' && <Sheet title="Steps today" onClose={() => setSheet(null)}><label className="f"><span>Steps</span><input inputMode="numeric" value={f.steps} onChange={(e) => setF({ ...f, steps: e.target.value })} /></label>
      <p className="mut small">Apple Health can fill this automatically. See Profile > Apple Health sync.</p><button className="btn pri wide" onClick={() => { saveDaily({ steps: n(f.steps), source: 'manual' }); setSheet(null) }}>Save steps</button></Sheet>}
    {sheet === 'weight' && <Sheet title="Weigh-in" onClose={() => setSheet(null)}><label className="f"><span>Body weight (kg)</span><input inputMode="decimal" value={f.kg} onChange={(e) => setF({ ...f, kg: e.target.value })} /></label>
      <p className="mut small">New weigh-ins apply to future sessions only. Saved sessions keep their original volume.</p><button className="btn pri wide" disabled={!n(f.kg)} onClick={() => { saveDaily({ bodyweight_kg: n(f.kg) }); setSheet(null) }}>Save weight</button></Sheet>}
  </>)
}

/* Garmin Connect exports: TCX, GPX, CSV -> Conditioning workouts */
const hms = (t) => String(t).split(':').reduce((a, x) => a * 60 + n(x), 0)
function parseGarmin(text, fname) {
  const out = [], low = fname.toLowerCase()
  if (low.endsWith('.csv')) {
    const split = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = '' } else c += ch } o.push(c); return o }
    const L = text.trim().split(/\r?\n/), h = split(L[0]).map((x) => x.trim().toLowerCase()), ix = (...k) => h.findIndex((x) => k.includes(x))
    const [it, id, idi, ic, ihr, imx, ith] = [ix('activity type'), ix('date'), ix('distance'), ix('calories'), ix('avg hr'), ix('max hr'), ix('time')]
    L.slice(1).forEach((l) => { const r = split(l); if (id < 0 || !r[id]) return; out.push({ sport: r[it] || '', date: r[id].slice(0, 10), secs: ith >= 0 ? hms(r[ith]) : 0, dist: n(r[idi]) * 1000, cal: n(r[ic]), avg: n(r[ihr]), max: n(r[imx]) }) })
  } else {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), all = [...doc.getElementsByTagName('*')]
    if (low.endsWith('.tcx')) {
      const laps = [...doc.getElementsByTagName('Lap')], val = (el, tag) => n(el.getElementsByTagName(tag)[0]?.textContent), hv = (el, tag) => n(el.getElementsByTagName(tag)[0]?.getElementsByTagName('Value')[0]?.textContent)
      const secs = laps.reduce((a, l) => a + val(l, 'TotalTimeSeconds'), 0)
      out.push({ sport: doc.getElementsByTagName('Activity')[0]?.getAttribute('Sport') || '', date: (laps[0]?.getAttribute('StartTime') || '').slice(0, 10), secs, dist: laps.reduce((a, l) => a + val(l, 'DistanceMeters'), 0), cal: laps.reduce((a, l) => a + val(l, 'Calories'), 0),
        avg: secs ? Math.round(laps.reduce((a, l) => a + hv(l, 'AverageHeartRateBpm') * val(l, 'TotalTimeSeconds'), 0) / secs) : 0, max: Math.max(0, ...laps.map((l) => hv(l, 'MaximumHeartRateBpm'))) })
    } else {
      const pts = [...doc.getElementsByTagName('trkpt')], hr = all.filter((e) => e.localName === 'hr').map((e) => n(e.textContent)), t = pts.map((p) => p.getElementsByTagName('time')[0]?.textContent).filter(Boolean)
      const rad = (x) => x * Math.PI / 180; let d = 0
      for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], la = rad(n(a.getAttribute('lat'))), lb = rad(n(b.getAttribute('lat'))), dl = rad(n(b.getAttribute('lon')) - n(a.getAttribute('lon')))
        d += 6371000 * Math.acos(Math.min(1, Math.sin(la) * Math.sin(lb) + Math.cos(la) * Math.cos(lb) * Math.cos(dl))) || 0 }
      out.push({ sport: all.find((e) => e.localName === 'type')?.textContent || '', date: (t[0] || '').slice(0, 10), secs: t.length > 1 ? (new Date(t[t.length - 1]) - new Date(t[0])) / 1000 : 0, dist: d, cal: 0, avg: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : 0, max: Math.max(0, ...hr) })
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

function Integrations({ say }) {
  const url = cloudUrl ? `${cloudUrl}/rest/v1/daily_metrics?on_conflict=date` : 'Add VITE_SUPABASE_URL to enable', rows = [['URL (POST)', url], ['apikey', cloudKey || 'Add VITE_SUPABASE_ANON_KEY'], ['Authorization', cloudKey ? 'Bearer ' + cloudKey : ''], ['Content-Type', 'application/json'], ['Prefer', 'resolution=merge-duplicates'], ['JSON body', '{"date":"2026-01-31","steps":8420,"source":"apple_health"}']]
  const cp = async (t) => { try { await navigator.clipboard.writeText(t); say('Copied.') } catch { say('Copy failed. Select the text instead.', 'err') } }
  return <section className="card"><h2>Apple Health sync (steps)</h2>
    {rows.map(([k, v]) => <div className="kv" key={k}><span className="mut small">{k}</span><code>{v}</code><button className="tg" onClick={() => cp(v)}>Copy</button></div>)}
    <ol className="steps"><li>Shortcuts > Automation > New Automation > Time of Day. Repeat it for the hours you want, and set it to Run Immediately.</li>
      <li>Add Find Health Samples (Steps, Start Date is today), then Calculate Statistics (Sum).</li>
      <li>Add Format Date (yyyy-MM-dd), then Get Contents of URL: method POST, the headers above, and a JSON body with date, steps (the Sum) and source apple_health.</li>
      <li>Run it once. Home shows today's steps with the last sync time.</li></ol></section>
}
function MuscleMedia({ data, onMedia }) {
  return <section className="card"><h2>Muscle images</h2><p className="mut small">Upload your own image to replace a muscle's default avatar.</p>
    {MUSCLES.map((m) => <div className="row between pr-row" key={m}><span className="row" style={{ gap: 10 }}><MuscleAvatar m={m} media={data.muscleMedia} size={30} />{m}</span>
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
  const col = st.phase === 'WORK' ? '#0A84FF' : st.phase === 'REST' ? '#475569' : '#30d158'
  return <section className="card" style={{ borderColor: col }}>
    <div className="row between"><h2>Interval timer</h2><span className="mut small num">{st.done}/{n(iv.rounds)} rounds</span></div>
    <div className="ivbig" style={{ background: col }}><span>{!run && !st.el ? 'READY' : st.phase}</span><b>{st.phase === 'DONE' ? st.done : st.left}</b></div>
    <div className="grid3">{[['work', 'Work (s)'], ['rest', 'Rest (s)'], ['rounds', 'Rounds']].map(([k, l]) => <label className="f" key={k}><span>{l}</span><input inputMode="numeric" disabled={run || st.el > 0} value={iv[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>)}</div>
    <div className="row gap">{run ? <button className="btn grow" onClick={() => set({ acc: n(iv.acc) + Date.now() - iv.start, start: null })}>Pause</button>
      : <button className="btn pri grow" disabled={st.fin} onClick={() => set({ start: Date.now() })}>{st.el ? 'Resume' : 'Start'}</button>}<button className="btn" onClick={() => set({ acc: 0, start: null })}>Reset</button></div>
    <p className="mut small">Timestamp-based, so it stays accurate when the screen locks. Completed rounds are logged to Sprints.</p></section>
}

const loadOf = (w) => { if (n(w.session_load)) return n(w.session_load); const m = n(w.duration_seconds) / 60; if (n(w.rpe) && m) return m * n(w.rpe); return m ? m * 5 : Math.min(wVol(w) / 100, 300) }
const acwrAt = (ws, off) => { const e = dayStr(off), a = dayStr(off + 7), c = dayStr(off + 28), sum = (lo) => ws.filter((w) => w.workout_date > lo && w.workout_date <= e).reduce((x, w) => x + loadOf(w), 0), ch = sum(c) / 4; return ch ? sum(a) / ch : null }
const zoneOf = (v) => v < 0.8 ? { c: '#64748b', t: 'Under-training / Deload' } : v <= 1.3 ? { c: '#30d158', t: 'Optimal build' } : v <= 1.5 ? { c: '#fbbf24', t: 'High load caution' } : { c: '#ff453a', t: 'Overreach / injury risk' }
const polar = (v, r) => { const t = Math.PI * (1 - Math.min(2, v) / 2); return [100 + r * Math.cos(t), 100 - r * Math.sin(t)] }
const zArc = (a, b, r = 80) => { const [x1, y1] = polar(a, r), [x2, y2] = polar(b, r); return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}` }
const ZONES = [[0, 0.8, '#64748b', 'Under 0.8 deload'], [0.8, 1.3, '#30d158', '0.8 to 1.3 optimal'], [1.3, 1.5, '#fbbf24', '1.3 to 1.5 caution'], [1.5, 2, '#ff453a', 'Over 1.5 overreach']]
function AcwrFull({ data }) {
  const ws = data.workouts, v = acwrAt(ws, 0), z = v === null ? null : zoneOf(v), e = dayStr(0), sum = (lo) => ws.filter((w) => w.workout_date > lo && w.workout_date <= e).reduce((x, w) => x + loadOf(w), 0)
  const pts = Array.from({ length: 28 }, (_, i) => { const o = 27 - i, x = acwrAt(ws, o); return { d: dayStr(o).slice(5), v: x === null ? null : Math.round(x * 100) / 100 } })
  return (<>
    <section className="card center"><svg viewBox="0 0 200 118" style={{ width: '100%', maxWidth: 320 }}>
      {ZONES.map(([a, b, c]) => <path key={a} d={zArc(a, b)} fill="none" stroke={c} strokeWidth="14" />)}
      {v !== null && <><line x1="100" y1="100" x2={polar(v, 62)[0]} y2={polar(v, 62)[1]} stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="100" cy="100" r="6" fill="#fff" /></>}</svg>
      <b className="kpi" style={{ color: z?.c }}>{v === null ? '--' : v.toFixed(2)}</b><p style={{ color: z?.c }}>{z ? z.t : 'Log sessions with a duration to see your ratio.'}</p>
      <p className="mut small num">Acute (7 days) {Math.round(sum(dayStr(7)))} | Chronic weekly average {Math.round(sum(dayStr(28)) / 4)}</p></section>
    <section className="card"><p className="mut small">ACWR, last 28 days</p>
      <div style={{ height: 210 }}><ResponsiveContainer><LineChart data={pts}><CartesianGrid stroke="#1f2128" vertical={false} /><XAxis dataKey="d" {...AX} interval={6} /><YAxis {...AX} width={34} domain={[0, 2]} />
        <Tooltip contentStyle={{ background: '#111214', border: '1px solid #2a2d35', borderRadius: 8 }} />
        {[0.8, 1.3, 1.5].map((y) => <ReferenceLine key={y} y={y} stroke="#475569" strokeDasharray="4 4" />)}<Line type="monotone" dataKey="v" stroke="#0A84FF" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
      <div className="legend">{ZONES.map(([, , c, t]) => <span key={t}><u style={{ background: c }} />{t}</span>)}</div>
      <p className="mut small">Load = duration x session RPE. Without an RPE it uses duration x 5, or volume/100 when there is no duration. Values read high until you have about 4 weeks of history.</p></section></>)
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
  const o = stats[id] || { direct: 0, indirect: 0, last: null, top: [], level: 0 }, days = o.last ? Math.floor((new Date(today() + 'T00:00') - new Date(o.last + 'T00:00')) / 864e5) : null
  const rec = days === null ? 'Not trained yet' : days <= 1 ? 'Recovering' : days === 2 ? 'Mostly recovered' : 'Recovered'
  return <Sheet title={IDN[id]} onClose={onClose}>
    <div className="m3"><div><span>Direct sets</span><b>{o.direct}</b></div><div><span>Indirect sets</span><b>{o.indirect}</b></div><div><span>Load</span><b>{LEVEL_LABELS[o.level || 0]}</b></div></div>
    <p className="num">Last trained: {o.last ? `${o.last} (${days === 0 ? 'today' : days + ' days ago'})` : 'not yet'}</p><p>Recovery: <b>{rec}</b></p>
    <p className="mut small">Top exercises ({range === 'week' ? 'this week' : 'last 14 days'})</p>
    {o.top.length ? o.top.map(([nm, c]) => <div className="row between pr-row" key={nm}><span>{nm}</span><span className="mut num">{c} sets</span></div>) : <p className="mut small">None logged.</p>}
    <button className="btn wide" onClick={onClose}>Close</button></Sheet> }
function Heatmap({ data }) {
  const [rng, setRng] = useState('week'), [sel, setSel] = useState(null), ms = muscleWeek(data, rng)
  return <><WeeklyBodyCard stats={ms} range={rng} onRange={setRng} onSelect={setSel} />{sel && <MuscleSheet id={sel} stats={ms} range={rng} onClose={() => setSel(null)} />}</> }

const CAT = { swim: 'M3 16c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2M3 20c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2M15 6h.01', sauna: 'M12 3c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4', stretch: 'M12 4h.01M6 20l4-7 4 7M4 11h16', cold: 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9',
  hydration: 'M12 3s6 6 6 10a6 6 0 0 1-12 0c0-4 6-10 6-10z', mobility: 'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5', breathing: 'M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7', custom: 'M12 5v14M5 12h14' }
const CATS = Object.keys(CAT)
const CatIcon = ({ c }) => <svg className="cat" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8e8e93" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CAT[c] || CAT.custom} /></svg>
const SEED_REC = { id: '00000000-0000-4000-8000-000000000001', title: 'Swim + Sauna + Mobility', description: 'Low-intensity recovery circuit', est_duration: '60-75 min', items: [
  { id: 'r1', title: 'Easy Swim', duration: '20–30 min', category: 'swim', note: '' }, { id: 'r2', title: 'Sauna', duration: '10–15 min (1–2 rounds)', category: 'sauna', note: '' },
  { id: 'r3', title: 'Full-Body Stretching & Mobility', duration: '15 min', category: 'mobility', note: '' }, { id: 'r4', title: 'Water & Electrolytes', duration: '', category: 'hydration', note: '' }] }

function GoalsCard({ row, recs, api }) {
  const [sh, setSh] = useState(null), [txt, setTxt] = useState(''), [lg, setLg] = useState({ m: '30', r: 2, note: '' })
  const items = row?.items || [], dn = items.filter((i) => i.done).length, all = items.length > 0 && dn === items.length
  const add = () => { if (txt.trim()) { api.addStep(txt.trim()); setTxt('') } }
  return (<section className="glass goals">
    <div className="row between"><h2 style={{ margin: 0 }}>Today's Goals</h2>{items.length > 0 && <span className="pill">{dn}/{items.length} Completed</span>}</div>
    {!items.length ? <button className="btn pri wide" style={{ marginTop: 12 }} onClick={() => setSh('pick')}>+ Add Recovery Protocol</button> : <>
      <p className="mut small" style={{ margin: '6px 0' }}>{row.protocol_title}</p><AniBar p={dn / items.length * 100} />
      {items.map((i) => <button key={i.id} className={'gitem' + (i.done ? ' done' : '')} onClick={() => api.toggle(i.id)}><span className={'gbox' + (i.done ? ' on' : '')}>{i.done ? '\u2713' : ''}</span><CatIcon c={i.category} />
        <span className="grow"><b>{i.title}</b>{i.note && <small className="mut"><br />{i.note}</small>}</span>{i.duration && <em className="pill">{i.duration}</em>}</button>)}
      <div className="row gap"><input placeholder="+ Add step for today" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" disabled={!txt.trim()} onClick={add}>Add</button></div>
      {all && <div className="complete"><span className="pill ok">Protocol Complete</span>{row.logged ? <span className="mut small">Session logged</span> : <button className="btn pri" onClick={() => setSh('log')}>Log Recovery Session</button>}</div>}
      <button className="ghostbtn" onClick={() => setSh('pick')}>+ Add another protocol</button></>}
    {sh === 'pick' && <Sheet title="Add recovery protocol" onClose={() => setSh(null)}>
      {recs.map((t) => <button key={t.id} className="btn wide" style={{ marginBottom: 8 }} onClick={() => { api.addTemplate(t); setSh(null) }}>{t.title}</button>)}
      {!recs.length && <p className="mut small">No saved protocols yet. Create one in Workout > Recovery Protocol.</p>}
      <p className="mut small" style={{ marginTop: 12 }}>Or add a quick one-off goal</p>
      <div className="row gap"><input placeholder="Goal" value={txt} onChange={(e) => setTxt(e.target.value)} /><button className="btn pri" disabled={!txt.trim()} onClick={() => { add(); setSh(null) }}>Add</button></div></Sheet>}
    {sh === 'log' && <Sheet title="Log recovery session" onClose={() => setSh(null)}>
      <label className="f"><span>Duration (minutes)</span><input inputMode="numeric" value={lg.m} onChange={(e) => setLg({ ...lg, m: e.target.value })} /></label>
      <p className="mut small">Session RPE (optional, recovery is usually low)</p><div className="rpe">{[1, 2, 3, 4, 5].map((v) => <button key={v} className={'chip' + (lg.r === v ? ' on' : '')} onClick={() => setLg({ ...lg, r: lg.r === v ? 0 : v })}>{v}</button>)}</div>
      <label className="f"><span>Note (optional)</span><input value={lg.note} onChange={(e) => setLg({ ...lg, note: e.target.value })} /></label>
      <button className="btn pri wide" disabled={!n(lg.m)} onClick={() => { api.log(n(lg.m), lg.r, lg.note); setSh(null) }}>Save session</button></Sheet>}
  </section>)
}

function RecoveryEditor({ t, setT, onSave, onClose }) {
  const up = (id, p) => setT({ ...t, items: t.items.map((i) => (i.id === id ? { ...i, ...p } : i)) })
  const mv = (i, d) => { const a = [...t.items], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setT({ ...t, items: a }) }
  return <Sheet title="Recovery protocol" onClose={onClose}>
    <label className="f"><span>Title</span><input value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></label>
    <div className="grid"><label className="f"><span>Description</span><input value={t.description || ''} onChange={(e) => setT({ ...t, description: e.target.value })} /></label>
      <label className="f"><span>Estimated duration</span><input value={t.est_duration || ''} onChange={(e) => setT({ ...t, est_duration: e.target.value })} /></label></div>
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
      <div className="row between"><h2>{t.title}</h2><span className="mut small">{t.est_duration}</span></div>{t.description && <p className="mut small">{t.description}</p>}
      <ol className="rsteps">{t.items.map((i) => <li key={i.id}><CatIcon c={i.category} /><span className="grow">{i.title}</span>{i.duration && <em className="pill">{i.duration}</em>}</li>)}</ol>
      <button className="btn pri wide" onClick={() => api.addToday(t)}>Add to Today's Goals</button>
      <div className="row gap"><button className="btn grow" onClick={() => setEd(JSON.parse(JSON.stringify(t)))}>Edit</button><button className="btn grow" onClick={() => api.dup(t)}>Duplicate</button>
        <button className="btn grow" onClick={() => (del === t.id ? (api.del(t.id), setDel(null)) : setDel(t.id))}>{del === t.id ? 'Confirm' : 'Delete'}</button></div></section>)}
    {ed && <RecoveryEditor t={ed} setT={setEd} onClose={() => setEd(null)} onSave={() => { api.save(ed); setEd(null) }} />}</>)
}

/* ---------- v4.1.3: Hevy-style exercise cards (template builder + live logger) ---------- */
const ICO = { timer: <><circle cx="12" cy="13" r="7" /><path d="M12 13V9M9 3h6" /></>, note: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11v6M9 14h6" />, check: <path d="M5 12l5 5 9-10" />, chev: <path d="M6 9l6 6 6-6" />,
  dots: <><circle cx="12" cy="5" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="19" r="1.6" fill="currentColor" /></>, clock: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></> }
const Ico = ({ n: k, s = 20 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICO[k]}</svg>
const RESTS = [0, 30, 60, 90, 120, 180, 240, 300], RLBL = { 0: 'OFF', 30: '30s', 60: '60s', 90: '90s', 120: '2m', 180: '3m', 240: '4m', 300: '5m' }
const fmtRest = (v) => (!n(v) ? 'OFF' : n(v) < 60 ? `${n(v)}s` : `${Math.floor(n(v) / 60)}m ${String(n(v) % 60).padStart(2, '0')}s`)
const getWarmCount = () => { try { return localStorage.getItem('wos-warmcount') === '1' } catch (e) { return false } }
const getDefRest = () => { try { return n(localStorage.getItem('wos-defrest')) } catch (e) { return 0 } }

// Safe normalizer: old flat templates (sets: 3, reps: 10) and v4.1 set rows become { id, type, kg, reps } rows. Legacy fields (weight, warm, drop) stay in sync.
const normSet = (s = {}) => { const type = s.type || (s.warm ? 'warmup' : s.drop ? 'drop' : 'normal'), kg = s.kg ?? s.weight ?? ''
  return { ...blankSet(), ...s, id: s.id || uid(), type, kg, weight: kg, warm: type === 'warmup', drop: type === 'drop' } }
const normEx = (e) => { let sets = e.sets
  if (!Array.isArray(sets)) sets = Array.from({ length: Math.max(1, n(sets) || 3) }, () => ({ reps: e.reps ?? '', weight: e.kg ?? e.weight ?? '' }))
  if (!sets.length) sets = [{}]
  return { ...e, id: e.id || uid(), mode: e.mode || 'weight', muscle: e.muscle || 'Chest', superset: e.superset || '', restSeconds: e.restSeconds ?? 0, note: e.note || '', sets: sets.map((x) => normSet(x)) } }
const normTpl = (t) => ({ ...t, exercises: (t.exercises || []).map(normEx) })
const prevOf = (data, name) => { const k = key(name); if (!k) return null; const w = data.workouts.find((x) => (x.exercises || []).some((e) => key(e.name) === k)); return w ? { date: w.workout_date, sets: w.exercises.find((e) => key(e.name) === k).sets } : null }
const prevFor = (pv, e, i) => { if (!pv) return null; const warm = e.sets[i].type === 'warmup', k = e.sets.slice(0, i).filter((x) => (x.type === 'warmup') === warm).length; return pv.sets.filter((x) => !!x.warm === warm)[k] || null }
const prevTxt = (e, s) => (e.mode === 'weight' ? `${n(s.weight)}kg x ${n(s.reps)}` : txt0(e, s))
const knownEx = (data) => { const m = new Map(); [...data.workouts.flatMap((w) => w.exercises || []), ...data.templates.flatMap((t) => t.exercises || [])].forEach((e) => { if (e.name && !m.has(key(e.name))) m.set(key(e.name), { name: e.name, muscle: e.muscle || 'Chest' }) }); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)) }

function SettingsSheet({ onClose, restLen, setRestLen }) {
  const [d, setD] = useState(getDefRest()), [wc, setWc] = useState(getWarmCount())
  return <Sheet title="Settings" onClose={onClose}><p className="mut small">Default rest timer for new exercises</p>
    <div className="chips">{RESTS.map((v) => <button key={v} className={'chip' + (d === v ? ' on' : '')} onClick={() => { setD(v); try { localStorage.setItem('wos-defrest', String(v)) } catch (e) { /* ignore */ } }}>{RLBL[v]}</button>)}</div>
    {setRestLen && <><p className="mut small">Length of the manual rest timer (seconds)</p><Seg opts={['60', '90', '120', '180']} val={restLen} on={setRestLen} /></>}
    <p className="mut small">Sets total in the workout bar</p><Seg opts={['Working only', 'Include warm-ups']} val={wc ? 'Include warm-ups' : 'Working only'} on={(v) => { setWc(v === 'Include warm-ups'); try { localStorage.setItem('wos-warmcount', v === 'Include warm-ups' ? '1' : '0') } catch (e) { /* ignore */ } }} />
    <p className="mut small">Units: kilograms and metres.</p><button className="btn pri wide" onClick={onClose}>Done</button></Sheet>
}
function AddExerciseSheet({ title = 'Add exercise', data, onAdd, onClose }) {
  const [q, setQ] = useState(''), [m, setM] = useState('Chest'), list = knownEx(data).filter((x) => x.name.toLowerCase().includes(q.toLowerCase())).slice(0, 12)
  return <Sheet title={title} onClose={onClose}><input placeholder="Search or type a new exercise" value={q} onChange={(e) => setQ(e.target.value)} />
    {list.map((x) => <button key={x.name} className="dk wide2" onClick={() => { onAdd(x.name, x.muscle); onClose() }}>{x.name}<span className="mut small"> {x.muscle}</span></button>)}
    {q.trim() && !list.some((x) => key(x.name) === key(q)) && <><p className="mut small" style={{ marginTop: 12 }}>Muscle for the new exercise</p><select value={m} onChange={(e) => setM(e.target.value)}>{MUSCLES.map((x) => <option key={x}>{x}</option>)}</select>
      <button className="addx" onClick={() => { onAdd(q.trim(), m); onClose() }}>Add {q.trim()}</button></>}</Sheet>
}

function ExerciseCard({ ex, live, data, onChange, onRemove, onMove, first, last, onSetDone, onSaveSwap, tid }) {
  const [pop, setPop] = useState(null), [menu, setMenu] = useState(false), [sub, setSub] = useState(null), [noteOpen, setNoteOpen] = useState(!!ex.note), [cr, setCr] = useState('')
  const k = fk(ex), l = fl(ex), pv = prevOf(data, ex.name); let wn = 0
  const setRow = (i, p) => onChange({ ...ex, sets: ex.sets.map((r, j) => (j === i ? { ...r, ...p, ...('weight' in p ? { kg: p.weight } : {}) } : r)) })
  const setType = (i, type) => { setRow(i, { type, warm: type === 'warmup', drop: type === 'drop' }); setPop(null) }
  const rmSet = (i) => { onChange({ ...ex, sets: ex.sets.filter((_, j) => j !== i) }); setPop(null) }
  const addSet = () => { const src = [...ex.sets].reverse().find((r) => r.type !== 'warmup') || ex.sets[ex.sets.length - 1] || {}; onChange({ ...ex, sets: [...ex.sets, normSet({ weight: src.weight ?? '', reps: src.reps ?? '', sec: src.sec ?? '', dist: src.dist ?? '', height: src.height ?? '' })] }) }
  return (<section className={'xcard' + (ex.superset ? ' ssx' : '')}>
    <div className="xh"><span className="xthumb"><MuscleAvatar m={ex.muscle} media={data.muscleMedia} size={44} /></span><b className="xname grow">{ex.name || 'Unnamed exercise'}</b>
      {live && <button className={'vmini' + (ex.done ? ' on' : '')} aria-label="Exercise completed" onClick={() => onChange({ ...ex, done: !ex.done })}>V</button>}
      <button className="dots" aria-label="Exercise menu" onClick={() => setMenu(true)}><Ico n="dots" /></button>
      {menu && <><div className="popbg" onClick={() => setMenu(false)} /><div className="pop right">
        {[['Replace Exercise', 'replace'], ['Muscles', 'muscles'], ['Exercise type', 'type'], ['Superset label', 'superset'], ['History', 'history']].map(([t, s]) => <button key={s} onClick={() => { setMenu(false); setSub(s) }}>{t}</button>)}
        {live && ex.swapped && tid && ex.tx && <button onClick={() => { setMenu(false); onSaveSwap(tid, ex.tx, ex.name) }}>Save swap to template</button>}
        <button disabled={first} onClick={() => { setMenu(false); onMove(-1) }}>Move Up</button><button disabled={last} onClick={() => { setMenu(false); onMove(1) }}>Move Down</button>
        <button className="red" onClick={() => { setMenu(false); onRemove() }}>Remove Exercise</button></div></>}</div>
    {ex.superset && <p className="mut small" style={{ margin: '4px 0 0' }}>Superset {ex.superset}</p>}
    <div className="pills"><button className="pill2b" onClick={() => setSub('rest')}><Ico n="timer" />Rest: {fmtRest(ex.restSeconds)}</button><button className={'pill2b' + (ex.note ? ' on' : '')} onClick={() => setNoteOpen(!noteOpen)}><Ico n="note" />Note</button></div>
    {noteOpen && <input className="cnote" placeholder="Form cues, setup, execution notes" value={ex.note || ''} onChange={(e) => onChange({ ...ex, note: e.target.value })} />}
    <div className={'srow2 hdr' + (live ? ' live' : '')}><span>SET</span><span>PREVIOUS</span><span>{l.a.toUpperCase()}</span><span>{l.b.toUpperCase()}</span>{live && <span><Ico n="check" s={18} /></span>}</div>
    {ex.sets.map((r, i) => { const lab = r.type === 'warmup' ? 'W' : r.type === 'drop' ? 'D' : r.type === 'failure' ? 'F' : String(++wn), p = prevFor(pv, ex, i); let x0 = 0
      return (<div key={r.id} className={'srow2' + (live ? ' live' : '') + (r.done ? ' done' : '')} onTouchStart={(e) => { x0 = e.touches[0].clientX }} onTouchEnd={(e) => { if (e.changedTouches[0].clientX - x0 < -80) rmSet(i) }}>
        <button className={'badge2 ' + r.type} onClick={() => setPop(pop === i ? null : i)}>{lab}</button>
        <span className="prevc">{p ? prevTxt(ex, p) : '\u2014'}</span>
        <input className="pill2" inputMode="decimal" value={r[k.a] ?? ''} onChange={(e) => setRow(i, { [k.a]: e.target.value })} />
        <input className="pill2" inputMode="numeric" value={r[k.b] ?? ''} onChange={(e) => setRow(i, { [k.b]: e.target.value })} />
        {live && <button className={'ck2' + (r.done ? ' on' : '')} aria-label="Complete set" onClick={() => { const d = !r.done; setRow(i, { done: d }); if (onSetDone) onSetDone(ex, d) }}><Ico n="check" s={22} /></button>}
        {pop === i && <><div className="popbg" onClick={() => setPop(null)} /><div className="pop">
          <button onClick={() => setType(i, 'warmup')}><b style={{ color: '#F5A623' }}>W</b>Warm-up</button><button onClick={() => setType(i, 'normal')}><b>1</b>Working set</button>
          <button onClick={() => setType(i, 'drop')}><b style={{ color: '#8b5cf6' }}>D</b>Drop set</button><button onClick={() => setType(i, 'failure')}><b style={{ color: '#EF4444' }}>F</b>Failure set</button>
          <button className="red" onClick={() => rmSet(i)}>Remove Set</button></div></>}</div>) })}
    <button className="addset" onClick={addSet}>+ Add Set</button>
    {sub === 'rest' && <Sheet title="Rest timer" onClose={() => setSub(null)}><div className="chips">{RESTS.map((v) => <button key={v} className={'chip' + (n(ex.restSeconds) === v ? ' on' : '')} onClick={() => { onChange({ ...ex, restSeconds: v }); setSub(null) }}>{RLBL[v]}</button>)}</div>
      <div className="row gap"><input inputMode="numeric" placeholder="Custom (seconds)" value={cr} onChange={(e) => setCr(e.target.value)} /><button className="btn pri" disabled={!n(cr)} onClick={() => { onChange({ ...ex, restSeconds: Math.round(n(cr)) }); setCr(''); setSub(null) }}>Set</button></div></Sheet>}
    {sub === 'replace' && <AddExerciseSheet title="Replace exercise" data={data} onAdd={(name, muscle) => onChange({ ...ex, name, muscle, swapped: true, note: ex.note || data.notes?.[key(name)] || '' })} onClose={() => setSub(null)} />}
    {sub === 'muscles' && <MusclePicker ex={ex} media={data.muscleMedia} onChange={(q) => onChange({ ...ex, ...q })} onClose={() => setSub(null)} />}
    {sub === 'type' && <Sheet title="Exercise type" onClose={() => setSub(null)}><Seg opts={MODES} val={ex.mode} on={(mode) => onChange({ ...ex, mode })} /><button className="btn pri wide" onClick={() => setSub(null)}>Done</button></Sheet>}
    {sub === 'superset' && <Sheet title="Superset label" onClose={() => setSub(null)}><input placeholder="e.g. A" value={ex.superset || ''} onChange={(e) => onChange({ ...ex, superset: e.target.value })} /><p className="mut small">Exercises with the same label are grouped as a superset.</p><button className="btn pri wide" onClick={() => setSub(null)}>Done</button></Sheet>}
    {sub === 'history' && <Sheet title={(ex.name || 'Exercise') + ' history'} onClose={() => setSub(null)}><ExerciseHistory data={data} name={ex.name} /></Sheet>}
  </section>)
}

function TemplateEditor({ t, setT, data, isNew, onDelete, onClose }) {
  const [add, setAdd] = useState(false), [cfg, setCfg] = useState(false), [sure, setSure] = useState(false), gym = domOf(t) === 'Gym'
  const mv = (i, d) => { const a = [...t.exercises], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setT({ ...t, exercises: a }) }
  return (<>
    <section className="card">
      <label className="f"><span>Template name</span><input value={t.name} placeholder="Upper" onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
      <label className="f"><span>Session type</span><select value={t.session_type} onChange={(e) => setT({ ...t, session_type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
      <p className="mut small">Days (optional)</p><div className="chips" style={{ marginBottom: 0 }}>{DAYS.map((d, i) => <button key={d} className={'chip' + ((t.days || []).includes(i) ? ' on' : '')} onClick={() => setT({ ...t, days: (t.days || []).includes(i) ? t.days.filter((x) => x !== i) : [...(t.days || []), i] })}>{d.slice(0, 3)}</button>)}</div>
    </section>
    {gym && t.exercises.map((e, i) => <ExerciseCard key={e.id} ex={e} data={data} first={i === 0} last={i === t.exercises.length - 1} onChange={(x) => setT({ ...t, exercises: t.exercises.map((y) => (y.id === e.id ? x : y)) })} onMove={(d) => mv(i, d)} onRemove={() => setT({ ...t, exercises: t.exercises.filter((y) => y.id !== e.id) })} />)}
    {gym && <button className="addx" onClick={() => setAdd(true)}>+ Add Exercise</button>}
    {!gym && <Blocks o={t} set={setT} only={domOf(t) === 'Mobility' ? ['mobility', 'sauna'] : Object.keys(COND)} />}
    <div className="row2"><button className="dk" onClick={() => setCfg(true)}>Settings</button>
      {isNew ? <button className="dk red" onClick={onClose}>Discard Changes</button> : <button className="dk red" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? 'Tap again to delete' : 'Delete Template'}</button>}</div>
    {!isNew && <button className="dk red wide2" onClick={onClose}>Discard Changes</button>}
    {add && <AddExerciseSheet data={data} onAdd={(name, muscle) => setT({ ...t, exercises: [...t.exercises, normEx({ id: uid(), name, muscle, restSeconds: getDefRest(), sets: [{}] })] })} onClose={() => setAdd(false)} />}
    {cfg && <SettingsSheet onClose={() => setCfg(false)} />}
  </>)
}

function Session({ data, s, setS, timer, rest, restLen, setRestLen, onFinish, onDiscard, busy, onSaveSwap, onMedal, onCollapse }) {
  const [sure, setSure] = useState(false), [review, setReview] = useState(false), [dur, setDur] = useState(''), [add, setAdd] = useState(false), [cfg, setCfg] = useState(false), [rs, setRs] = useState(false)
  const upd = (id, x) => setS({ ...s, exercises: s.exercises.map((e) => (e.id === id ? x : e)) })
  const mv = (i, d) => { const a = [...s.exercises], j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); setS({ ...s, exercises: a }) }
  const wd = (e) => e.sets.filter((x) => x.done && !x.warm)
  const vol = s.exercises.reduce((a, e) => a + wd(e).reduce((b, x) => b + setVol(e, x, eff(data)), 0), 0), setsDone = s.exercises.reduce((a, e) => a + (getWarmCount() ? e.sets.filter((x) => x.done).length : wd(e).length), 0)
  const medals = s.exercises.flatMap((e) => detect(data, e, eff(data))), seen = useRef(null), mk = medals.map((m) => m.name + m.type).join('|')
  useEffect(() => { const ks = medals.map((m) => m.name + m.type); if (seen.current === null) { seen.current = new Set(ks); return }
    medals.forEach((m, i) => { if (!seen.current.has(ks[i])) { seen.current.add(ks[i]); onMedal(m) } }) }, [mk])
  const lit = {}; s.exercises.forEach((e) => { if (wd(e).length) [e.muscle, ...(e.secondary || [])].forEach((m) => { const id = toId(m); if (id) lit[id] = 2 }) })
  if (review) return <Review s={s} setS={setS} data={data} medals={medals} prevMedals={data.workouts[0]?.medals?.length || 0} dur={dur} setDur={setDur} onSave={() => onFinish(parseDur(dur))} onBack={() => setReview(false)} busy={busy} />
  return (<>
    <div className="shead"><button className="rnd" aria-label="Collapse workout" onClick={onCollapse}><Ico n="chev" s={24} /></button><b className="blue num" style={{ fontSize: 19, fontWeight: 500 }}>{clock(timer.elapsed)}</b><span className="grow" />
      <button className="rnd" aria-label="Rest timer" onClick={() => setRs(true)}><Ico n="clock" s={24} />{rest.left > 0 && <small>{clock(rest.left)}</small>}</button>
      <button className="finish" disabled={busy} onClick={() => { setDur(clock(timer.elapsed)); setReview(true) }}>Finish</button></div>
    <div className="sstats"><div><span>Duration</span><b className="blue num">{clock(timer.elapsed)}</b></div><div><span>Volume</span><b className="num">{Math.round(vol).toLocaleString()} kg</b></div><div><span>Sets</span><b className="num">{setsDone}</b></div>
      {medals.length > 0 && <div><span>Medals</span><b className="num" style={{ color: '#fbbf24' }}>{medals.length}</b></div>}
      <div className="mini"><AnatomyFigure view="front" levels={lit} tint="#2F80ED" /><AnatomyFigure view="back" levels={lit} tint="#2F80ED" /></div></div>
    <p className="mut small" style={{ margin: '0 0 12px' }}>{s.title}</p>
    {s.exercises.map((e, i) => <ExerciseCard key={e.id} live ex={e} data={data} tid={s.tid} first={i === 0} last={i === s.exercises.length - 1} onChange={(x) => upd(e.id, x)} onMove={(d) => mv(i, d)} onRemove={() => setS({ ...s, exercises: s.exercises.filter((y) => y.id !== e.id) })}
      onSetDone={(ex, d) => { if (d && n(ex.restSeconds) > 0) rest.start(n(ex.restSeconds)) }} onSaveSwap={onSaveSwap} />)}
    <button className="addx" onClick={() => setAdd(true)}>+ Add Exercise</button>
    <div className="chips"><button className={'chip' + (s.iv ? ' on' : '')} onClick={() => setS({ ...s, iv: s.iv ? null : { work: 10, rest: 90, rounds: 10, acc: 0, start: null } })}>Interval timer</button></div>
    {s.iv && <IntervalTimer s={s} setS={setS} />}
    <Blocks o={s} set={(o) => setS(o)} />
    <section className="card"><h2>Wrap up</h2>
      <div className="grid"><label className="f"><span>Resting HR</span><input inputMode="numeric" value={s.resting_hr} onChange={(x) => setS({ ...s, resting_hr: x.target.value })} /></label>
        <label className="f"><span>Session RPE (1-10)</span><input inputMode="decimal" value={s.rpe} onChange={(x) => setS({ ...s, rpe: x.target.value })} /></label></div>
      <label className="f"><span>Notes</span><textarea rows="2" value={s.notes} onChange={(x) => setS({ ...s, notes: x.target.value })} /></label><p className="mut small">Only checked sets are saved.</p></section>
    <div className="row2"><button className="dk" onClick={() => setCfg(true)}>Settings</button><button className="dk red" onClick={() => (sure ? onDiscard() : setSure(true))}>{sure ? 'Tap again to discard' : 'Discard Workout'}</button></div>
    {add && <AddExerciseSheet data={data} onAdd={(name, muscle) => setS({ ...s, exercises: [...s.exercises, normEx({ id: uid(), name, muscle, note: data.notes?.[key(name)] || '', restSeconds: getDefRest(), sets: [{}] })] })} onClose={() => setAdd(false)} />}
    {cfg && <SettingsSheet restLen={restLen} setRestLen={setRestLen} onClose={() => setCfg(false)} />}
    {rs && <Sheet title="Rest timer" onClose={() => setRs(false)}><div className="ivbig" style={{ background: rest.left > 0 ? '#2F80ED' : '#1C1C1E' }}><span>{rest.left > 0 ? 'RESTING' : 'READY'}</span><b>{rest.left > 0 ? clock(rest.left) : '--'}</b></div>
      <div className="chips">{[30, 60, 90, 120, 180].map((v) => <button key={v} className="chip" onClick={() => rest.start(v)}>{RLBL[v]}</button>)}</div>
      <div className="row gap"><button className="btn grow" onClick={() => rest.add(15)}>+15s</button><button className="btn grow" onClick={rest.stop}>Skip</button></div></Sheet>}
  </>)
}

export default function App() {
  const [tab, setTab] = useState('Today'), [data, setData] = useState(null), [status, setStatus] = useState(isCloud ? 'offline' : 'local')
  const [session, setSession] = useLocal('wos-session', null), [restLen, setRestLen] = useLocal('wos-rest', '90')
  const [goals, setGoals] = useLocal('wos-goals', { date: '', on: null, checked: [] }), [name, setName] = useLocal('wos-name', '')
  const [edit, setEdit] = useState(null), [toast, setToast] = useState(null), [busy, setBusy] = useState(false), [edName, setEdName] = useState(false), [mini, setMini] = useState(false)
  const timer = useTimer(), rest = useRest()
  useEffect(() => { if (session && session.exercises.some((e) => !Array.isArray(e.sets) || e.sets.some((x) => !x.id || !x.type))) setSession({ ...session, exercises: session.exercises.map(normEx) }) }, [])
  useEffect(() => { load().then((r) => { let d = { templates: [], recoveryTemplates: [], dailyGoals: {}, ...r.data }; d.templates = d.templates.map(normTpl)
    if (!d.recSeeded) { d = { ...d, recSeeded: true, recoveryTemplates: d.recoveryTemplates.length ? d.recoveryTemplates : [SEED_REC] }; saveLocal(d); if (d.recoveryTemplates[0] === SEED_REC) pushRecTemplate({ ...SEED_REC, sort_order: 0 }) }
    setData(d); setStatus(r.status) }) }, [])
  if (!data) return <div className="boot">Loading</div>

  const say = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast((t) => (t && t.msg === msg ? null : t)), kind === 'ok' ? 3500 : kind === 'medal' ? 5500 : 8000) }
  const commit = (next) => { setData(next); saveLocal(next) }
  const sync = (r, okMsg) => { if (isCloud) setStatus(r === true ? 'cloud' : 'offline'); r === true ? say(okMsg) : say('Saved on this device. Sync failed: ' + r, 'err') }
  const names = [...new Set([...data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)), ...data.templates.flatMap((t) => t.exercises.map((e) => e.name))])].filter(Boolean)
  const prev = (name) => { const k = key(name); if (!k) return null; const w = data.workouts.find((w) => (w.exercises || []).some((e) => key(e.name) === k)); return w ? { date: w.workout_date, sets: w.exercises.find((e) => key(e.name) === k).sets } : null }

  const start = (t) => {
    if (session) { say('Finish or discard the current session first.', 'err'); return setTab('Today') }
    const exercises = (t?.exercises || []).map((e0) => { const e = normEx(e0), pv = prev(e.name); return { ...e, id: uid(), tx: e0.id, done: false, note: e.note || data.notes?.[key(e.name)] || '', sets: e.sets.map((x) => { const p = pv?.sets.filter((y) => !y.warm)[e.sets.filter((y) => y.type !== 'warmup').indexOf(x)]
      return normSet({ ...x, id: uid(), done: false, ...(p && x.type !== 'warmup' && x.kg === '' && x.reps === '' ? { weight: p.weight ?? '', reps: p.reps ?? '' } : {}) }) }) } })
    setSession({ tid: t?.id || null, title: t?.name || 'Quick session', session_type: t?.session_type || 'Strength', exercises, conditioning: JSON.parse(JSON.stringify(t?.conditioning || {})),
      mobility: t?.mobility ? { ...t.mobility } : null, sauna: t?.sauna ? { ...t.sauna } : null, notes: '', resting_hr: '', rpe: '' })
    timer.reset(); timer.start(); setMini(false); setTab('Today')
  }
  const saveTemplate = async (t) => {
    if (!t.name.trim()) return say('Give the template a name.', 'err')
    const tpl = { ...t, name: t.name.trim() }, ex = data.templates.some((x) => x.id === t.id)
    commit({ ...data, templates: ex ? data.templates.map((x) => (x.id === t.id ? tpl : x)) : [...data.templates, tpl] }); setEdit(null)
    sync(await pushTemplate(tpl), 'Template saved.')
  }
  const dupTemplate = (t) => saveTemplate({ ...JSON.parse(JSON.stringify(t)), id: uid(), name: t.name + ' copy', exercises: t.exercises.map((e) => ({ ...e, id: uid() })) })
  const delTemplate = async (id) => { commit({ ...data, templates: data.templates.filter((t) => t.id !== id) }); sync(await deleteTemplate(id), 'Template deleted.') }

  const saveProfile = async (p) => { setName(p.name || ''); commit({ ...data, profile: p, bodyweight: n(p.weight_kg) || data.bodyweight }); sync(await pushProfile(p), 'Profile saved.') }
  const saveDaily = async (patch) => {
    const date = today(), cur = data.daily?.[date] || {}, row = { ...cur, ...patch, date, source: patch.source || cur.source || 'manual', updated_at: new Date().toISOString() }
    const rd = readiness(row); if (rd !== null) row.readiness_score = rd
    const next = { ...data, daily: { ...data.daily, [date]: row } }
    if (patch.bodyweight_kg) { next.bodyweight = n(patch.bodyweight_kg); next.profile = { ...data.profile, weight_kg: n(patch.bodyweight_kg) } }
    commit(next); sync(await pushDaily(row), 'Saved.')
  }
  const saveMedia = async (m, url) => { const mm = { ...(data.muscleMedia || {}) }; if (url) mm[m] = url; else delete mm[m]; commit({ ...data, muscleMedia: mm }); sync(await pushMedia(m, url), url ? 'Image saved.' : 'Default avatar restored.') }
  const importWorkouts = async (ws, err) => {
    if (err || !ws.length) return say(err || 'No activities found in that file.', 'err')
    const full = ws.map((w) => ({ id: uid(), exercises: [], mobility: null, sauna: null, pr_count: 0, medals: [], resting_hr: null, rpe: null, created_at: new Date().toISOString(), ...w }))
    commit({ ...data, workouts: [...full, ...data.workouts].sort((a, b) => b.workout_date.localeCompare(a.workout_date) || b.created_at.localeCompare(a.created_at)) })
    let r = true; for (const w of full) { const x = await pushWorkout(w, {}); if (x !== true) r = x }
    sync(r, `Imported ${full.length} Garmin activit${full.length > 1 ? 'ies' : 'y'}.`)
  }
  const soft = (r, m) => say(r === true ? m : m + ' Saved on this device only.')
  const blankRow = (date) => ({ goal_date: date, protocol_title: '', items: [], tpl_ids: [], logged: false })
  const mutGoals = async (fn) => { const date = today(), row = fn(data.dailyGoals?.[date] || blankRow(date)); commit({ ...data, dailyGoals: { ...data.dailyGoals, [date]: row } }); return pushGoals(row) }
  const recApi = {
    list: data.recoveryTemplates || [],
    save: async (t) => { const l = data.recoveryTemplates || [], tpl = { ...t, title: t.title.trim() }; commit({ ...data, recoveryTemplates: l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? tpl : x)) : [...l, tpl] }); soft(await pushRecTemplate({ ...tpl, sort_order: l.length }), 'Protocol saved.') },
    del: async (id) => { commit({ ...data, recoveryTemplates: (data.recoveryTemplates || []).filter((x) => x.id !== id) }); soft(await deleteRecTemplate(id), 'Protocol deleted.') },
    dup: (t) => recApi.save({ ...JSON.parse(JSON.stringify(t)), id: uid(), title: t.title + ' copy', items: t.items.map((i) => ({ ...i, id: uid() })) }),
    addToday: async (t) => { const cur = data.dailyGoals?.[today()] || blankRow(today()); if (cur.tpl_ids.includes(t.id)) return say("Already in today's goals.", 'err')
      const r = await mutGoals((c) => ({ ...c, logged: false, protocol_title: c.protocol_title ? c.protocol_title + ' + ' + t.title : t.title, tpl_ids: [...c.tpl_ids, t.id], items: [...c.items, ...t.items.map((i) => ({ ...i, id: uid(), done: false }))] }))
      soft(r, `Added ${t.items.length} steps to Today's Goals.`) } }
  const gApi = { row: data.dailyGoals?.[today()], addTemplate: recApi.addToday,
    toggle: (id) => mutGoals((c) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)) })),
    addStep: (title) => mutGoals((c) => ({ ...c, logged: false, items: [...c.items, { id: uid(), title, duration: '', category: 'custom', note: '', done: false }] })),
    log: async (mins, rpe, note) => { const date = today(), row = { ...(data.dailyGoals?.[date] || blankRow(date)), logged: true }
      const w = { id: uid(), workout_date: date, title: row.protocol_title || 'Recovery session', session_type: 'Recovery', duration_seconds: Math.round(mins * 60), rpe: rpe || null, session_load: rpe ? Math.round(mins * rpe) : null,
        notes: [note, 'Completed: ' + row.items.filter((i) => i.done).map((i) => i.title).join(', ')].filter(Boolean).join('. '), exercises: [], conditioning: {}, mobility: null, sauna: null, pr_count: 0, medals: [], created_at: new Date().toISOString() }
      commit({ ...data, workouts: [w, ...data.workouts], dailyGoals: { ...data.dailyGoals, [date]: row } }); pushGoals(row); soft(await pushWorkout(w, {}), 'Recovery session logged.') } }
  const saveSwap = async (tid, tx, name) => {
    const t = data.templates.find((x) => x.id === tid); if (!t) return say('Template not found.', 'err')
    const tpl = { ...t, exercises: t.exercises.map((e) => (e.id === tx ? { ...e, name } : e)) }
    commit({ ...data, templates: data.templates.map((x) => (x.id === tid ? tpl : x)) }); sync(await pushTemplate(tpl), 'Template updated with swap.')
  }
  const finish = async (secs) => {
    const s = session, date = today(), prs = { ...data.prs }, changed = {}, medals = [], nn = { ...(data.notes || {}) }, nrows = []
    const exercises = s.exercises.map((e) => ({ ...e, name: e.name.trim(), sets: e.sets.filter((x) => x.done) })).filter((e) => e.name && e.sets.length).map((e) => {
      const ms = detect(data, e, eff(data)), k = key(e.name), p0 = prs[k]
      medals.push(...ms)
      const sets = e.sets.map((x) => ({ ...x, volume: setVol(e, x, eff(data)) })), ws = sets.filter((x) => !x.warm), top = Math.max(0, ...ws.map((x) => x.volume))
      if (ws.length && top > 0) {
        const b = ws.find((x) => x.volume === top), better = !p0 || top > p0.best_set_volume
        prs[k] = { ...(p0 || {}), exercise_name: e.name, best_set_volume: better ? top : p0.best_set_volume, best_weight_kg: better ? n(b.weight) : p0.best_weight_kg, best_reps: better ? n(b.reps) : p0.best_reps,
          achieved_at: better ? date : p0.achieved_at, best_exercise_volume: Math.max(ws.reduce((a, x) => a + x.volume, 0), p0?.best_exercise_volume || 0),
          last_pr_type: ms.length ? ms[0].type : p0?.last_pr_type || null, medal_count: (p0?.medal_count || 0) + ms.length }
        changed[k] = prs[k]
      }
      if ((e.note || '') !== (nn[k] || '')) { nn[k] = e.note || ''; nrows.push({ exercise_name: e.name, note: e.note || '' }) }
      return { ...e, sets: sets.map((x) => ({ ...x, is_pr: ms.length > 0 && !x.warm && x.volume === top })) }
    })
    const pc = medals.length

    const conditioning = Object.fromEntries(Object.entries(s.conditioning).filter(([, v]) => filled(v)))
    const mobility = filled(s.mobility) ? s.mobility : null, sauna = filled(s.sauna) ? s.sauna : null
    if (!exercises.length && !Object.keys(conditioning).length && !mobility && !sauna) return say('Check off at least one set or fill in a block before finishing.', 'err')
    setBusy(true)
    const w = { id: uid(), workout_date: date, title: s.title, session_type: s.session_type, resting_hr: s.resting_hr ? n(s.resting_hr) : null, rpe: s.rpe ? n(s.rpe) : null,
      notes: s.notes, duration_seconds: secs ?? timer.elapsed, exercises, conditioning, mobility, sauna, pr_count: pc, medals, session_load: Math.round(((secs ?? timer.elapsed) / 60) * n(s.rpe)) || null, intervals: s.iv ? { work: n(s.iv.work), rest: n(s.iv.rest), rounds: n(s.iv.rounds), done: ivStats(s.iv).done } : null, bw_kg: data.bodyweight, bw_counted: data.profile?.bw_in_volume !== false, created_at: new Date().toISOString() }
    commit({ ...data, workouts: [w, ...data.workouts], prs, notes: nn }); setSession(null); timer.reset(); rest.stop()
    const r0 = await pushWorkout(w, changed), rn = nrows.length ? await pushNotes(nrows) : true, r = r0 === true ? rn : r0; setBusy(false)
    sync(r, `Workout saved${pc ? ` with ${pc} medal${pc > 1 ? 's' : ''}` : ''}.`); setTab('Calendar')
  }

  return (<div className="app">
    <style>{CSS}</style>
    {toast && <div className={'toast ' + toast.kind} role="status">{toast.kind === 'medal' && <MedalIcon />}<span>{toast.msg}</span></div>}
    <header className="hud"><button className="hello-b" onClick={() => setEdName(!edName)}><span className="hl">{greeting()}{name ? ', ' + name : ''}</span><span className="hd">{new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></button>
      <span className={'sdot ' + status} title={status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local only'} /></header>
    {edName && <div className="namebar"><input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} /></div>}
    <main>
      {tab === 'Today' && (session && !mini
        ? <Session s={session} setS={setSession} timer={timer} rest={rest} restLen={restLen} setRestLen={setRestLen} prev={prev} prs={data.prs} data={data} names={names} onCollapse={() => setMini(true)} onFinish={finish} busy={busy} onSaveSwap={saveSwap} onMedal={(m) => say(`${m.type} | ${m.name} | +${Math.round(m.delta * 10) / 10} ${m.u}`, 'medal')}
            onDiscard={() => { setSession(null); setMini(false); timer.reset(); rest.stop(); say('Session discarded.') }} />
        : <>{session && <button className="addx" onClick={() => setMini(false)}>Resume workout {clock(timer.elapsed)}</button>}<Home data={data} go={setTab} start={start} goals={goals} setGoals={setGoals} saveDaily={saveDaily} gapi={gApi} /></>)}
      {tab === 'Templates' && (edit
        ? <><h1>{data.templates.some((t) => t.id === edit.id) ? 'Edit template' : 'New template'}</h1><TemplateEditor t={edit} setT={setEdit} data={data} isNew={!data.templates.some((x) => x.id === edit.id)} onDelete={() => { delTemplate(edit.id); setEdit(null) }} onClose={() => setEdit(null)} /><div style={{ height: 84 }} />
          <div className="dock"><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn pri grow" onClick={() => saveTemplate(edit)}>Save template</button></div></>
        : <Templates data={data} start={start} onEdit={(t) => setEdit(normTpl(JSON.parse(JSON.stringify(t))))} onNew={(d) => setEdit(mkT(d))} onDup={dupTemplate} onDelete={delTemplate} onImport={importWorkouts} rec={recApi} />)}
      {tab === 'Calendar' && <Calendar data={data} setData={setData} say={say} />}
      {tab === 'Stats' && <Stats data={data} />}
      {tab === 'Profile' && <Profile key={status} data={data} name={name} onSave={saveProfile} say={say} onImport={importWorkouts} onMedia={saveMedia} />}
    </main>
    <nav><i className="ind" style={{ transform: `translateX(${Math.max(0, TABS.indexOf(tab)) * 100}%)` }} />{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}><Icon name={t} />{LBL[t]}</button>)}</nav>
  </div>)
}

const CSS = `
:root{--bg:#070b12;--s1:#111214;--s2:#1f2128;--ln:#2a2d35;--tx:#ffffff;--mut:#8e8e93;--ac:#8da4b8}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 -apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',sans-serif;-webkit-font-smoothing:antialiased}
.app{max-width:560px;margin:0 auto;min-height:100vh;padding:calc(env(safe-area-inset-top) + 8px) 16px calc(env(safe-area-inset-bottom) + 96px)}
header{display:flex;justify-content:space-between;align-items:center;padding:8px 0 16px;font-weight:600;letter-spacing:.01em}
.badge{font-size:12px;font-weight:500;color:var(--mut);border:1px solid var(--ln);border-radius:99px;padding:2px 10px}.badge.cloud{color:var(--ac);border-color:var(--ac)}
h1{font-size:26px;font-weight:600;margin:4px 0 16px;letter-spacing:-.02em}h2{font-size:17px;font-weight:600;margin:0 0 10px}
p{margin:0 0 10px}.mut{color:var(--mut)}.small{font-size:12px}.center{text-align:center}.note{color:var(--ac)}
.card{background:var(--s1);border:1px solid var(--s2);border-radius:14px;padding:16px;margin-bottom:14px}.card.ss{border-left:3px solid var(--ac)}
.row{display:flex;align-items:center}.gap{gap:8px;margin-top:8px}.between{justify-content:space-between}.grow{flex:1;min-width:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:16px}
.f{display:block;margin-bottom:12px}.f span{display:block;font-size:12px;color:var(--mut);margin-bottom:4px}
input,select,textarea{width:100%;min-height:44px;background:var(--bg);color:var(--tx);border:1px solid var(--ln);border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;outline:none}
input:focus,select:focus,textarea:focus{border-color:var(--ac)}input.title{font-weight:600;border:0;background:transparent;padding:6px 0;min-height:36px}
.seg{display:flex;background:var(--s1);border:1px solid var(--s2);border-radius:12px;padding:3px;margin-bottom:14px;gap:2px}
.seg button{flex:1;min-height:38px;border:0;border-radius:9px;background:transparent;color:var(--mut);font:inherit;font-size:14px;text-transform:capitalize}.seg button.on{background:var(--s2);color:var(--tx)}
.btn{min-height:48px;border-radius:12px;border:1px solid var(--ln);background:var(--s1);color:var(--tx);font:inherit;font-weight:500;padding:0 18px}.btn.pri{background:var(--ac);border-color:var(--ac);color:#070b12}.btn:disabled{opacity:.4}.wide{width:100%;margin-top:6px}
.clock{font-size:52px;font-weight:300;font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin-bottom:12px}.card.center .row{justify-content:center}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.chip{min-height:40px;padding:0 14px;border-radius:99px;border:1px solid var(--ln);background:var(--s1);color:var(--tx);font:inherit;font-size:14px}
.thumb{width:56px;height:56px;border-radius:10px;border:1px dashed var(--ln);display:grid;place-items:center;overflow:hidden;margin-right:12px;color:var(--mut);font-size:11px;flex:none}.thumb img{width:100%;height:100%;object-fit:cover}
.x{border:0;background:transparent;color:var(--mut);font-size:26px;width:40px;height:40px}.ssin{max-width:48%}
.set{display:grid;grid-template-columns:20px 1fr 1fr 78px 56px;gap:8px;align-items:center;margin-top:8px}.set b{color:var(--mut);font-weight:500;font-size:13px}
.ghost{font-size:12px;color:var(--mut);line-height:1.2}.pr{color:var(--ac);font-style:normal;font-weight:600;font-size:12px}.prev{font-size:13px;color:var(--mut);margin:0}
.drop{min-height:44px;border-radius:10px;border:1px solid var(--ln);background:transparent;color:var(--mut);font:inherit;font-size:12px}.drop.on{color:var(--ac);border-color:var(--ac)}.dropnote{margin-top:6px;min-height:38px;font-size:14px}
.ghostbtn{background:transparent;border:0;color:var(--ac);font:inherit;min-height:40px;padding:0 4px}
.acc{width:100%;background:transparent;border:0;color:var(--tx);font:inherit;font-weight:600;display:flex;justify-content:space-between;padding:0;min-height:28px;text-align:left}.acc.col{flex-direction:column;gap:2px;font-weight:400}.acc span{font-weight:400;color:var(--mut)}
.acc+.grid{margin-top:14px}.detail{margin-top:14px;padding-top:12px;border-top:1px solid var(--s2)}.line{margin:2px 0 8px;color:var(--mut)}
.pr-row{padding:12px 0;border-bottom:1px solid var(--s2)}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;background:rgba(7,11,18,.92);backdrop-filter:blur(14px);border-top:1px solid var(--s2);padding:6px 8px calc(env(safe-area-inset-bottom) + 6px)}
nav button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;background:transparent;border:0;color:var(--mut);font:inherit;font-size:11px;min-height:48px}nav button.on{color:var(--ac)}
.boot{display:grid;place-items:center;height:100vh;color:var(--mut)}
.chip.on{background:var(--ac);color:#070b12;border-color:var(--ac)}
.srow{display:grid;grid-template-columns:48px 1fr 1fr 64px;gap:8px;align-items:center;margin-top:8px}
.chk{height:48px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--mut);font:inherit;font-weight:600}.chk.on{background:var(--ac);border-color:var(--ac);color:#070b12}
.same{min-height:48px;border-radius:10px;border:1px solid var(--ln);background:transparent;color:var(--tx);font:inherit;font-size:13px}.same:disabled{opacity:.3}
.prline{margin:2px 0 0 56px;font-size:12px;color:var(--ac)}
.sbar{position:sticky;top:env(safe-area-inset-top);z-index:5;display:flex;justify-content:space-between;align-items:center;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--s2);margin-bottom:12px}
.sclock{font-size:30px;font-weight:300;font-variant-numeric:tabular-nums;line-height:1.1}.rest{display:flex;align-items:center;gap:6px}
.dock{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 64px);display:flex;gap:10px;padding:10px 16px;background:rgba(7,11,18,.96);border-top:1px solid var(--s2);z-index:6;max-width:560px;margin:0 auto}
.toast{position:fixed;left:16px;right:16px;top:calc(env(safe-area-inset-top) + 10px);z-index:20;padding:14px 16px;border-radius:12px;background:var(--s2);border:1px solid var(--ln);max-width:528px;margin:0 auto;font-weight:500}.toast.err{border-color:#b45454;color:#f2b8b8}.toast.ok{border-color:var(--ac)}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:10px 0}.cal .h{text-align:center;color:var(--mut);font-size:12px;padding:4px 0}
.cell{aspect-ratio:1;border-radius:10px;border:1px solid var(--s2);background:var(--s1);color:var(--tx);font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0}.cell.sel{border-color:var(--ac)}.cell.today{font-weight:700}
.dots{display:flex;gap:3px;height:6px}.dot{width:6px;height:6px;border-radius:50%}.dot.on{background:var(--ac)}.dot.ring{border:1px solid var(--mut)}
.delta{font-size:12px}.up{color:var(--ac)}.card .btn.wide{margin-top:10px}
:root{--bg:#000;--s1:#161618;--s2:#1C1C1E;--ln:#2A2A2D}.blue{color:#2F80ED}
.shead{position:sticky;top:calc(env(safe-area-inset-top) + 60px);z-index:6;background:#000;display:flex;align-items:center;gap:10px;padding:8px 0}
.rnd{min-width:48px;height:48px;border-radius:24px;background:#1C1C1E;border:0;color:#fff;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;font:inherit}.rnd small{color:#2F80ED;font-variant-numeric:tabular-nums;font-size:14px}
.finish{height:44px;padding:0 24px;border-radius:22px;border:0;background:#2F80ED;color:#fff;font-weight:600;font-size:17px;font-family:inherit}.finish:disabled{opacity:.5}
.sstats{display:flex;gap:18px;align-items:flex-end;border-top:1px solid #2A2A2D;border-bottom:1px solid #2A2A2D;padding:10px 0;margin-bottom:12px}.sstats span{display:block;font-size:12px;color:#8e8e93}.sstats b{font-size:19px;font-weight:500}.mini{display:flex;gap:2px;height:64px;margin-left:auto}.mini .afig{width:28px;height:auto}
.xcard{margin-bottom:26px}.xcard.ssx{border-left:3px solid #8b5cf6;padding-left:10px}.xh{position:relative;display:flex;align-items:center;gap:8px}.xthumb .athumb{border-radius:50%;margin:0;border:0}.xthumb{margin-right:4px}.xname{color:#2F80ED;font-size:19px;font-weight:600;line-height:1.2}
.dots,.vmini{width:40px;height:40px;border-radius:20px;border:0;background:transparent;color:#fff;display:grid;place-items:center;padding:0;flex:none}.vmini{border:1.5px solid #2A2A2D;color:#8e8e93;font-weight:600}.vmini.on{background:#2F80ED;border-color:#2F80ED;color:#fff}
.pills{display:flex;gap:10px;margin:12px 0}.pill2b{display:flex;align-items:center;gap:8px;height:44px;padding:0 16px;border-radius:14px;border:0;background:#1C1C1E;color:#fff;font:inherit}.pill2b.on{color:#2F80ED}
.srow2{display:grid;grid-template-columns:46px 1fr 74px 74px;gap:8px;align-items:center;margin:8px 0;position:relative;font-variant-numeric:tabular-nums}.srow2.live{grid-template-columns:46px 1fr 74px 74px 46px}
.srow2.hdr{font-size:12px;letter-spacing:.04em;color:#8e8e93;text-align:center;margin:12px 0 4px}.srow2.hdr span:first-child{text-align:left}.srow2.hdr span:last-child{display:grid;place-items:center}
.badge2{height:46px;border:0;border-radius:12px;background:#1C1C1E;color:#fff;font-weight:600;font-size:19px;font-family:inherit;padding:0}.badge2.warmup{color:#F5A623}.badge2.drop{color:#8b5cf6}.badge2.failure{color:#EF4444}
.prevc{text-align:center;color:#8e8e93;font-size:15px}.pill2{height:46px;border-radius:12px;border:1px solid #2A2A2D;background:#000;color:#fff;text-align:center;font-size:19px;padding:0;min-height:46px;min-width:0;width:100%}.pill2:focus{border-color:#2F80ED}
.ck2{height:46px;border-radius:12px;border:0;background:#1C1C1E;color:#8e8e93;display:grid;place-items:center;padding:0}.ck2.on{color:#30d158;background:rgba(48,209,88,.16)}.srow2.done{background:rgba(48,209,88,.07);border-radius:12px;box-shadow:0 0 0 4px rgba(48,209,88,.07)}
.addset{width:100%;height:46px;border-radius:14px;border:0;background:#1C1C1E;color:#fff;font:inherit;margin-top:6px}
.addx{width:100%;height:52px;border-radius:16px;border:0;background:#2F80ED;color:#fff;font-weight:600;font-size:18px;font-family:inherit;margin:8px 0}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.dk{height:52px;border-radius:16px;border:0;background:#1C1C1E;color:#fff;font:inherit;font-size:17px}.dk.red,.pop .red{color:#EF4444}.dk.wide2{width:100%;margin-top:8px;display:block}
.popbg{position:fixed;inset:0;z-index:40}.pop{position:absolute;left:0;top:50px;z-index:41;background:#1C1C1E;border:1px solid #2A2A2D;border-radius:14px;padding:6px;min-width:200px;box-shadow:0 12px 40px rgba(0,0,0,.7)}.pop.right{left:auto;right:0}
.pop button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:transparent;border:0;color:#fff;font:inherit;padding:10px 12px;border-radius:10px;min-height:44px}.pop button b{width:20px;text-align:center}.pop button:disabled{opacity:.3}
.m3d{position:relative;height:300px;margin:8px 0;touch-action:pan-y;user-select:none;-webkit-user-select:none}.m3d-gl{position:absolute;inset:0}.m3d-fb{position:absolute;inset:0}.m3d-fb .wbc-stage{margin:0}
.afig{position:relative;width:100%;aspect-ratio:100/220;background:#000;isolation:isolate}.afig-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;mix-blend-mode:lighten;filter:grayscale(1) brightness(.92);pointer-events:none}.afig-svg{position:absolute;inset:0;width:100%;height:100%}
.athumb{position:relative;display:inline-block;border-radius:12px;overflow:hidden;background:#000;flex:none;border:1px solid rgba(255,255,255,.1);margin-right:12px}.chip .athumb{margin:0 6px 0 0;vertical-align:middle;border-radius:8px}.fx .athumb,.msrow .athumb,.pr-row .athumb{margin-right:0}
.wbc{margin-bottom:12px;padding:14px;overflow:hidden}.wbc-stage{perspective:1100px;touch-action:pan-y;height:300px;display:grid;place-items:center;overflow:hidden;position:relative;margin:8px 0;user-select:none;-webkit-user-select:none}
.wbc-spin{transform-style:preserve-3d;width:136px;height:300px;position:relative;will-change:transform}.wbc-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.wbc-face.back{transform:rotateY(180deg)}
.wbc-rim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.2) 50%,transparent 65%);background-size:300% 100%;mix-blend-mode:screen;opacity:0}
.goals{margin-bottom:12px}.gitem{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;background:transparent;border:0;border-top:1px solid rgba(255,255,255,.07);color:#fff;font:inherit;text-align:left;padding:8px 0}
.gbox{width:36px;height:36px;border-radius:11px;border:2px solid #3a3d46;display:grid;place-items:center;flex:none;transition:all .2s;color:#fff;font-size:19px}.gbox.on{background:#10b981;border-color:#10b981;box-shadow:0 0 18px rgba(16,185,129,.55);animation:pop .3s ease-out}
.gitem.done b{text-decoration:line-through;color:#8e8e93}.gitem.done .cat{opacity:.4}.complete{display:flex;align-items:center;justify-content:space-between;margin:12px 0 4px}.pill.ok{border-color:#10b981;color:#10b981}.cat{flex:none}
.rsteps{list-style:none;padding:0;margin:8px 0 12px}.rsteps li{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid rgba(255,255,255,.06)}
.seg.tight{overflow-x:auto}.seg.tight button{flex:none;padding:0 12px;font-size:13px;white-space:nowrap}
.ivbig{display:flex;flex-direction:column;align-items:center;padding:18px;border-radius:18px;margin:10px 0;transition:background .3s}.ivbig span{letter-spacing:.14em;font-size:13px;font-weight:600}.ivbig b{font-size:68px;line-height:1;font-variant-numeric:tabular-nums}
.rpe{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:10px 0}.rpe .chip{min-height:48px;padding:0}.heat{width:100%;height:auto;max-height:340px}
:root{--bg:#000;--s1:#111214;--s2:#16181d;--ln:rgba(255,255,255,.07);--mut:#8e8e93;--tx:#fff;--ac:#0A84FF}
body,.app,.sbar{background:#000}.app{padding-bottom:calc(env(safe-area-inset-bottom) + 120px)}
.card,.sheet{background:#111214;border:1px solid rgba(255,255,255,.07);border-radius:18px;transition:transform .18s ease,border-color .2s}.card:active{transform:scale(.992)}
header.hud{background:rgba(0,0,0,.78);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-bottom:1px solid rgba(255,255,255,.06)}
.sdot{width:10px;height:10px;border-radius:50%;background:#64748b;box-shadow:0 0 0 4px rgba(100,116,139,.18)}.sdot.cloud{background:#30d158;box-shadow:0 0 0 4px rgba(48,209,88,.18)}.sdot.offline{background:#ff453a;box-shadow:0 0 0 4px rgba(255,69,58,.18)}
nav{left:50%;right:auto;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 12px);width:min(92vw,430px);padding:6px;border-radius:30px;background:rgba(28,28,30,.55);backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);border:1px solid rgba(255,255,255,.1);box-shadow:0 10px 40px rgba(0,0,0,.6);z-index:30}
nav button{position:relative;z-index:1;transition:color .25s}nav button.on{color:#fff}
.ind{position:absolute;top:6px;bottom:6px;left:6px;width:calc((100% - 12px)/5);border-radius:24px;background:rgba(10,132,255,.28);box-shadow:inset 0 0 0 1px rgba(10,132,255,.5);transition:transform .5s cubic-bezier(.34,1.56,.64,1)}
.dock{bottom:calc(env(safe-area-inset-bottom) + 88px);background:rgba(0,0,0,.9);border-top:1px solid rgba(255,255,255,.08)}
.btn.pri{background:#0A84FF;border-color:#0A84FF;color:#fff}.btn{transition:transform .15s,background .2s}.btn:active,.chip:active,.glass:active{transform:scale(.97)}
.glass{background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.025));border:1px solid rgba(255,255,255,.08);border-radius:20px;padding:14px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);transition:transform .15s}
.pulse{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}.pulse .glass{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;min-height:170px}.pulse .glass .bar{width:100%}
.strip{margin-bottom:12px;display:flex;flex-direction:column;gap:4px}.strip b{font-size:20px;font-weight:600}
.ring2{position:relative}.ring2::before{content:'';position:absolute;inset:-14px;background:radial-gradient(circle,rgba(10,132,255,.35),transparent 65%);filter:blur(10px);z-index:0}.ring2 svg,.ring2 div{position:relative;z-index:1}.ring2 div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}.ring2 b{font-size:28px;font-variant-numeric:tabular-nums}.ring2 span{font-size:11px;color:var(--mut)}.arc{transition:stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)}
.bar i{transition:width .9s cubic-bezier(.2,.8,.2,1);background:#0A84FF}.bar{background:#1f2128}
.stack{display:flex;gap:3px;height:12px;border-radius:6px;overflow:hidden;margin:8px 0}.stack i{border-radius:3px;transition:flex .6s}.legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--mut)}.legend u{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
.mav{display:inline-grid;place-items:center;border-radius:50%;background:#fff;overflow:hidden;flex:none;margin-right:12px}.mav svg,.mav img{width:100%;height:100%;object-fit:cover}
.m3{display:grid;grid-template-columns:repeat(3,1fr);margin:10px 0}.m3 span{display:block;font-size:11px;color:var(--mut)}.m3 b{font-variant-numeric:tabular-nums;font-size:16px}
.fx{display:flex;align-items:center;gap:10px;padding:6px 0}.fx .mav{margin:0}.fx.ssx{border-left:3px solid #a855f7;padding-left:8px}.msrow{display:flex;gap:10px;align-items:center;margin:10px 0}
.sheet-bg{position:fixed;inset:0;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);z-index:50;display:flex;align-items:flex-end;animation:fade .2s}.sheet{width:100%;max-width:560px;margin:0 auto;max-height:86vh;overflow:auto;border-radius:24px 24px 0 0;padding:10px 18px calc(env(safe-area-inset-bottom) + 20px);background:#16181d;animation:slide .35s cubic-bezier(.2,.9,.2,1)}
.grab{width:40px;height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin:6px auto 12px}
@keyframes slide{from{transform:translateY(100%)}to{transform:none}}@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{0%{transform:scale(.7)}60%{transform:scale(1.18);box-shadow:0 0 0 8px rgba(10,132,255,.25)}100%{transform:scale(1)}}
.chk.on,.vbtn.on,.box.on{animation:pop .3s ease-out}.chk.on,.vbtn.on{background:#0A84FF;border-color:#0A84FF;color:#fff}
@keyframes shimmer{from{background-position:-200% 0}to{background-position:200% 0}}
.toast.medal,.pill.amber{background-image:linear-gradient(110deg,transparent 30%,rgba(251,191,36,.35) 50%,transparent 70%);background-size:200% 100%;animation:shimmer 2.2s linear infinite}.toast.medal{box-shadow:0 0 40px rgba(251,191,36,.25)}
.tg.w{flex:none;padding:0 12px;min-height:34px}.tg.on2{color:#0A84FF;border-color:#0A84FF}
.kv{display:grid;grid-template-columns:90px 1fr auto;gap:8px;align-items:center;margin:8px 0}.kv code{font-size:11px;word-break:break-all;color:#cbd5e1}.steps{padding-left:18px;color:var(--mut);font-size:13px}.steps li{margin:6px 0}
.chip.on{background:#0A84FF;border-color:#0A84FF}.seg button.on{background:rgba(10,132,255,.28);box-shadow:inset 0 0 0 1px #0A84FF}
:root{--bg:#000000;--s1:#111214;--s2:#1f2128;--ln:#2a2d35;--mut:#8e8e93;--tx:#ffffff}
body{font-family:Inter,-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',sans-serif;font-size:15.5px;font-variant-numeric:normal;background:var(--bg)}
input,.num,.mono,.delta,.chk,.box,.clock,.sclock,.ring b,.tele b,.stat b,.kpi,.big-n,.vbtn,.pr-row{font-variant-numeric:tabular-nums}
.card::before,.card::after{display:none}
.card{background:var(--s1);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:18px;margin-bottom:16px}.card.accent{border-color:rgba(10,132,255,.35)}
nav button,.f span,h3.grp{text-transform:none;letter-spacing:0}h1,h2{letter-spacing:-.01em}
.hl{font-size:17px;font-weight:600;letter-spacing:0}.hd{font-size:12px;letter-spacing:0;color:var(--mut)}.badge{letter-spacing:0;font-size:12px}
header.hud,nav,.dock{background:rgba(0,0,0,.95);border-color:rgba(255,255,255,.12)}.sbar{background:var(--bg);top:calc(env(safe-area-inset-top) + 60px)}
.tele div{border-color:rgba(255,255,255,.16)}.tele span{letter-spacing:0;font-size:10px}
.hr{display:flex;align-items:center;gap:8px}.pbtn{width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:transparent;color:var(--mut);display:grid;place-items:center;padding:0}.pbtn.on{color:var(--ac);border-color:var(--ac)}
.dn{color:#94a3b8}.kpi{display:block;font-size:22px;font-weight:600;margin:2px 0}.goalrow,.hist,.swap{border-color:rgba(255,255,255,.14)}
header.hud{position:sticky;top:env(safe-area-inset-top);z-index:15;background:rgba(7,11,18,.96);padding:10px 0;border-bottom:1px solid rgba(10,132,255,.22);margin-bottom:12px;min-height:52px}
.hello-b{background:transparent;border:0;color:var(--tx);font:inherit;text-align:left;padding:0;display:flex;flex-direction:column;gap:2px;min-height:36px}
.hl,.hd,.badge{font-variant-numeric:tabular-nums;letter-spacing:.12em}.hl{font-size:14px}.hd{font-size:11px;color:var(--mut)}.badge{font-size:11px}.namebar{margin-bottom:12px}
body{font-variant-numeric:tabular-nums}
.card{border-color:rgba(10,132,255,.22);background:linear-gradient(180deg,#111214,#0a101b);border-radius:10px;position:relative}
.card::before,.card::after{content:'';position:absolute;width:9px;height:9px;pointer-events:none}
.card::before{top:-1px;left:-1px;border-top:2px solid #0A84FF;border-left:2px solid #0A84FF;border-top-left-radius:10px}
.card::after{bottom:-1px;right:-1px;border-bottom:2px solid #0A84FF;border-right:2px solid #0A84FF;border-bottom-right-radius:10px}
nav{border-top-color:rgba(10,132,255,.22)}nav button,.f span,h3.grp{letter-spacing:.06em;text-transform:uppercase}
.sclock,.ring b,.clock,.stat b,.tele b,.mono{font-variant-numeric:tabular-nums}
.sbar{top:calc(env(safe-area-inset-top) + 52px);flex-wrap:wrap;padding-bottom:6px}
.tele{flex-basis:100%;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.tele div{border:1px solid rgba(10,132,255,.22);border-radius:8px;padding:6px 4px;text-align:center}
.tele b{display:block;font-size:17px;color:#ffffff}.tele span{font-size:9px;letter-spacing:.1em;color:var(--mut)}.tele .gold{border-color:#fbbf24}.tele .gold b{color:#fbbf24}
.srow{grid-template-columns:52px 1fr 1fr}.sblock{margin-top:8px}.sact{display:flex;gap:6px;margin-top:4px}
.tg{flex:1;min-height:36px;border-radius:8px;border:1px solid rgba(10,132,255,.22);background:transparent;color:var(--mut);font:inherit;font-size:12px}.tg.on{color:#fbbf24;border-color:#fbbf24}.tg:disabled{opacity:.3}
.vbtn{width:56px;height:56px;border-radius:12px;border:1.5px solid var(--ln);background:transparent;color:var(--mut);font:600 20px Inter,-apple-system,sans-serif;flex:none;margin-left:10px}.vbtn.on{background:rgba(10,132,255,.2);border-color:#0A84FF;color:#ffffff}.card.fin{opacity:.85}
input.cnote{margin:8px 0;font-size:14px;min-height:40px}.wrap{flex-wrap:wrap}.hist,.swap{margin-top:10px;padding-top:10px;border-top:1px solid rgba(10,132,255,.22)}
.mrow{display:grid;grid-template-columns:84px 1fr;gap:4px 10px;align-items:center;margin:8px 0}.mrow>span:last-child{grid-column:1/3;font-size:12px;color:var(--mut)}.bar{height:8px;background:#1f2128;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:#0A84FF}
.amber{color:#fbbf24}.big-n{font:600 32px Inter,-apple-system,sans-serif;color:#fbbf24}.pill.amber{border-color:#fbbf24;color:#fbbf24}em.pr{color:#fbbf24}
.toast{display:flex;align-items:center;gap:10px}.toast.medal{border-color:#fbbf24;color:#fde68a;background:#1a1405}
.goalrow{display:flex;align-items:center;gap:8px;border-top:1px solid rgba(10,132,255,.22)}.goalrow .goal{border-top:0;flex:1}.goalrow .btn{min-height:40px;padding:0 14px}
:root{--ac:#0A84FF}
.btn.pri{background:#2563eb;border-color:#0A84FF;color:#fff}.btn.pri:disabled{background:#0b3a7a}
.chip.on,.chk.on{background:#2563eb;border-color:#0A84FF;color:#fff}
.seg button.on{background:rgba(10,132,255,.3);color:#fff;box-shadow:inset 0 0 0 1px #0A84FF}
.cell.sel{border-color:#0A84FF;background:rgba(10,132,255,.28)}.card.accent{border-color:#0b3a7a}.badge.cloud{color:#0A84FF;border-color:#0A84FF}
input:focus,select:focus,textarea:focus{border-color:#0A84FF}
.ring{position:relative;width:84px;height:84px}.ring svg{position:absolute;inset:0}.ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}.ring b{font-size:16px;font-weight:600}.ring span{font-size:10px;color:var(--mut)}
.hello{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}.hi{font-size:17px;font-weight:600;color:var(--tx);padding:0;min-height:32px}
h1.date{font-size:32px;line-height:1.1;margin:10px 0 16px}
.goal{display:flex;align-items:center;gap:12px;width:100%;min-height:50px;background:transparent;border:0;border-top:1px solid var(--s2);color:var(--tx);font:inherit;text-align:left;padding:0}
.box{width:26px;height:26px;border-radius:8px;border:1.5px solid var(--ln);display:grid;place-items:center;font-size:15px;color:#fff;flex:none}.box.on{background:#2563eb;border-color:#0A84FF}
.btn.big{min-height:56px;font-size:16px}.days{display:flex;gap:6px;overflow-x:auto;margin-bottom:14px}.days .chip{flex:none;padding:0 14px}
h3.grp{font-size:13px;font-weight:600;color:var(--mut);margin:18px 0 8px}
.pill{display:inline-block;font-size:11px;font-style:normal;padding:1px 8px;border-radius:99px;border:1px solid #0A84FF;color:#0A84FF}
.stat{padding:12px}.stat b{display:block;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.stat span{font-size:11px;color:var(--mut)}
`
