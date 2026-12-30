import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Ico } from './icons.jsx'
import { useScrollLock } from '../lib/device.js'
import { parseDecimal } from '../lib/number.js'
import { ModeTag, PlateauSheet, ProgressionRuleSheet, StalledBadge, Target } from './Progression.jsx'
import { detectPlateau } from '../utils/progression.js'
import { getTarget, totalLoad } from '../lib/progressionEngine.js'
import TrendChart from './TrendChart.jsx'
import ExerciseMuscleThumb from './ExerciseMuscleThumb.jsx'
import { EX_BY_ID, ID_LABEL, exId, e1rm } from '../data/exercises.js'

const num = parseDecimal, r1 = (v) => Math.round(v * 10) / 10
const day = (d) => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const max = (l, f) => Math.max(0, ...l.map(f))
// What "best" means for exercises that are not tracked as weight x reps
const ALT = { bodyweight: ['Most reps', 'reps', ''], timed: ['Longest set', 'sec', ' s'], distance: ['Longest distance', 'dist', ' m'], height: ['Highest', 'height', ' cm'], broad: ['Farthest', 'dist', ' m'] }

// Per-exercise history, records and pinned note. Opens from any exercise name in the app.
export default function ExerciseDetailSheet({ data, name, toId, setText, onNote, onClose, history, pref, onPref, readiness, scope }) {
  const id = exId(name), item = EX_BY_ID[id] || (data.profile?.custom_exercises || []).find((x) => x.id === id), saved = data.notes?.[id] || ''
  const [tab, setTab] = useState('History'), [note, setNote] = useState(saved), [sub, setSub] = useState(null), next = getTarget({ history, rule: pref, readiness, bodyweightKg: data.bodyweight }), real = (s) => !s.warm && !s.drop && !s.unchecked, stall = detectPlateau(history, pref)
  useScrollLock()
  const rmOf = (w, s) => e1rm(totalLoad(s.weight, pref.loadMode, num(w.bw_kg) || data.bodyweight), num(s.reps)) // BW + Load counts the body weight of that day
  const sessions = data.workouts.flatMap((w) => (w.exercises || []).filter((e) => exId(e.name) === id).map((e) => {
    const ws = e.sets.filter((s) => !s.warm), kg = !e.mode || e.mode === 'weight'
    return { w, e, ws, kg, d: w.workout_date, vol: ws.reduce((a, s) => a + (s.volume || 0), 0), set: max(ws.filter(real), (s) => s.volume || 0), top: max(ws.filter(real), (s) => num(s.weight)), rm: kg ? max(ws.filter(real), (s) => rmOf(w, s)) : 0 } }))
  const last = sessions[0]?.e, mode = last?.mode || 'weight', alt = ALT[mode]
  const best = (f) => sessions.reduce((b, x) => (f(x) > b.v ? { v: f(x), d: x.d } : b), { v: 0, d: '' })
  const altOf = (x) => max(x.ws, (s) => num(s[alt[1]]))
  const cards = [
    alt ? [alt[0], best(altOf), alt[2]] : ['Heaviest Weight', best((x) => x.top), ' kg'],
    alt ? [mode === 'bodyweight' || mode === 'timed' ? 'Most Added Load' : 'Heaviest Weight', best((x) => x.top), ' kg'] : ['Best Est. 1RM', best((x) => x.rm), ' kg'],
    ...(!alt || mode === 'bodyweight' ? [['Best Set Volume', best((x) => x.set), ' kg'], ['Best Session Volume', best((x) => x.vol), ' kg']] : [])]
  const pts = [...sessions].reverse().map((x) => ({ d: x.d.slice(5), a: alt ? altOf(x) : x.top, b: r1(x.rm) }))
  const pid = item?.primaryMuscle || (last && toId(last.muscle)), sec = item?.secondaryMuscles || (last?.secondary || []).map(toId).filter(Boolean)
  return createPortal(<div className="full top" role="dialog" aria-label={name}>
    <div className="full-top"><div className="full-head"><h2>{name}</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Ico n="close" /></button></div>
      <div className="seg" style={{ margin: '10px 0 4px' }}>{['History', 'Records', 'Notes'].map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div></div>
    <div className="full-body">
      {tab === 'History' && <div className="xmeta" style={{ margin: '0 0 6px' }}>{next && <Target t={next} />}{stall.isStalled && <StalledBadge info={stall} onClick={() => setSub('stall')} />}<button className="slim" style={{ marginLeft: 'auto' }} onClick={() => setSub('rule')}>Progression Rule</button></div>}
      {tab === 'History' && (sessions.length ? sessions.map((x) => { let c = 0
        return <section className="card" key={x.w.id + x.e.id}><div className="row between"><span><b>{x.w.title || x.w.session_type}</b><ModeTag w={x.w} /></span><span className="mut small num">{day(x.d)}</span></div>
          <div style={{ margin: '10px 0' }}>{x.e.sets.map((s, i) => { const no = s.warm || s.drop ? 0 : ++c, lab = s.warm ? 'W' : s.drop ? 'D' : s.type === 'failure' ? 'F' : String(no), rm = x.kg && real(s) ? rmOf(x.w, s) : 0
            return <div className="dset num" key={i}><i className={lab}>{lab}</i><span className="grow">{setText(x.e, s)}</span>{rm > 0 && <span className="mut small">1RM {r1(rm)} kg</span>}</div> })}</div>
          <p className="mut small num" style={{ margin: 0 }}>Volume {Math.round(x.vol).toLocaleString('en')} kg{x.rm ? ` · Est. 1RM ${r1(x.rm)} kg` : ''}</p>
          {x.w.notes && <p className="mut small" style={{ margin: '6px 0 0' }}>{x.w.notes}</p>}</section> })
        : <p className="mut center" style={{ padding: 32 }}>No logged sessions yet. This fills in after your first workout with this exercise.</p>)}
      {tab === 'Records' && <>
        <div className="card recs">{cards.map(([t, r, u]) => <div key={t}><span className="mut small">{t}</span><b className="num">{r.v ? r1(r.v).toLocaleString('en') + u : '\u2014'}</b><span className="mut small num">{r.d ? day(r.d) : 'No record yet'}</span></div>)}</div>
        {pts.length > 1 ? <section className="card"><div className="legend" style={{ marginBottom: 6 }}><span><u style={{ background: 'var(--accent-telemetry)' }} />{alt ? alt[0] : 'Top weight'}</span>{!alt && <span><u style={{ background: 'var(--text-secondary)' }} />Est. 1RM</span>}</div>
          <TrendChart data={pts} height={210} unit={alt ? alt[2] : ' kg'} series={[{ key: 'a', name: alt ? alt[0] : 'Top weight' }, ...(alt ? [] : [{ key: 'b', name: 'Est. 1RM', color: 'var(--text-secondary)', quiet: true }])]} /></section>
          : <p className="mut small center">Log this exercise in two sessions to see the trend.</p>}</>}
      {tab === 'Notes' && <>
        <section className="card row" style={{ gap: 14 }}><ExerciseMuscleThumb primary={pid} secondary={sec} size={84} /><div className="grow"><b>{pid ? ID_LABEL[pid] : 'Muscle not set'}</b><p className="mut small" style={{ margin: '4px 0 8px' }}>{sec.length ? 'Also works: ' + sec.map((i) => ID_LABEL[i]).join(', ') : 'No secondary muscles'}</p><em className="pill">{item?.equipment || 'Custom'}</em></div></section>
        <label className="f"><span>Pinned Exercise Note</span><textarea rows="5" placeholder="Seat height, pin position, grip width, form cues..." value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="addx" disabled={note === saved} onClick={() => onNote(name, note)}>Save note</button></>}
    </div>
    {sub === 'rule' && <ProgressionRuleSheet over name={name} pref={pref} scope={scope} mode={mode} bw={num(data.bodyweight)} onSave={onPref} onClose={() => setSub(null)} />}
    {sub === 'stall' && <PlateauSheet over name={name} info={stall} onRule={() => setSub('rule')} onDismiss={() => { onPref({ plateauDismissedAt: new Date().toISOString() }); setSub(null) }} onClose={() => setSub(null)} />}</div>, document.body)
}
