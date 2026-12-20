import { useEffect, useState } from 'react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { isCloud, load, saveLocal, pushWorkout, pushSchedule } from './supabaseClient'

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
const setTxt = (e, s) => e.mode === 'timed' ? `${n(s.sec)}s${n(s.weight) ? ' +' + s.weight : ''}` : `${e.mode === 'bodyweight' ? 'BW+' : ''}${n(s.weight)} x ${n(s.reps)}`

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

/* ---------- Strength ---------- */
function Exercise({ ex, upd, del, names, prev, prs, bw }) {
  const setRow = (i, p) => upd({ ...ex, sets: ex.sets.map((s, j) => j === i ? { ...s, ...p } : s) })
  const pv = prev(ex.name), prior = prs[key(ex.name)]
  const wl = ex.mode === 'weight' ? 'kg' : '+ kg'
  return (
    <section className={'card' + (ex.superset ? ' ss' : '')}>
      <div className="row">
        <label className="thumb">{ex.image ? <img src={ex.image} alt="" /> : <span>Photo</span>}
          <input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && thumb(e.target.files[0]).then((image) => upd({ ...ex, image }))} /></label>
        <div className="grow">
          <input className="title" list="names" placeholder="Exercise name" value={ex.name} onChange={(e) => upd({ ...ex, name: e.target.value })} />
          <div className="row gap">
            <select value={ex.muscle} onChange={(e) => upd({ ...ex, muscle: e.target.value })}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
            <input className="ssin" placeholder="Superset label" value={ex.superset} onChange={(e) => upd({ ...ex, superset: e.target.value })} />
          </div>
        </div>
        <button className="x" onClick={del} aria-label="Remove exercise">&times;</button>
      </div>
      <datalist id="names">{names.map((x) => <option key={x} value={x} />)}</datalist>
      <Seg opts={['weight', 'bodyweight', 'timed']} val={ex.mode} on={(mode) => upd({ ...ex, mode })} />
      {pv && <p className="prev">Previous ({pv.date}): {pv.sets.map((s) => setTxt(ex, s)).join(' / ')}</p>}
      {ex.sets.map((s, i) => {
        const v = setVol(ex, s, bw), isPr = prior && v > prior.best_set_volume, p = pv && pv.sets[i]
        return (
          <div key={i}>
            <div className="set">
              <b>{i + 1}</b>
              <input inputMode="decimal" placeholder={wl} value={s.weight} onChange={(e) => setRow(i, { weight: e.target.value })} />
              {ex.mode === 'timed'
                ? <input inputMode="numeric" placeholder="sec" value={s.sec} onChange={(e) => setRow(i, { sec: e.target.value })} />
                : <input inputMode="numeric" placeholder="reps" value={s.reps} onChange={(e) => setRow(i, { reps: e.target.value })} />}
              <span className="ghost">{p ? setTxt(ex, p) : ''}{isPr && <em className="pr"> PR</em>}</span>
              <button className={'drop' + (s.drop ? ' on' : '')} onClick={() => setRow(i, { drop: !s.drop })}>Drop</button>
            </div>
            {s.drop && <input className="dropnote" placeholder="Target reduction, e.g. -20%" value={s.dropNote} onChange={(e) => setRow(i, { dropNote: e.target.value })} />}
          </div>)
      })}
      <div className="row gap">
        <button className="ghostbtn" onClick={() => upd({ ...ex, sets: [...ex.sets, { ...ex.sets[ex.sets.length - 1], drop: false, dropNote: '' }] })}>Add set</button>
        {ex.sets.length > 1 && <button className="ghostbtn" onClick={() => upd({ ...ex, sets: ex.sets.slice(0, -1) })}>Remove set</button>}
      </div>
    </section>)
}

