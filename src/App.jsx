import { useEffect, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { isCloud, load, saveLocal, pushWorkout, pushSchedule, pushTemplate, deleteTemplate } from './supabaseClient'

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
const setTxt = (e, s) => e.mode === 'timed' ? `${n(s.sec)}s${n(s.weight) ? ' +' + s.weight : ''}` : e.mode === 'distance' ? `${n(s.dist)}m${n(s.sec) ? ' in ' + s.sec + 's' : ''}` : `${e.mode === 'bodyweight' ? 'BW+' : ''}${n(s.weight)} x ${n(s.reps)}`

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
const AC = '#60a5fa', DIM = '#71717a'
const AX = { stroke: '#71717a', fontSize: 11, tickLine: false, axisLine: false }
const MODES = ['weight', 'bodyweight', 'timed', 'distance']
const pad = (v) => String(v).padStart(2, '0')
const fk = (e) => ({ a: e.mode === 'distance' ? 'dist' : 'weight', b: e.mode === 'timed' || e.mode === 'distance' ? 'sec' : 'reps' })
const fl = (e) => ({ a: e.mode === 'weight' ? 'kg' : e.mode === 'distance' ? 'm' : '+ kg', b: fk(e).b })
const wVol = (w) => (w.exercises || []).reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.volume || 0), 0), 0)
const blankSet = () => ({ weight: '', reps: '', sec: '', dist: '', drop: false, dropNote: '', done: false })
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

