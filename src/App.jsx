import { useEffect, useRef, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { isCloud, load, saveLocal, pushWorkout, pushSchedule, pushTemplate, deleteTemplate, pushNotes, pushProfile } from './supabaseClient'

/* ---------- helpers ---------- */
const n = (v) => parseFloat(v) || 0
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))
const today = () => new Date().toLocaleDateString('en-CA')
const clock = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (v) => String(v).padStart(2, '0'); return (h ? h + ':' : '') + p(m) + ':' + p(x) }
const key = (s) => s.trim().toLowerCase()
const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs/Core', 'Forearms']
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
const txt0 = (e, s) => e.mode === 'timed' ? `${n(s.sec)}s${n(s.weight) ? ' +' + s.weight : ''}` : e.mode === 'distance' ? `${n(s.dist)}m${n(s.sec) ? ' in ' + s.sec + 's' : ''}` : `${e.mode === 'bodyweight' ? 'BW+' : ''}${n(s.weight)} x ${n(s.reps)}`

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
const Seg = ({ opts, val, on }) => <div className="seg">{opts.map((o) => <button key={o} className={o === val ? 'on' : ''} onClick={() => on(o)}>{o}</button>)}</div>
const Fields = ({ defs, v, set }) => <div className="grid">{defs.map(([k, l, t]) =>
  <label className="f" key={k}><span>{l}</span><input value={v[k] || ''} inputMode={t ? 'text' : 'decimal'} onChange={(e) => set({ ...v, [k]: e.target.value })} /></label>)}</div>

/* ---------- v2 ---------- */
Object.assign(ICON, { Templates: <path d="M5 7h14M5 12h14M5 17h9" />, Calendar: ICON.Schedule })
const AC = '#38bdf8', DIM = '#6b86a3'
const AX = { stroke: '#6b86a3', fontSize: 11, tickLine: false, axisLine: false }
const MODES = ['weight', 'bodyweight', 'timed', 'distance']
const eff = (d) => (d.profile?.bw_in_volume === false ? 0 : d.bodyweight)
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
const pad = (v) => String(v).padStart(2, '0')
const fk = (e) => ({ a: e.mode === 'distance' ? 'dist' : 'weight', b: e.mode === 'timed' || e.mode === 'distance' ? 'sec' : 'reps' })
const fl = (e) => ({ a: e.mode === 'weight' ? 'kg' : e.mode === 'distance' ? 'm' : '+ kg', b: fk(e).b })
const wVol = (w) => (w.exercises || []).reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.warm ? 0 : s.volume || 0), 0), 0)
const blankSet = () => ({ weight: '', reps: '', sec: '', dist: '', drop: false, dropNote: '', done: false, warm: false })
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