/* ---------- Tabs ---------- */
function Today({ data, status, timer, go }) {
  const sch = data.schedule[new Date().getDay()]
  const quick = [['Strength', 'Strength'], ['swim', 'Swimming'], ['run', 'Running'], ['sprints', 'Sprints'], ['boxing', 'Boxing'], ['Recovery', 'Mobility'], ['Recovery', 'Sauna']]
  return (<>
    <h1>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
    <section className="card">
      <p className="mut">Planned today</p>
      {sch.title || sch.session_type ? <><h2>{sch.title || sch.session_type}</h2>{sch.session_type && <p className="mut">{sch.session_type}</p>}{sch.reminder_note && <p className="note">Gear: {sch.reminder_note}</p>}</> : <p className="mut">Nothing scheduled. Set your week in Schedule.</p>}
    </section>
    <section className="card center">
      <div className="clock">{clock(timer.elapsed)}</div>
      <div className="row gap">
        {timer.running ? <button className="btn" onClick={timer.pause}>Pause</button> : <button className="btn pri" onClick={timer.start}>{timer.elapsed ? 'Resume' : 'Start'}</button>}
        <button className="btn" onClick={timer.reset} disabled={!timer.elapsed}>Reset</button>
      </div>
    </section>
    <p className="mut">Quick launch</p>
    <div className="grid3">{quick.map(([k, l]) => <button key={l} className="btn" onClick={() => go(k, l)}>{l}</button>)}</div>
    <p className="mut small">Storage: {status === 'cloud' ? 'Supabase connected' : status === 'offline' ? 'Supabase unreachable, using device' : 'Local only. Add Supabase keys to sync.'}</p>
  </>)
}