function Session({ s, setS, timer, rest, restLen, setRestLen, prev, prs, names, onFinish, onDiscard, busy }) {
  const [sure, setSure] = useState(false), [nm, setNm] = useState('')
  const upd = (id, fn) => setS({ ...s, exercises: s.exercises.map((e) => (e.id === id ? fn(e) : e)) })
  const row = (e, i, p) => upd(e.id, (x) => ({ ...x, sets: x.sets.map((r, j) => (j === i ? { ...r, ...p } : r)) }))
  const add = (e, drop) => upd(e.id, (x) => { const l = x.sets[x.sets.length - 1] || {}; return { ...x, sets: [...x.sets, { ...blankSet(), weight: l.weight ?? '', reps: l.reps ?? '', sec: l.sec ?? '', dist: l.dist ?? '', drop }] } })
  const doneN = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  return (<>
    <datalist id="names">{names.map((x) => <option key={x} value={x} />)}</datalist>
    <div className="sbar">
      <div><Ring value={rest.left > 0 ? rest.left : timer.elapsed % 60} max={rest.left > 0 ? n(restLen) : 60} label={clock(timer.elapsed)} sub={rest.left > 0 ? 'rest ' + rest.left + 's' : 'elapsed'} /><button className="ghostbtn" onClick={timer.running ? timer.pause : timer.start}>{timer.running ? 'Pause' : 'Resume'}</button></div>
      <div className="rest">{rest.left > 0
        ? <><b>Rest {clock(rest.left)}</b><button className="ghostbtn" onClick={() => rest.add(15)}>+15s</button><button className="ghostbtn" onClick={rest.stop}>Skip</button></>
        : <button className="ghostbtn" onClick={() => rest.start(n(restLen))}>Start rest</button>}</div>
    </div>
    <h1>{s.title}</h1>
    <p className="mut small">Rest length (seconds)</p>
    <Seg opts={['60', '90', '120', '180']} val={restLen} on={setRestLen} />
    {s.exercises.map((e) => { const k = fk(e), l = fl(e), pv = prev(e.name), prior = prs[key(e.name)]; return (
      <section key={e.id} className={'card' + (e.superset ? ' ss' : '')}>
        <div className="row between"><div><h2 style={{ margin: 0 }}>{e.name || 'Unnamed exercise'}</h2><span className="mut small">{e.muscle}{e.superset ? ' | Superset ' + e.superset : ''}</span></div>
          <button className="x" aria-label="Remove" onClick={() => setS({ ...s, exercises: s.exercises.filter((x) => x.id !== e.id) })}>&times;</button></div>
        <Seg opts={MODES} val={e.mode} on={(mode) => upd(e.id, (x) => ({ ...x, mode }))} />
        {pv && <p className="prev">Last ({pv.date}): {pv.sets.map((x) => setTxt(e, x)).join(' / ')}</p>}
        {e.sets.map((r, i) => { const src = i > 0 ? e.sets[i - 1] : pv?.sets[0]; const v = setVol(e, r, 0); return (<div key={i}>
          <div className="srow">
            <button className={'chk' + (r.done ? ' on' : '')} aria-label="Complete set" onClick={() => { row(e, i, { done: !r.done }); if (!r.done) rest.start(n(restLen)) }}>{r.done ? '\u2713' : r.drop ? 'D' : i + 1}</button>
            <input inputMode="decimal" placeholder={l.a} value={r[k.a] ?? ''} onChange={(x) => row(e, i, { [k.a]: x.target.value })} />
            <input inputMode="numeric" placeholder={l.b} value={r[k.b] ?? ''} onChange={(x) => row(e, i, { [k.b]: x.target.value })} />
            <button className="same" disabled={!src} onClick={() => row(e, i, { weight: src.weight ?? '', reps: src.reps ?? '', sec: src.sec ?? '', dist: src.dist ?? '' })}>Same</button>
          </div>
          {r.done && e.mode !== 'distance' && prior && e.mode !== 'bodyweight' && v > prior.best_set_volume && <p className="prline">New best set</p>}
        </div>) })}
        <div className="row gap"><button className="ghostbtn" onClick={() => add(e, false)}>Add set</button><button className="ghostbtn" onClick={() => add(e, true)}>Add drop set</button></div>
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
      <button className="btn pri grow" disabled={busy} onClick={onFinish}>{busy ? 'Saving' : 'Finish & Save Workout'}</button></div>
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
    const sum = (list) => list.forEach((e) => e.sets.forEach((s) => { v += s.volume || 0; pr = pr || !!s.is_pr }))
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
    const e = w.exercises.find((x) => key(x.name) === key(cur)), vols = e.sets.map((s) => s.volume || 0), bi = vols.indexOf(Math.max(...vols))
    return { d: w.workout_date, e, best: vols[bi], bs: e.sets[bi], pr: e.sets.some((s) => s.is_pr) }
  })
  const pr = data.prs[key(cur)]
  const since = new Date(Date.now() - 30 * 864e5).toLocaleDateString('en-CA'), rw = data.workouts.filter((w) => w.workout_date >= since)
  return (<>
    <h1>Stats</h1>
    <p className="mut small">Last 30 days</p>
    <div className="grid3">
      <section className="card stat"><span>Gym volume</span><b>{Math.round(rw.reduce((a, w) => a + wVol(w), 0) / 1000 * 10) / 10}t</b><span>kg x reps</span></section>
      <section className="card stat"><span>Conditioning</span><b>{Math.round(rw.reduce((a, w) => a + condMin(w), 0))} min</b><span>{Math.round(rw.reduce((a, w) => a + n(w.conditioning?.swim?.distance_m) / 1000 + n(w.conditioning?.run?.distance_km), 0) * 10) / 10} km swim + run</span></section>
      <section className="card stat"><span>Mobility, recovery</span><b>{Math.round(rw.reduce((a, w) => a + n(w.mobility?.duration_min) + n(w.sauna?.duration_min), 0))} min</b><span>mobility + sauna</span></section>
    </div>
    <Seg opts={['Volume', 'Exercise log']} val={sub} on={setSub} />
    {sub === 'Volume' ? <section className="card">
      <Seg opts={['Session', 'Week', 'Month']} val={per} on={setPer} />
      <select value={f} onChange={(e) => setF(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <p className="mut">{unitLabel(f)}</p>
      {pts.length ? <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={pts}><CartesianGrid stroke="#27272a" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={44} />
        <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }} />
        <Line type="monotone" dataKey="v" stroke={AC} strokeWidth={2} dot={({ cx, cy, payload, index }) => <circle key={index} cx={cx} cy={cy} r={payload.pr ? 6 : 3} fill={payload.pr ? AC : '#09090b'} stroke={AC} strokeWidth={2} />} /></LineChart></ResponsiveContainer></div>
        : <p className="mut">Nothing logged for this filter yet.</p>}
      <p className="mut small">Large filled points mark sessions with a personal record.</p>
      {pts.length > 1 && <p className="mut small">Latest vs previous: {Math.round(pts[pts.length - 1].v - pts[pts.length - 2].v)}</p>}
    </section> : names.length ? <>
      <select value={cur} onChange={(e) => setEx(e.target.value)}>{names.map((x) => <option key={x}>{x}</option>)}</select>
      {pr && <section className="card"><p className="mut">Personal record</p><h2>{pr.best_weight_kg} kg x {pr.best_reps}</h2><p className="mut">Set volume {pr.best_set_volume} on {pr.achieved_at}</p></section>}
      {sess.map((x, i) => { const dl = sess[i + 1] ? x.best - sess[i + 1].best : null; return (
        <section className="card" key={i}><div className="row between"><b>{x.d}</b>
          <span className={'delta' + (dl > 0 ? ' up' : ' mut')}>{dl === null ? 'First session' : (dl > 0 ? '+' : '') + Math.round(dl) + ' vs previous'}</span>{x.pr && <em className="pill">PR {x.d}</em>}</div>
          <p className="line">{x.e.sets.map((s) => setTxt(x.e, s)).join(', ')}</p><p className="mut small">Best set {x.bs ? setTxt(x.e, x.bs) : '--'} (volume {Math.round(x.best)})</p></section>) })}
    </> : <p className="mut">Finish a workout to build your exercise log.</p>}
    {sub === 'Volume' && <PRList prs={data.prs} />}
  </>)
}

const DOMS = ['Gym', 'Mobility', 'Conditioning']
function Ring({ value, max, label, sub }) {
  const r = 34, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, value / max))
  return <div className="ring"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r={r} fill="none" stroke="#27272a" strokeWidth="5" />
    <circle cx="42" cy="42" r={r} fill="none" stroke="#60a5fa" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform="rotate(-90 42 42)" /></svg>
    <div><b>{label}</b><span>{sub}</span></div></div>
}
const PRList = ({ prs }) => {
  const l = Object.values(prs).sort((a, b) => b.achieved_at.localeCompare(a.achieved_at)).slice(0, 6)
  return l.length ? <><h2 style={{ marginTop: 18 }}>Personal records</h2>{l.map((p) => <div key={p.exercise_name} className="row between pr-row"><span>{p.exercise_name}</span>
    <span className="mut">{p.best_weight_kg} x {p.best_reps}<em className="pill" style={{ marginLeft: 8 }}>{p.achieved_at}</em></span></div>)}</> : null
}

function TodayHome({ data, status, go, start, goals, setGoals, name, setName }) {
  const d = new Date(), dow = d.getDay(), sc = data.schedule[dow], hr = d.getHours()
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'
  const defaults = { Strength: ['Strength'], Conditioning: ['Conditioning'], Recovery: ['Mobility', 'Sauna'], Mixed: ['Strength', 'Conditioning'] }[sc.session_type] || []
  const g = goals.date === today() ? goals : { date: today(), on: null, checked: [] }, on = g.on || defaults
  const tw = data.workouts.filter((w) => w.workout_date === today())
  const auto = { Strength: tw.some((w) => (w.exercises || []).length), Conditioning: tw.some((w) => Object.keys(w.conditioning || {}).length), Mobility: tw.some((w) => w.mobility), Sauna: tw.some((w) => w.sauna) }
  const isDone = (k) => auto[k] || g.checked.includes(k)
  const [editing, setEditing] = useState(false), [edName, setEdName] = useState(false)
  const week = data.workouts.filter((w) => w.workout_date >= weekStart(today())).length
  const planned = data.templates.find((t) => (t.days || []).includes(dow))
  const toggleOn = (k) => setGoals({ ...g, on: on.includes(k) ? on.filter((x) => x !== k) : [...on, k] })
  const toggleDone = (k) => setGoals({ ...g, on, checked: g.checked.includes(k) ? g.checked.filter((x) => x !== k) : [...g.checked, k] })
  return (<>
    <div className="hello"><button className="ghostbtn hi" onClick={() => setEdName(!edName)}>{greet}{name ? ', ' + name : ''}</button>
      <span className="mut small">{week} sessions this week | {status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local only'}</span></div>
    {edName && <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />}
    <h1 className="date">{d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
    <section className="card accent">
      <div className="row between"><h2>Today's goals</h2><button className="ghostbtn" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></div>
      <p className="mut small">Plan: {sc.title || sc.session_type || 'none set'}</p>
      {editing ? <div className="chips">{['Strength', 'Conditioning', 'Mobility', 'Sauna'].map((k) => <button key={k} className={'chip' + (on.includes(k) ? ' on' : '')} onClick={() => toggleOn(k)}>{k}</button>)}</div>
        : on.length ? on.map((k) => <button key={k} className="goal" onClick={() => toggleDone(k)}><span className={'box' + (isDone(k) ? ' on' : '')}>{isDone(k) ? '\u2713' : ''}</span>{k}</button>)
        : <p className="mut">No goals yet. Tap Edit to choose today's targets.</p>}
      {sc.reminder_note && <p className="note" style={{ marginTop: 10 }}>Gear: {sc.reminder_note}</p>}
    </section>
    <button className="btn pri wide big" onClick={() => start(planned || null)}>{planned ? 'Start ' + planned.name : 'Start empty session'}</button>
    <button className="btn wide" style={{ marginTop: 8 }} onClick={() => go('Calendar')}>Open calendar</button>
    {data.workouts[0] && <section className="card" style={{ marginTop: 16 }}><p className="mut">Last workout</p><b>{data.workouts[0].title || data.workouts[0].session_type}</b>
      <p className="mut">{data.workouts[0].workout_date} | {data.workouts[0].duration_seconds ? clock(data.workouts[0].duration_seconds) : '--'} | Volume {Math.round(wVol(data.workouts[0]))} kg</p></section>}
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

export default function App() {
  const [tab, setTab] = useState('Today'), [data, setData] = useState(null), [status, setStatus] = useState(isCloud ? 'offline' : 'local')
  const [session, setSession] = useLocal('wos-session', null), [restLen, setRestLen] = useLocal('wos-rest', '90')
  const [goals, setGoals] = useLocal('wos-goals', { date: '', on: null, checked: [] }), [name, setName] = useLocal('wos-name', '')
  const [edit, setEdit] = useState(null), [toast, setToast] = useState(null), [busy, setBusy] = useState(false)
  const timer = useTimer(), rest = useRest()
  useEffect(() => { load().then((r) => { setData({ templates: [], ...r.data }); setStatus(r.status) }) }, [])
  if (!data) return <div className="boot">Loading</div>

  const say = (msg, kind = 'ok') => { setToast({ msg, kind }); setTimeout(() => setToast((t) => (t && t.msg === msg ? null : t)), kind === 'ok' ? 3500 : 8000) }
  const commit = (next) => { setData(next); saveLocal(next) }
  const sync = (r, okMsg) => { if (isCloud) setStatus(r === true ? 'cloud' : 'offline'); r === true ? say(okMsg) : say('Saved on this device. Sync failed: ' + r, 'err') }
  const names = [...new Set([...data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)), ...data.templates.flatMap((t) => t.exercises.map((e) => e.name))])].filter(Boolean)
  const prev = (name) => { const k = key(name); if (!k) return null; const w = data.workouts.find((w) => (w.exercises || []).some((e) => key(e.name) === k)); return w ? { date: w.workout_date, sets: w.exercises.find((e) => key(e.name) === k).sets } : null }

  const start = (t) => {
    if (session) { say('Finish or discard the current session first.', 'err'); return setTab('Today') }
    const exercises = (t?.exercises || []).map((e) => { const pv = prev(e.name); return { ...e, id: uid(), sets: e.sets.map((s, i) => { const p = pv?.sets[i]; return { ...blankSet(), ...s, ...(p ? { weight: p.weight ?? '', reps: p.reps ?? '', sec: p.sec ?? '', dist: p.dist ?? '' } : {}), done: false } }) } })
    setSession({ title: t?.name || 'Quick session', session_type: t?.session_type || 'Strength', exercises, conditioning: JSON.parse(JSON.stringify(t?.conditioning || {})),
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

  const finish = async () => {
    const s = session, date = today(), prs = { ...data.prs }, changed = {}
    let pc = 0
    const exercises = s.exercises.map((e) => ({ ...e, name: e.name.trim(), sets: e.sets.filter((x) => x.done) })).filter((e) => e.name && e.sets.length).map((e) => ({ ...e, sets: e.sets.map((x) => {
      const v = setVol(e, x, data.bodyweight), k = key(e.name), p0 = prs[k], is_pr = !!(p0 && v > p0.best_set_volume)
      if (v > 0 && (!p0 || v > p0.best_set_volume)) { prs[k] = { exercise_name: e.name, best_set_volume: v, best_weight_kg: n(x.weight), best_reps: n(x.reps), achieved_at: date }; changed[k] = prs[k] }
      if (is_pr) pc++
      return { ...x, volume: v, is_pr } }) }))
    const conditioning = Object.fromEntries(Object.entries(s.conditioning).filter(([, v]) => filled(v)))
    const mobility = filled(s.mobility) ? s.mobility : null, sauna = filled(s.sauna) ? s.sauna : null
    if (!exercises.length && !Object.keys(conditioning).length && !mobility && !sauna) return say('Check off at least one set or fill in a block before finishing.', 'err')
    setBusy(true)
    const w = { id: uid(), workout_date: date, title: s.title, session_type: s.session_type, resting_hr: s.resting_hr ? n(s.resting_hr) : null, rpe: s.rpe ? n(s.rpe) : null,
      notes: s.notes, duration_seconds: timer.elapsed, exercises, conditioning, mobility, sauna, pr_count: pc, created_at: new Date().toISOString() }
    commit({ ...data, workouts: [w, ...data.workouts], prs }); setSession(null); timer.reset(); rest.stop()
    const r = await pushWorkout(w, changed); setBusy(false)
    sync(r, `Workout saved${pc ? ` with ${pc} PR${pc > 1 ? 's' : ''}` : ''}.`); setTab('Calendar')
  }

  return (<div className="app">
    <style>{CSS}</style>
    {toast && <div className={'toast ' + toast.kind} role="status">{toast.msg}</div>}
    <header><span>Workout OS</span><span className={'badge ' + status}>{status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local'}</span></header>
    <main>
      {tab === 'Today' && (session
        ? <Session s={session} setS={setSession} timer={timer} rest={rest} restLen={restLen} setRestLen={setRestLen} prev={prev} prs={data.prs} names={names} onFinish={finish} busy={busy}
            onDiscard={() => { setSession(null); timer.reset(); rest.stop(); say('Session discarded.') }} />
        : <TodayHome data={data} status={status} go={setTab} start={start} goals={goals} setGoals={setGoals} name={name} setName={setName} />)}
      {tab === 'Templates' && (edit
        ? <><h1>{data.templates.some((t) => t.id === edit.id) ? 'Edit template' : 'New template'}</h1><TemplateEditor t={edit} setT={setEdit} names={names} /><div style={{ height: 84 }} />
          <div className="dock"><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn pri grow" onClick={() => saveTemplate(edit)}>Save template</button></div></>
        : <Templates data={data} start={start} onEdit={(t) => setEdit(JSON.parse(JSON.stringify(t)))} onNew={(d) => setEdit(mkT(d))} onDup={dupTemplate} onDelete={delTemplate} />)}
      {tab === 'Calendar' && <Calendar data={data} setData={setData} say={say} />}
      {tab === 'Stats' && <Stats data={data} />}
    </main>
    <nav>{['Today', 'Templates', 'Calendar', 'Stats'].map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}><Icon name={t} />{t}</button>)}</nav>
  </div>)
}

const CSS = `
:root{--bg:#09090b;--s1:#18181b;--s2:#27272a;--ln:#3f3f46;--tx:#fafafa;--mut:#a1a1aa;--ac:#8da4b8}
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
.btn{min-height:48px;border-radius:12px;border:1px solid var(--ln);background:var(--s1);color:var(--tx);font:inherit;font-weight:500;padding:0 18px}.btn.pri{background:var(--ac);border-color:var(--ac);color:#09090b}.btn:disabled{opacity:.4}.wide{width:100%;margin-top:6px}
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
nav{position:fixed;left:0;right:0;bottom:0;display:flex;background:rgba(9,9,11,.92);backdrop-filter:blur(14px);border-top:1px solid var(--s2);padding:6px 8px calc(env(safe-area-inset-bottom) + 6px)}
nav button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;background:transparent;border:0;color:var(--mut);font:inherit;font-size:11px;min-height:48px}nav button.on{color:var(--ac)}
.boot{display:grid;place-items:center;height:100vh;color:var(--mut)}
.chip.on{background:var(--ac);color:#09090b;border-color:var(--ac)}
.srow{display:grid;grid-template-columns:48px 1fr 1fr 64px;gap:8px;align-items:center;margin-top:8px}
.chk{height:48px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--mut);font:inherit;font-weight:600}.chk.on{background:var(--ac);border-color:var(--ac);color:#09090b}
.same{min-height:48px;border-radius:10px;border:1px solid var(--ln);background:transparent;color:var(--tx);font:inherit;font-size:13px}.same:disabled{opacity:.3}
.prline{margin:2px 0 0 56px;font-size:12px;color:var(--ac)}
.sbar{position:sticky;top:env(safe-area-inset-top);z-index:5;display:flex;justify-content:space-between;align-items:center;background:var(--bg);padding:8px 0;border-bottom:1px solid var(--s2);margin-bottom:12px}
.sclock{font-size:30px;font-weight:300;font-variant-numeric:tabular-nums;line-height:1.1}.rest{display:flex;align-items:center;gap:6px}
.dock{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 64px);display:flex;gap:10px;padding:10px 16px;background:rgba(9,9,11,.96);border-top:1px solid var(--s2);z-index:6;max-width:560px;margin:0 auto}
.toast{position:fixed;left:16px;right:16px;top:calc(env(safe-area-inset-top) + 10px);z-index:20;padding:14px 16px;border-radius:12px;background:var(--s2);border:1px solid var(--ln);max-width:528px;margin:0 auto;font-weight:500}.toast.err{border-color:#b45454;color:#f2b8b8}.toast.ok{border-color:var(--ac)}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:10px 0}.cal .h{text-align:center;color:var(--mut);font-size:12px;padding:4px 0}
.cell{aspect-ratio:1;border-radius:10px;border:1px solid var(--s2);background:var(--s1);color:var(--tx);font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0}.cell.sel{border-color:var(--ac)}.cell.today{font-weight:700}
.dots{display:flex;gap:3px;height:6px}.dot{width:6px;height:6px;border-radius:50%}.dot.on{background:var(--ac)}.dot.ring{border:1px solid var(--mut)}
.delta{font-size:12px}.up{color:var(--ac)}.card .btn.wide{margin-top:10px}
:root{--ac:#60a5fa}
.btn.pri{background:#2563eb;border-color:#3b82f6;color:#fff}.btn.pri:disabled{background:#1e3a8a}
.chip.on,.chk.on{background:#2563eb;border-color:#3b82f6;color:#fff}
.seg button.on{background:rgba(37,99,235,.3);color:#fff;box-shadow:inset 0 0 0 1px #3b82f6}
.cell.sel{border-color:#3b82f6;background:rgba(37,99,235,.28)}.card.accent{border-color:#1d4ed8}.badge.cloud{color:#60a5fa;border-color:#3b82f6}
input:focus,select:focus,textarea:focus{border-color:#3b82f6}
.ring{position:relative;width:84px;height:84px}.ring svg{position:absolute;inset:0}.ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}.ring b{font-size:16px;font-weight:600}.ring span{font-size:10px;color:var(--mut)}
.hello{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}.hi{font-size:17px;font-weight:600;color:var(--tx);padding:0;min-height:32px}
h1.date{font-size:32px;line-height:1.1;margin:10px 0 16px}
.goal{display:flex;align-items:center;gap:12px;width:100%;min-height:50px;background:transparent;border:0;border-top:1px solid var(--s2);color:var(--tx);font:inherit;text-align:left;padding:0}
.box{width:26px;height:26px;border-radius:8px;border:1.5px solid var(--ln);display:grid;place-items:center;font-size:15px;color:#fff;flex:none}.box.on{background:#2563eb;border-color:#3b82f6}
.btn.big{min-height:56px;font-size:16px}.days{display:flex;gap:6px;overflow-x:auto;margin-bottom:14px}.days .chip{flex:none;padding:0 14px}
h3.grp{font-size:13px;font-weight:600;color:var(--mut);margin:18px 0 8px}
.pill{display:inline-block;font-size:11px;font-style:normal;padding:1px 8px;border-radius:99px;border:1px solid #3b82f6;color:#60a5fa}
.stat{padding:12px}.stat b{display:block;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.stat span{font-size:11px;color:var(--mut)}
`