function TemplateEditor({ t, setT, names }) {
  const upd = (id, p) => setT({ ...t, exercises: t.exercises.map((e) => (e.id === id ? { ...e, ...p } : e)) })
  const fill = (e, field, v) => upd(e.id, { sets: e.sets.map((s) => ({ ...s, [field]: v })) })
  const resize = (e, k) => upd(e.id, { sets: k < e.sets.length ? e.sets.slice(0, k) : [...e.sets, ...Array.from({ length: k - e.sets.length }, () => ({ ...e.sets[e.sets.length - 1], done: false }))] })
  return (<>
    <datalist id="names">{names.map((x) => <option key={x} value={x} />)}</datalist>
    <section className="card">
      <label className="f"><span>Template name</span><input value={t.name} placeholder="Upper" onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
      <label className="f"><span>Session type</span><select value={t.session_type} onChange={(e) => setT({ ...t, session_type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
    </section>
    <section className="card"><p className="mut">Days (optional)</p><div className="chips">{DAYS.map((d, i) => <button key={d} className={'chip' + ((t.days || []).includes(i) ? ' on' : '')} onClick={() => setT({ ...t, days: (t.days || []).includes(i) ? t.days.filter((x) => x !== i) : [...(t.days || []), i] })}>{d.slice(0, 3)}</button>)}</div></section>
    {domOf(t) === 'Gym' && t.exercises.map((e) => { const k = fk(e), l = fl(e); return (
      <section key={e.id} className={'card' + (e.superset ? ' ss' : '')}>
        <div className="row"><input className="title grow" list="names" placeholder="Exercise name" value={e.name} onChange={(x) => upd(e.id, { name: x.target.value })} />
          <button className="x" aria-label="Remove" onClick={() => setT({ ...t, exercises: t.exercises.filter((x) => x.id !== e.id) })}>&times;</button></div>
        <div className="row gap"><select value={e.muscle} onChange={(x) => upd(e.id, { muscle: x.target.value })}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
          <input className="ssin" placeholder="Superset label" value={e.superset} onChange={(x) => upd(e.id, { superset: x.target.value })} /></div>
        <Seg opts={MODES} val={e.mode} on={(mode) => upd(e.id, { mode })} />
        <div className="grid3">
          <label className="f"><span>Sets</span><input inputMode="numeric" value={e.sets.length} onChange={(x) => { const v = Math.min(12, Math.max(1, n(x.target.value))); resize(e, v) }} /></label>
          <label className="f"><span>Target {l.a}</span><input inputMode="decimal" value={e.sets[0][k.a] ?? ''} onChange={(x) => fill(e, k.a, x.target.value)} /></label>
          <label className="f"><span>Target {l.b}</span><input inputMode="numeric" value={e.sets[0][k.b] ?? ''} onChange={(x) => fill(e, k.b, x.target.value)} /></label>
        </div>
      </section>) })}
    {domOf(t) === 'Gym' && <><p className="mut">Add exercise</p>
    <div className="chips">{MUSCLES.map((m) => <button key={m} className="chip" onClick={() => setT({ ...t, exercises: [...t.exercises, mkEx(m)] })}>{m}</button>)}</div></>}
    {domOf(t) !== 'Gym' && <Blocks o={t} set={setT} only={domOf(t) === 'Mobility' ? ['mobility', 'sauna'] : Object.keys(COND)} />}
  </>)
}

function Session({ data, s, setS, timer, rest, restLen, setRestLen, prev, prs, names, onFinish, onDiscard, busy, onSaveSwap, onMedal }) {
  const [sure, setSure] = useState(false), [nm, setNm] = useState(''), [review, setReview] = useState(false), [dur, setDur] = useState(''), [sw, setSw] = useState(null), [hi, setHi] = useState(null), [swn, setSwn] = useState('')
  const upd = (id, fn) => setS({ ...s, exercises: s.exercises.map((e) => (e.id === id ? fn(e) : e)) })
  const row = (e, i, p) => upd(e.id, (x) => ({ ...x, sets: x.sets.map((r, j) => (j === i ? { ...r, ...p } : r)) }))
  const add = (e, drop, warm) => upd(e.id, (x) => { const l = x.sets[x.sets.length - 1] || {}; return { ...x, sets: [...x.sets, { ...blankSet(), weight: l.weight ?? '', reps: l.reps ?? '', sec: l.sec ?? '', dist: l.dist ?? '', drop, warm: !!warm }] } })
  const doneN = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const wd = (e) => e.sets.filter((x) => x.done && !x.warm)
  const vol = s.exercises.reduce((a, e) => a + wd(e).reduce((b, x) => b + setVol(e, x, eff(data)), 0), 0)
  const setsDone = s.exercises.reduce((a, e) => a + wd(e).length, 0), exDone = s.exercises.filter((e) => e.done).length
  const medals = s.exercises.flatMap((e) => detect(data, e, eff(data))), seen = useRef(null), mk = medals.map((m) => m.name + m.type).join('|')
  useEffect(() => { const ks = medals.map((m) => m.name + m.type); if (seen.current === null) { seen.current = new Set(ks); return }
    medals.forEach((m, i) => { if (!seen.current.has(ks[i])) { seen.current.add(ks[i]); onMedal(m) } }) }, [mk])
  const alts = (e) => [...new Set([...data.workouts.flatMap((w) => w.exercises || []), ...data.templates.flatMap((t) => t.exercises)].filter((x) => x.muscle === e.muscle).map((x) => x.name))].filter((x) => x && key(x) !== key(e.name)).slice(0, 8)
  const swap = (e, name) => upd(e.id, (x) => ({ ...x, name, swapped: true, note: data.notes?.[key(name)] ?? '' }))
  if (review) return <Review s={s} setS={setS} data={data} medals={medals} prevMedals={data.workouts[0]?.medals?.length || 0} dur={dur} setDur={setDur} onSave={() => onFinish(parseDur(dur))} onBack={() => setReview(false)} busy={busy} />
  return (<>
    <datalist id="names">{names.map((x) => <option key={x} value={x} />)}</datalist>
    <div className="sbar">
      <div><Ring value={rest.left > 0 ? rest.left : timer.elapsed % 60} max={rest.left > 0 ? n(restLen) : 60} label={clock(timer.elapsed)} sub={rest.left > 0 ? 'rest ' + rest.left + 's' : 'elapsed'} /><button className="ghostbtn" onClick={timer.running ? timer.pause : timer.start}>{timer.running ? 'Pause' : 'Resume'}</button></div>
      <div className="rest">{rest.left > 0
        ? <><b>Rest {clock(rest.left)}</b><button className="ghostbtn" onClick={() => rest.add(15)}>+15s</button><button className="ghostbtn" onClick={rest.stop}>Skip</button></>
        : <button className="ghostbtn" onClick={() => rest.start(n(restLen))}>Start rest</button>}</div>
      <div className="tele"><div><b>{Math.round(vol).toLocaleString()}</b><span>Volume kg</span></div><div><b>{setsDone}</b><span>Sets</span></div><div><b>{exDone}/{s.exercises.length}</b><span>Exercises</span></div><div className={medals.length ? 'gold' : ''}><b>{medals.length}</b><span>Medals</span></div></div>
    </div>
    <h1>{s.title}</h1>
    <p className="mut small">Rest length (seconds)</p>
    <Seg opts={['60', '90', '120', '180']} val={restLen} on={setRestLen} />
    {s.exercises.map((e) => { const k = fk(e), l = fl(e), pv = prev(e.name); let wn = 0, wi = 0; const wc = e.sets.filter((r) => r.warm).length
      return (
      <section key={e.id} className={'card' + (e.superset ? ' ss' : '') + (e.done ? ' fin' : '')}>
        <div className="row between"><div className="grow"><h2 style={{ margin: 0 }}>{e.name || 'Unnamed exercise'}</h2><span className="mut small">{e.muscle}{e.superset ? ' | Superset ' + e.superset : ''}</span></div>
          <button className={'vbtn' + (e.done ? ' on' : '')} aria-label="Exercise completed" onClick={() => upd(e.id, (x) => ({ ...x, done: !x.done }))}>V</button></div>
        <Seg opts={MODES} val={e.mode} on={(mode) => upd(e.id, (x) => ({ ...x, mode }))} />
        <input className="cnote" placeholder="Coach note (form cues, grip, setup)" value={e.note || ''} onChange={(x) => upd(e.id, (y) => ({ ...y, note: x.target.value }))} />
        {pv && <p className="prev">Last ({pv.date}): {pv.sets.filter((x) => !x.warm).map((x) => setTxt(e, x)).join(' / ')}</p>}
        {e.sets.map((r, i) => { const src = i > 0 ? e.sets[i - 1] : pv?.sets.filter((x) => !x.warm)[0]; const lab = r.warm ? (wc > 1 ? 'W' + (++wi) : 'W') : (++wn) + (r.drop ? 'D' : ''); return (
          <div key={i} className="sblock">
            <div className="srow">
              <button className={'chk' + (r.done ? ' on' : '')} aria-label="Complete set" onClick={() => { row(e, i, { done: !r.done }); if (!r.done) rest.start(n(restLen)) }}>{r.done ? '\u2713' : lab}</button>
              <input inputMode="decimal" placeholder={l.a} value={r[k.a] ?? ''} onChange={(x) => row(e, i, { [k.a]: x.target.value })} />
              <input inputMode="numeric" placeholder={l.b} value={r[k.b] ?? ''} onChange={(x) => row(e, i, { [k.b]: x.target.value })} />
            </div>
            <div className="sact">
              <button className={'tg' + (r.warm ? ' on' : '')} onClick={() => row(e, i, { warm: !r.warm })}>{r.warm ? 'Warm-up' : 'Working'}</button>
              <button className="tg" disabled={!src} onClick={() => row(e, i, { weight: src.weight ?? '', reps: src.reps ?? '', sec: src.sec ?? '', dist: src.dist ?? '' })}>Duplicate last</button>
              <button className="tg" onClick={() => upd(e.id, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}>Delete</button>
            </div></div>) })}
        <div className="row gap wrap"><button className="ghostbtn" onClick={() => add(e, false, false)}>Add set</button><button className="ghostbtn" onClick={() => add(e, false, true)}>Add warm-up</button><button className="ghostbtn" onClick={() => add(e, true, false)}>Add drop set</button></div>
        <div className="row gap wrap"><button className="ghostbtn" onClick={() => setHi(hi === e.id ? null : e.id)}>History</button><button className="ghostbtn" onClick={() => setSw(sw === e.id ? null : e.id)}>Swap</button>
          <select style={{ width: 'auto', minHeight: 36 }} value={e.muscle} onChange={(x) => upd(e.id, (y) => ({ ...y, muscle: x.target.value }))}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
          <button className="ghostbtn" onClick={() => setS({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) })}>Remove</button></div>
        {hi === e.id && <ExerciseHistory data={data} name={e.name} />}
        {sw === e.id && <div className="swap"><p className="mut small">Replace with same-muscle alternative</p>
          <div className="chips">{alts(e).map((a) => <button key={a} className="chip" onClick={() => swap(e, a)}>{a}</button>)}</div>
          <div className="row gap"><input placeholder="Other exercise name" value={swn} onChange={(x) => setSwn(x.target.value)} /><button className="btn" disabled={!swn.trim()} onClick={() => { swap(e, swn.trim()); setSwn('') }}>Swap</button></div>
          {e.swapped && s.tid && e.tx && <button className="btn wide" onClick={() => onSaveSwap(s.tid, e.tx, e.name)}>Save swap to template</button>}</div>}
      </section>) })}
    <div className="row gap"><input list="names" placeholder="Add exercise by name" value={nm} onChange={(x) => setNm(x.target.value)} />
      <button className="btn" disabled={!nm.trim()} onClick={() => { setS({ ...s, exercises: [...s.exercises, { ...mkEx('Chest'), name: nm.trim() }] }); setNm('') }}>Add</button></div>
    <p />
    <Blocks o={s} set={(o) => setS(o)} />
    <section className="card"><h2>Wrap up</h2>
      <div className="grid"><label className="f"><span>Resting HR</span><input inputMode="numeric" value={s.resting_hr} onChange={(x) => setS({ ...s, resting_hr: x.target.value })} /></label>
        <label className="f"><span>Session RPE (1-10)</span><input inputMode="decimal" value={s.rpe} onChange={(x) => setS({ ...s, rpe: x.target.value })} /></label></div>
      <label className="f"><span>Notes</span><textarea rows="2" value={s.notes} onChange={(x) => setS({ ...s, notes: x.target.value })} /></label>
      <p className="mut small">{doneN} sets checked off. Only checked sets are saved.</p></section>
    <div style={{ height: 84 }} />
    <div className="dock"><button className="btn" onClick={() => (sure ? onDiscard() : setSure(true))}>{sure ? 'Tap again to discard' : 'Discard'}</button>
      <button className="btn pri grow" disabled={busy} onClick={() => { setDur(clock(timer.elapsed)); setReview(true) }}>{busy ? 'Saving' : 'Finish & Review'}</button></div>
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
    <Seg opts={['Volume', 'Exercises', 'Muscles', 'Progress']} val={sub} on={setSub} />
    {sub === 'Muscles' ? <Muscles data={data} /> : sub === 'Progress' ? <Progress data={data} /> : sub === 'Volume' ? <section className="card">
      <Seg opts={['Session', 'Week', 'Month']} val={per} on={setPer} />
      <select value={f} onChange={(e) => setF(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <p className="mut">{unitLabel(f)}</p>
      {pts.length ? <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={pts}><CartesianGrid stroke="#13203a" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={44} />
        <Tooltip contentStyle={{ background: '#0c1320', border: '1px solid #24507a', borderRadius: 8 }} />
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

const DOMS = ['Gym', 'Mobility', 'Conditioning']
function Ring({ value, max, label, sub }) {
  const r = 34, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, value / max))
  return <div className="ring"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r={r} fill="none" stroke="#13203a" strokeWidth="5" />
    <circle cx="42" cy="42" r={r} fill="none" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform="rotate(-90 42 42)" /></svg>
    <div><b>{label}</b><span>{sub}</span></div></div>
}
const PRList = ({ prs }) => {
  const l = Object.values(prs).sort((a, b) => b.achieved_at.localeCompare(a.achieved_at)).slice(0, 6)
  return l.length ? <><h2 style={{ marginTop: 18 }}>Personal records</h2>{l.map((p) => <div key={p.exercise_name} className="row between pr-row"><span>{p.exercise_name}</span>
    <span className="mut">{p.best_weight_kg} x {p.best_reps}<em className="pill amber" style={{ marginLeft: 8 }}>{p.achieved_at}</em></span></div>)}</> : null
}

const GROUPS = { Chest: ['Chest'], Back: ['Back'], Shoulders: ['Shoulders'], Arms: ['Biceps', 'Triceps', 'Forearms'], Quads: ['Quads'], Hamstrings: ['Hamstrings'], Glutes: ['Glutes'], Calves: ['Calves'], Core: ['Abs/Core'] }
const parseDur = (t) => { const p = String(t).split(':').map(n); return Math.max(0, Math.round(p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60)) }
const MedalIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="15" r="5" /><path d="M9 3l3 6 3-6M12 12.5v5" /></svg>

/* Working-set history for one exercise (warm-ups excluded) */
const hist = (data, name) => {
  const k = key(name); let mw = 0, mv = 0, any = false; const rm = {}
  data.workouts.forEach((w) => (w.exercises || []).filter((e) => key(e.name) === k).forEach((e) => {
    any = true; let v = 0
    e.sets.filter((s) => !s.warm).forEach((s) => { v += s.volume || 0; mw = Math.max(mw, n(s.weight)); rm[n(s.weight)] = Math.max(rm[n(s.weight)] || 0, n(s.reps)) })
    mv = Math.max(mv, v) }))
  return { any, mw, mv, rm }
}
/* Weight PR, reps PR (at the same load) and volume PR vs previous sessions. Working sets only. */
const detect = (data, e, bw) => {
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
      <div style={{ height: 190 }}><ResponsiveContainer><LineChart data={rows}><CartesianGrid stroke="#13203a" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={40} />
        <Tooltip contentStyle={{ background: '#0c1320', border: '1px solid #24507a', borderRadius: 8 }} /><Line type="monotone" dataKey={m} stroke={AC} strokeWidth={2} dot={{ r: 3, fill: '#070b12', stroke: AC }} /></LineChart></ResponsiveContainer></div>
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
    <section className="card"><h2>Medals earned</h2>
      <p><span className="big-n">{medals.length}</span> <span className="mut">vs {prevMedals} in your previous workout</span></p>
      <p className="mut small">{['WEIGHT PR', 'REPS PR', 'VOLUME PR'].map((t) => `${t.split(' ')[0]} ${medals.filter((m) => m.type === t).length}`).join(' | ')}</p>
      {medals.map((m, i) => <p className="line amber" key={i}>{m.type} | {m.name} | +{Math.round(m.delta * 10) / 10} {m.u}</p>)}</section>
    <section className="card"><h2>Exercise order</h2>
      {s.exercises.map((e, i) => <div className="row between pr-row" key={e.id}><span>{e.name || 'Unnamed'}</span><span className="row gap" style={{ margin: 0 }}>
        <button className="ghostbtn" onClick={() => mv(i, -1)}>Up</button><button className="ghostbtn" onClick={() => mv(i, 1)}>Down</button>
        <button className="ghostbtn" onClick={() => setS({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) })}>Remove</button></span></div>)}
      <p className="mut small">To add sets or swap an exercise, go back to the session.</p></section>
    <section className="card"><h2>Muscle group volume</h2>
      {rows.length ? rows.map((r) => <div className="mrow" key={r.g}><span>{r.g}</span><div className="bar"><i style={{ width: (r.v / tot * 100) + '%' }} /></div><span className="mono">{Math.round(r.v)} kg | {r.c} sets | {Math.round(r.v / tot * 100)}%</span></div>) : <p className="mut">No completed working sets.</p>}</section>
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
    <h1 className="date">{d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
    <section className="card accent">
      <div className="row between"><h2>Today's goals</h2><span className="mut mono">{nd}/{rows.length}</span></div>
      {rows.length ? rows.map((r) => <div className="goalrow" key={r.id}>
        <button className="goal" onClick={() => toggle(r)}><span className={'box' + (isDone(r) ? ' on' : '')}>{isDone(r) ? '\u2713' : ''}</span><span><b>{r.label}</b><br /><span className="mut small">{r.sub}</span></span></button>
        {!isDone(r) && <button className="btn" onClick={() => start(r.t)}>Start</button>}</div>)
        : <p className="mut">Nothing scheduled today. Assign weekdays to a template, or plan a day in Calendar.</p>}
      {sc.reminder_note && <p className="note" style={{ marginTop: 10 }}>Gear: {sc.reminder_note}</p>}
    </section>
    <button className="btn pri wide big" onClick={() => start(next ? next.t : null)}>{next ? 'Start ' + next.label : rows.length ? 'Goals complete. Start another session' : 'Start empty session'}</button>
    <button className="btn wide" style={{ marginTop: 8 }} onClick={() => go('Calendar')}>Open calendar</button>
    {data.workouts[0] && <section className="card" style={{ marginTop: 16 }}><p className="mut">Last workout</p><b>{data.workouts[0].title || data.workouts[0].session_type}</b>
      <p className="mut mono">{data.workouts[0].workout_date} | {data.workouts[0].duration_seconds ? clock(data.workouts[0].duration_seconds) : '--'} | {Math.round(wVol(data.workouts[0]))} kg{data.workouts[0].medals?.length ? ` | ${data.workouts[0].medals.length} medals` : ''}</p></section>}
  </>)
}

function Templates({ data, start, onEdit, onNew, onDup, onDelete }) {
  const [dom, setDom] = useState('Gym'), [day, setDay] = useState('All'), [del, setDel] = useState(null)
  const list = data.templates.filter((t) => domOf(t) === dom && (day === 'All' || (t.days || []).includes(day)))
  const groups = day === 'All' ? [...DAYS.map((x, i) => [x, list.filter((t) => (t.days || []).includes(i))]), ['Any day', list.filter((t) => !(t.days || []).length)]] : [[DAYS[day], list]]
  const sum = (t) => dom === 'Gym' ? `${t.exercises.length} exercises` : dom === 'Conditioning' ? Object.keys(t.conditioning || {}).map((k) => COND[k]?.label).join(', ') || 'No disciplines'
    : [t.mobility && 'Mobility' + (t.mobility.duration_min ? ` ${t.mobility.duration_min} min` : ''), t.sauna && 'Sauna'].filter(Boolean).join(', ')
  return (<>
    <h1>Templates</h1>
    <Seg opts={DOMS} val={dom} on={setDom} />
    <div className="days">{['All', 0, 1, 2, 3, 4, 5, 6].map((d) => <button key={d} className={'chip' + (day === d ? ' on' : '')} onClick={() => setDay(d)}>{d === 'All' ? 'All' : DAYS[d].slice(0, 3)}</button>)}</div>
    <button className="btn pri wide" onClick={() => onNew(dom)}>New {dom.toLowerCase()} template</button>
    {!list.length && <p className="mut" style={{ marginTop: 14 }}>No {dom.toLowerCase()} templates{day === 'All' ? '' : ' for ' + DAYS[day]}.</p>}
    {groups.filter(([, l]) => l.length).map(([g, l]) => <div key={g}><h3 className="grp">{g}</h3>{l.map((t) => <section className="card" key={t.id}>
      <div className="row between"><h2>{t.name}</h2><span className="mut small">{t.session_type}</span></div><p className="mut">{sum(t)}</p>
      <div className="row gap"><button className="btn pri grow" onClick={() => start(t)}>Start</button><button className="btn" onClick={() => onEdit(t)}>Edit</button><button className="btn" onClick={() => onDup(t)}>Copy</button>
        <button className="btn" onClick={() => (del === t.id ? (onDelete(t.id), setDel(null)) : setDel(t.id))}>{del === t.id ? 'Confirm' : 'Delete'}</button></div></section>)}</div>)}
  </>)
}

const PAL = ['#38bdf8', '#818cf8', '#2dd4bf', '#a3e635', '#f472b6', '#fb923c', '#94a3b8', '#c084fc', '#67e8f9']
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
  const [sel, setSel] = useState(null), keys = Object.keys(GROUPS), groupOf = (m) => keys.find((g) => GROUPS[g].includes(m))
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
      <div style={{ height: 230 }}><ResponsiveContainer><LineChart data={rows}><CartesianGrid stroke="#1b2742" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={44} />
        <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid #2a3b5e', borderRadius: 8 }} />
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

function Profile({ data, name, onSave, say }) {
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
  </>)
}

export default function App() {
  const [tab, setTab] = useState('Today'), [data, setData] = useState(null), [status, setStatus] = useState(isCloud ? 'offline' : 'local')
  const [session, setSession] = useLocal('wos-session', null), [restLen, setRestLen] = useLocal('wos-rest', '90')
  const [goals, setGoals] = useLocal('wos-goals', { date: '', on: null, checked: [] }), [name, setName] = useLocal('wos-name', '')
  const [edit, setEdit] = useState(null), [toast, setToast] = useState(null), [busy, setBusy] = useState(false), [edName, setEdName] = useState(false)
  const timer = useTimer(), rest = useRest()
  useEffect(() => { load().then((r) => { setData({ templates: [], ...r.data }); setStatus(r.status) }) }, [])
  if (!data) return <div className="boot">Loading</div>

  const say = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast((t) => (t && t.msg === msg ? null : t)), kind === 'ok' ? 3500 : kind === 'medal' ? 5500 : 8000) }
  const commit = (next) => { setData(next); saveLocal(next) }
  const sync = (r, okMsg) => { if (isCloud) setStatus(r === true ? 'cloud' : 'offline'); r === true ? say(okMsg) : say('Saved on this device. Sync failed: ' + r, 'err') }
  const names = [...new Set([...data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)), ...data.templates.flatMap((t) => t.exercises.map((e) => e.name))])].filter(Boolean)
  const prev = (name) => { const k = key(name); if (!k) return null; const w = data.workouts.find((w) => (w.exercises || []).some((e) => key(e.name) === k)); return w ? { date: w.workout_date, sets: w.exercises.find((e) => key(e.name) === k).sets } : null }

  const start = (t) => {
    if (session) { say('Finish or discard the current session first.', 'err'); return setTab('Today') }
    const exercises = (t?.exercises || []).map((e) => { const pv = prev(e.name); return { ...e, id: uid(), tx: e.id, done: false, note: data.notes?.[key(e.name)] ?? e.note ?? '', sets: e.sets.map((s, i) => { const p = pv?.sets.filter((x) => !x.warm)[i]; return { ...blankSet(), ...s, ...(p ? { weight: p.weight ?? '', reps: p.reps ?? '', sec: p.sec ?? '', dist: p.dist ?? '' } : {}), done: false } }) } })
    setSession({ tid: t?.id || null, title: t?.name || 'Quick session', session_type: t?.session_type || 'Strength', exercises, conditioning: JSON.parse(JSON.stringify(t?.conditioning || {})),
      mobility: t?.mobility ? { ...t.mobility } : null, sauna: t?.sauna ? { ...t.sauna } : null, notes: '', resting_hr: '', rpe: '' })
    timer.reset(); timer.start(); setTab('Today')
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
      notes: s.notes, duration_seconds: secs ?? timer.elapsed, exercises, conditioning, mobility, sauna, pr_count: pc, medals, created_at: new Date().toISOString() }
    commit({ ...data, workouts: [w, ...data.workouts], prs, notes: nn }); setSession(null); timer.reset(); rest.stop()
    const r0 = await pushWorkout(w, changed), rn = nrows.length ? await pushNotes(nrows) : true, r = r0 === true ? rn : r0; setBusy(false)
    sync(r, `Workout saved${pc ? ` with ${pc} medal${pc > 1 ? 's' : ''}` : ''}.`); setTab('Calendar')
  }

  return (<div className="app">
    <style>{CSS}</style>
    {toast && <div className={'toast ' + toast.kind} role="status">{toast.kind === 'medal' && <MedalIcon />}<span>{toast.msg}</span></div>}
    <header className="hud"><button className="hello-b" onClick={() => setEdName(!edName)}><span className="hl">{greeting()}{name ? ', ' + name : ''}</span><span className="hd">{new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></button>
      <span className="hr"><span className={'badge ' + status}>{status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local'}</span>
        <button className={'pbtn' + (tab === 'Profile' ? ' on' : '')} aria-label="Profile and settings" onClick={() => setTab('Profile')}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg></button></span></header>
    {edName && <div className="namebar"><input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} /></div>}
    <main>
      {tab === 'Today' && (session
        ? <Session s={session} setS={setSession} timer={timer} rest={rest} restLen={restLen} setRestLen={setRestLen} prev={prev} prs={data.prs} data={data} names={names} onFinish={finish} busy={busy} onSaveSwap={saveSwap} onMedal={(m) => say(`${m.type} | ${m.name} | +${Math.round(m.delta * 10) / 10} ${m.u}`, 'medal')}
            onDiscard={() => { setSession(null); timer.reset(); rest.stop(); say('Session discarded.') }} />
        : <TodayHome data={data} status={status} go={setTab} start={start} goals={goals} setGoals={setGoals} name={name} setName={setName} />)}
      {tab === 'Templates' && (edit
        ? <><h1>{data.templates.some((t) => t.id === edit.id) ? 'Edit template' : 'New template'}</h1><TemplateEditor t={edit} setT={setEdit} names={names} /><div style={{ height: 84 }} />
          <div className="dock"><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn pri grow" onClick={() => saveTemplate(edit)}>Save template</button></div></>
        : <Templates data={data} start={start} onEdit={(t) => setEdit(JSON.parse(JSON.stringify(t)))} onNew={(d) => setEdit(mkT(d))} onDup={dupTemplate} onDelete={delTemplate} />)}
      {tab === 'Calendar' && <Calendar data={data} setData={setData} say={say} />}
      {tab === 'Stats' && <Stats data={data} />}
      {tab === 'Profile' && <Profile key={status} data={data} name={name} onSave={saveProfile} say={say} />}
    </main>
    <nav>{['Today', 'Templates', 'Calendar', 'Stats'].map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}><Icon name={t} />{t}</button>)}</nav>
  </div>)
}