function Log({ data, draft, setDraft, view, setView, timer, onSave, saving }) {
  const [muscle, setMuscle] = useState(null)
  const names = [...new Set(data.workouts.flatMap((w) => (w.exercises || []).map((e) => e.name)))]
  const prev = (name) => {
    const k = key(name); if (!k) return null
    const w = data.workouts.find((w) => (w.exercises || []).some((e) => key(e.name) === k))
    return w ? { date: w.workout_date, sets: w.exercises.find((e) => key(e.name) === k).sets } : null
  }
  const upd = (id, e) => setDraft({ ...draft, exercises: draft.exercises.map((x) => x.id === id ? e : x) })
  const ready = draft.exercises.some((e) => e.name.trim()) || Object.values(draft.conditioning).some(filled) || filled(draft.mobility) || filled(draft.sauna) || timer.elapsed > 0
  return (<>
    <Seg opts={['Strength', 'Conditioning', 'Recovery', 'Finish']} val={view.sub} on={(sub) => setView({ ...view, sub })} />
    {view.sub === 'Strength' && <>
      {draft.exercises.map((e) => <Exercise key={e.id} ex={e} upd={(x) => upd(e.id, x)} del={() => setDraft({ ...draft, exercises: draft.exercises.filter((x) => x.id !== e.id) })} names={names} prev={prev} prs={data.prs} bw={data.bodyweight} />)}
      <p className="mut">Add exercise by muscle group</p>
      <div className="chips">{MUSCLES.map((m) => <button key={m} className="chip" onClick={() => setDraft({ ...draft, exercises: [...draft.exercises, newEx(m)] })}>{m}</button>)}</div>
    </>}
    {view.sub === 'Conditioning' && Object.entries(COND).map(([k, c]) =>
      <section className="card" key={k}>
        <button className="acc" onClick={() => setView({ ...view, open: view.open === k ? '' : k })}>{c.label}<span>{filled(draft.conditioning[k]) ? 'Logged' : view.open === k ? '-' : '+'}</span></button>
        {view.open === k && <Fields defs={c.f} v={draft.conditioning[k] || {}} set={(v) => setDraft({ ...draft, conditioning: { ...draft.conditioning, [k]: v } })} />}
      </section>)}
    {view.sub === 'Recovery' && <>
      <section className="card"><h2>Morning mobility</h2><Fields defs={MOB} v={draft.mobility} set={(mobility) => setDraft({ ...draft, mobility })} /></section>
      <section className="card"><h2>Evening sauna</h2><Fields defs={SAU} v={draft.sauna} set={(sauna) => setDraft({ ...draft, sauna })} /></section>
    </>}
    {view.sub === 'Finish' && <section className="card">
      <label className="f"><span>Session type</span><select value={draft.session_type} onChange={(e) => setDraft({ ...draft, session_type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
      <div className="grid">
        <label className="f"><span>Resting HR (bpm)</span><input inputMode="numeric" value={draft.resting_hr} onChange={(e) => setDraft({ ...draft, resting_hr: e.target.value })} /></label>
        <label className="f"><span>Session RPE (1-10)</span><input inputMode="decimal" value={draft.rpe} onChange={(e) => setDraft({ ...draft, rpe: e.target.value })} /></label>
      </div>
      <label className="f"><span>Notes</span><textarea rows="3" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></label>
      <p className="mut">Measured duration: {clock(timer.elapsed)}</p>
      <button className="btn pri wide" disabled={!ready || saving} onClick={onSave}>{saving ? 'Saving' : 'Save workout'}</button>
    </section>}
  </>)
}

function History({ data }) {
  const [open, setOpen] = useState(null)
  if (!data.workouts.length) return <p className="mut">No workouts yet. Log your first session.</p>
  return data.workouts.map((w) => {
    const blocks = [(w.exercises || []).length && 'Strength', ...Object.keys(w.conditioning || {}).map((k) => COND[k]?.label), w.mobility && 'Mobility', w.sauna && 'Sauna'].filter(Boolean)
    return (
      <section className="card" key={w.id}>
        <button className="acc col" onClick={() => setOpen(open === w.id ? null : w.id)}>
          <div className="row between"><b>{new Date(w.workout_date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</b><span className="mut">{w.duration_seconds ? clock(w.duration_seconds) : '--'}</span></div>
          <span className="mut">{w.session_type}{blocks.length ? ' | ' + blocks.join(', ') : ''}{w.pr_count ? ` | ${w.pr_count} PR` : ''}</span>
        </button>
        {open === w.id && <div className="detail">
          {(w.exercises || []).map((e) => <div key={e.id || e.name}><b>{e.name}</b> <span className="mut">{e.muscle}{e.superset ? ' | ' + e.superset : ''}</span>
            {e.sets.map((s, i) => <p key={i} className="line">{i + 1}. {setTxt(e, s)}{s.drop ? ` (drop ${s.dropNote || ''})` : ''}{s.is_pr && <em className="pr"> PR</em>}</p>)}</div>)}
          {Object.entries(w.conditioning || {}).map(([k, v]) => <p key={k} className="line"><b>{COND[k]?.label}</b> {Object.entries(v).filter(([, x]) => x !== '').map(([a, x]) => `${a.replace(/_/g, ' ')} ${x}`).join(', ')}</p>)}
          {w.mobility && <p className="line"><b>Mobility</b> {Object.entries(w.mobility).filter(([, x]) => x !== '').map(([a, x]) => `${a.replace(/_/g, ' ')} ${x}`).join(', ')}</p>}
          {w.sauna && <p className="line"><b>Sauna</b> {Object.entries(w.sauna).filter(([, x]) => x !== '').map(([a, x]) => `${a.replace(/_/g, ' ')} ${x}`).join(', ')}</p>}
          <p className="mut">{w.resting_hr ? `Resting HR ${w.resting_hr}. ` : ''}{w.rpe ? `RPE ${w.rpe}. ` : ''}{w.notes}</p>
        </div>}
      </section>)
  })
}

const AX = { stroke: '#71717a', fontSize: 11, tickLine: false, axisLine: false }
const Chart = ({ data, lines, bar }) => (
  <div style={{ height: 220 }}><ResponsiveContainer>
    {bar ? <BarChart data={data}><CartesianGrid stroke="#27272a" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={34} /><Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }} />
      {lines.map(([k, c]) => <Bar key={k} dataKey={k} fill={c} radius={[3, 3, 0, 0]} />)}</BarChart>
      : <LineChart data={data}><CartesianGrid stroke="#27272a" vertical={false} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={40} /><Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }} />
        {lines.map(([k, c]) => <Line key={k} type="monotone" dataKey={k} stroke={c} strokeWidth={2} dot={{ r: 2 }} />)}</LineChart>}
  </ResponsiveContainer></div>)
const AC = '#8da4b8', DIM = '#71717a'

function Stats({ data }) {
  const [sub, setSub] = useState('Strength')
  const asc = [...data.workouts].reverse()
  const names = [...new Set(asc.flatMap((w) => (w.exercises || []).map((e) => e.name)))]
  const [ex, setEx] = useState(''), [disc, setDisc] = useState('swim')
  const cur = ex || names[0] || ''
  const strength = asc.map((w) => { const e = (w.exercises || []).find((e) => key(e.name) === key(cur)); return e && { d: w.workout_date.slice(5), best: Math.max(...e.sets.map((s) => s.volume || 0)), total: e.sets.reduce((a, s) => a + (s.volume || 0), 0) } }).filter(Boolean)
  const cond = asc.filter((w) => filled(w.conditioning?.[disc])).map((w) => ({ d: w.workout_date.slice(5), v: COND[disc].val(w.conditioning[disc]), rpe: n(w.conditioning[disc].rpe) }))
  const rec = asc.filter((w) => w.mobility || w.sauna).map((w) => ({ d: w.workout_date.slice(5), mobility: n(w.mobility?.duration_min), sauna: n(w.sauna?.duration_min) }))
  const cutoff = new Date(Date.now() - 30 * 864e5).toLocaleDateString('en-CA')
  const cnt = (k) => asc.filter((w) => w.workout_date >= cutoff && filled(w[k])).length
  return (<>
    <Seg opts={['Strength', 'Conditioning', 'Recovery']} val={sub} on={setSub} />
    {sub === 'Strength' && <>
      {names.length ? <section className="card">
        <select value={cur} onChange={(e) => setEx(e.target.value)}>{names.map((x) => <option key={x}>{x}</option>)}</select>
        <p className="mut">Set volume per session (kg x reps)</p>
        <Chart data={strength} lines={[['best', AC], ['total', DIM]]} />
        <p className="mut small">Accent: best set. Grey: total volume.</p>
      </section> : <p className="mut">Log a strength session to see trends.</p>}
      <p className="mut">Personal records</p>
      {Object.values(data.prs).sort((a, b) => b.achieved_at.localeCompare(a.achieved_at)).map((p) =>
        <div key={p.exercise_name} className="row between pr-row"><span>{p.exercise_name}</span><span className="mut">{p.best_weight_kg} x {p.best_reps} | vol {p.best_set_volume}</span></div>)}
    </>}
    {sub === 'Conditioning' && <section className="card">
      <Seg opts={Object.keys(COND)} val={disc} on={setDisc} />
      {cond.length ? <><p className="mut">{COND[disc].metric}</p><Chart data={cond} lines={[['v', AC]]} /><p className="mut">RPE</p><Chart data={cond} lines={[['rpe', DIM]]} /></> : <p className="mut">No {COND[disc].label.toLowerCase()} logged yet.</p>}
    </section>}
    {sub === 'Recovery' && <section className="card">
      {rec.length ? <><p className="mut">Duration (min)</p><Chart bar data={rec} lines={[['mobility', AC], ['sauna', DIM]]} /><p className="mut small">Accent: mobility. Grey: sauna.</p></> : <p className="mut">No recovery entries yet.</p>}
      <p>Last 30 days: {cnt('mobility')} mobility, {cnt('sauna')} sauna sessions</p>
    </section>}
  </>)
}

function Schedule({ data, setData }) {
  const [msg, setMsg] = useState('')
  const edit = (i, p) => setData({ ...data, schedule: data.schedule.map((d, j) => j === i ? { ...d, ...p } : d) })
  const save = async () => { saveLocal(data); setMsg((await pushSchedule(data.schedule)) ? 'Saved' : 'Saved on device only') }
  return (<>
    {data.schedule.map((d, i) => <section className="card" key={i}>
      <p className="mut">{DAYS[i]}</p>
      <div className="row gap"><input className="grow" placeholder="Title" value={d.title || ''} onChange={(e) => edit(i, { title: e.target.value })} />
        <select value={d.session_type || ''} onChange={(e) => edit(i, { session_type: e.target.value })}><option value="">Type</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
      <input placeholder="Reminder / gear notes" value={d.reminder_note || ''} onChange={(e) => edit(i, { reminder_note: e.target.value })} />
    </section>)}
    <section className="card"><label className="f"><span>Body weight (kg), used for bodyweight volume</span><input inputMode="decimal" value={data.bodyweight} onChange={(e) => setData({ ...data, bodyweight: n(e.target.value) })} /></label></section>
    <button className="btn pri wide" onClick={save}>Save schedule</button>{msg && <p className="mut center">{msg}</p>}
  </>)
}

/* ---------- App ---------- */
export default function App() {
  const [tab, setTab] = useState('Today')
  const [data, setData] = useState(null)
  const [status, setStatus] = useState(isCloud ? 'offline' : 'local')
  const [draft, setDraft] = useLocal('wos-draft', newDraft())
  const [view, setView] = useLocal('wos-view', { sub: 'Strength', open: 'swim' })
  const [saving, setSaving] = useState(false)
  const timer = useTimer()
  useEffect(() => { load().then((r) => { setData(r.data); setStatus(r.status) }) }, [])
  if (!data) return <div className="boot">Loading</div>

  const go = (k, label) => {
    if (COND[k]) setView({ sub: 'Conditioning', open: k })
    else setView({ sub: k, open: view.open })
    if (label === 'Strength') setDraft((d) => d.exercises.length ? d : { ...d, session_type: 'Strength' })
    setTab('Log')
  }
  const onSave = async () => {
    setSaving(true)
    const date = today(), prs = { ...data.prs }, changed = {}
    let prCount = 0
    const exercises = draft.exercises.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim(), sets: e.sets.map((s) => {
      const v = setVol(e, s, data.bodyweight), k = key(e.name), prior = prs[k]
      const is_pr = !!(prior && v > prior.best_set_volume)
      if (v > 0 && (!prior || v > prior.best_set_volume)) { prs[k] = { exercise_name: e.name.trim(), best_set_volume: v, best_weight_kg: n(s.weight), best_reps: n(s.reps), achieved_at: date }; changed[k] = prs[k] }
      if (is_pr) prCount++
      return { ...s, volume: v, is_pr } }) }))
    const w = { id: uid(), workout_date: date, session_type: draft.session_type, resting_hr: draft.resting_hr ? n(draft.resting_hr) : null,
      rpe: draft.rpe ? n(draft.rpe) : null, notes: draft.notes, duration_seconds: timer.elapsed, exercises,
      conditioning: Object.fromEntries(Object.entries(draft.conditioning).filter(([, v]) => filled(v))),
      mobility: filled(draft.mobility) ? draft.mobility : null, sauna: filled(draft.sauna) ? draft.sauna : null,
      pr_count: prCount, created_at: new Date().toISOString() }
    const next = { ...data, workouts: [w, ...data.workouts], prs }
    setData(next); saveLocal(next)
    const ok = await pushWorkout(w, changed)
    if (isCloud) setStatus(ok ? 'cloud' : 'offline')
    setDraft(newDraft()); timer.reset(); setSaving(false); setTab('History')
  }

  return (<div className="app">
    <style>{CSS}</style>
    <header><span>Workout OS</span><span className={'badge ' + status}>{status === 'cloud' ? 'Synced' : status === 'offline' ? 'Offline' : 'Local'}</span></header>
    <main>
      {tab === 'Today' && <Today data={data} status={status} timer={timer} go={go} />}
      {tab === 'Log' && <Log data={data} draft={draft} setDraft={setDraft} view={view} setView={setView} timer={timer} onSave={onSave} saving={saving} />}
      {tab === 'History' && <History data={data} />}
      {tab === 'Stats' && <Stats data={data} />}
      {tab === 'Schedule' && <Schedule data={data} setData={setData} />}
    </main>
    <nav>{['Today', 'Log', 'History', 'Stats', 'Schedule'].map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}><Icon name={t} />{t}</button>)}</nav>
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
`