const CSS = `
:root{--bg:#070b12;--s1:#0c1320;--s2:#13203a;--ln:#24507a;--tx:#e6f1ff;--mut:#8aa3bf;--ac:#8da4b8}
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
:root{--bg:#0a0f1a;--s1:#0f1729;--s2:#1b2742;--ln:#2a3b5e;--mut:#8b9bb4;--tx:#e8eef8}
body{font-family:Inter,-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',sans-serif;font-size:15.5px;font-variant-numeric:normal;background:var(--bg)}
input,.num,.mono,.delta,.chk,.box,.clock,.sclock,.ring b,.tele b,.stat b,.kpi,.big-n,.vbtn,.pr-row{font-variant-numeric:tabular-nums}
.card::before,.card::after{display:none}
.card{background:var(--s1);border:1px solid rgba(148,163,184,.14);border-radius:14px;padding:18px;margin-bottom:16px}.card.accent{border-color:rgba(56,189,248,.35)}
nav button,.f span,h3.grp{text-transform:none;letter-spacing:0}h1,h2{letter-spacing:-.01em}
.hl{font-size:17px;font-weight:600;letter-spacing:0}.hd{font-size:12px;letter-spacing:0;color:var(--mut)}.badge{letter-spacing:0;font-size:12px}
header.hud,nav,.dock{background:rgba(10,15,26,.95);border-color:rgba(148,163,184,.12)}.sbar{background:var(--bg);top:calc(env(safe-area-inset-top) + 60px)}
.tele div{border-color:rgba(148,163,184,.16)}.tele span{letter-spacing:0;font-size:10px}
.hr{display:flex;align-items:center;gap:8px}.pbtn{width:40px;height:40px;border-radius:50%;border:1px solid rgba(148,163,184,.2);background:transparent;color:var(--mut);display:grid;place-items:center;padding:0}.pbtn.on{color:var(--ac);border-color:var(--ac)}
.dn{color:#94a3b8}.kpi{display:block;font-size:22px;font-weight:600;margin:2px 0}.goalrow,.hist,.swap{border-color:rgba(148,163,184,.14)}
header.hud{position:sticky;top:env(safe-area-inset-top);z-index:15;background:rgba(7,11,18,.96);padding:10px 0;border-bottom:1px solid rgba(56,189,248,.22);margin-bottom:12px;min-height:52px}
.hello-b{background:transparent;border:0;color:var(--tx);font:inherit;text-align:left;padding:0;display:flex;flex-direction:column;gap:2px;min-height:36px}
.hl,.hd,.badge{font-variant-numeric:tabular-nums;letter-spacing:.12em}.hl{font-size:14px}.hd{font-size:11px;color:var(--mut)}.badge{font-size:11px}.namebar{margin-bottom:12px}
body{font-variant-numeric:tabular-nums}
.card{border-color:rgba(56,189,248,.22);background:linear-gradient(180deg,#0c1320,#0a101b);border-radius:10px;position:relative}
.card::before,.card::after{content:'';position:absolute;width:9px;height:9px;pointer-events:none}
.card::before{top:-1px;left:-1px;border-top:2px solid #38bdf8;border-left:2px solid #38bdf8;border-top-left-radius:10px}
.card::after{bottom:-1px;right:-1px;border-bottom:2px solid #38bdf8;border-right:2px solid #38bdf8;border-bottom-right-radius:10px}
nav{border-top-color:rgba(56,189,248,.22)}nav button,.f span,h3.grp{letter-spacing:.06em;text-transform:uppercase}
.sclock,.ring b,.clock,.stat b,.tele b,.mono{font-variant-numeric:tabular-nums}
.sbar{top:calc(env(safe-area-inset-top) + 52px);flex-wrap:wrap;padding-bottom:6px}
.tele{flex-basis:100%;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.tele div{border:1px solid rgba(56,189,248,.22);border-radius:8px;padding:6px 4px;text-align:center}
.tele b{display:block;font-size:17px;color:#e6f1ff}.tele span{font-size:9px;letter-spacing:.1em;color:var(--mut)}.tele .gold{border-color:#fbbf24}.tele .gold b{color:#fbbf24}
.srow{grid-template-columns:52px 1fr 1fr}.sblock{margin-top:8px}.sact{display:flex;gap:6px;margin-top:4px}
.tg{flex:1;min-height:36px;border-radius:8px;border:1px solid rgba(56,189,248,.22);background:transparent;color:var(--mut);font:inherit;font-size:12px}.tg.on{color:#fbbf24;border-color:#fbbf24}.tg:disabled{opacity:.3}
.vbtn{width:56px;height:56px;border-radius:12px;border:1.5px solid var(--ln);background:transparent;color:var(--mut);font:600 20px Inter,-apple-system,sans-serif;flex:none;margin-left:10px}.vbtn.on{background:rgba(56,189,248,.2);border-color:#38bdf8;color:#e6f1ff}.card.fin{opacity:.85}
input.cnote{margin:8px 0;font-size:14px;min-height:40px}.wrap{flex-wrap:wrap}.hist,.swap{margin-top:10px;padding-top:10px;border-top:1px solid rgba(56,189,248,.22)}
.mrow{display:grid;grid-template-columns:84px 1fr;gap:4px 10px;align-items:center;margin:8px 0}.mrow>span:last-child{grid-column:1/3;font-size:12px;color:var(--mut)}.bar{height:8px;background:#13203a;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:#38bdf8}
.amber{color:#fbbf24}.big-n{font:600 32px Inter,-apple-system,sans-serif;color:#fbbf24}.pill.amber{border-color:#fbbf24;color:#fbbf24}em.pr{color:#fbbf24}
.toast{display:flex;align-items:center;gap:10px}.toast.medal{border-color:#fbbf24;color:#fde68a;background:#1a1405}
.goalrow{display:flex;align-items:center;gap:8px;border-top:1px solid rgba(56,189,248,.22)}.goalrow .goal{border-top:0;flex:1}.goalrow .btn{min-height:40px;padding:0 14px}
:root{--ac:#38bdf8}
.btn.pri{background:#0369a1;border-color:#38bdf8;color:#fff}.btn.pri:disabled{background:#0c4a6e}
.chip.on,.chk.on{background:#0369a1;border-color:#38bdf8;color:#fff}
.seg button.on{background:rgba(56,189,248,.3);color:#fff;box-shadow:inset 0 0 0 1px #38bdf8}
.cell.sel{border-color:#38bdf8;background:rgba(56,189,248,.28)}.card.accent{border-color:#0c4a6e}.badge.cloud{color:#38bdf8;border-color:#38bdf8}
input:focus,select:focus,textarea:focus{border-color:#38bdf8}
.ring{position:relative;width:84px;height:84px}.ring svg{position:absolute;inset:0}.ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}.ring b{font-size:16px;font-weight:600}.ring span{font-size:10px;color:var(--mut)}
.hello{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}.hi{font-size:17px;font-weight:600;color:var(--tx);padding:0;min-height:32px}
h1.date{font-size:32px;line-height:1.1;margin:10px 0 16px}
.goal{display:flex;align-items:center;gap:12px;width:100%;min-height:50px;background:transparent;border:0;border-top:1px solid var(--s2);color:var(--tx);font:inherit;text-align:left;padding:0}
.box{width:26px;height:26px;border-radius:8px;border:1.5px solid var(--ln);display:grid;place-items:center;font-size:15px;color:#fff;flex:none}.box.on{background:#0369a1;border-color:#38bdf8}
.btn.big{min-height:56px;font-size:16px}.days{display:flex;gap:6px;overflow-x:auto;margin-bottom:14px}.days .chip{flex:none;padding:0 14px}
h3.grp{font-size:13px;font-weight:600;color:var(--mut);margin:18px 0 8px}
.pill{display:inline-block;font-size:11px;font-style:normal;padding:1px 8px;border-radius:99px;border:1px solid #38bdf8;color:#38bdf8}
.stat{padding:12px}.stat b{display:block;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.stat span{font-size:11px;color:var(--mut)}
`
