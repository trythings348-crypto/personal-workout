import { useState } from 'react'
import Sheet from './Sheet.jsx'
import NumericInput from './NumericInput.jsx'
import { Ico } from './icons.jsx'
import { parseDecimal } from '../lib/number.js'
import { blockStatus } from '../lib/training.js'

const day = (d) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const SIZE = 12

function Editor({ b, lifts, today, onSave, onClose }) {
  const [f, setF] = useState(b || { name: '', start: today, weeks: '6', target: '4', lift: '', deload: [] }), up = (p) => setF({ ...f, ...p }), weeks = Math.min(SIZE * 2, Math.round(parseDecimal(f.weeks)))
  return <Sheet title="Training block" onClose={onClose}>
    <label className="f"><span>Block name</span><input value={f.name} placeholder="Strength block" onChange={(e) => up({ name: e.target.value })} /></label>
    <label className="f"><span>Start date</span><input type="date" value={f.start} onChange={(e) => e.target.value && up({ start: e.target.value })} /></label>
    <div className="grid"><label className="f"><span>Length (weeks)</span><NumericInput decimal={false} max={SIZE * 2} value={f.weeks} onChange={(weeks) => up({ weeks })} /></label><label className="f"><span>Sessions per week</span><NumericInput decimal={false} max={21} value={f.target} onChange={(target) => up({ target })} /></label></div>
    {weeks > 0 && <><p className="mut small">Deload weeks (optional)</p><div className="chips tight">{Array.from({ length: weeks }, (_, i) => i + 1).map((w) => <button key={w} className={'chip' + (f.deload.includes(w) ? ' on' : '')} aria-pressed={f.deload.includes(w)} onClick={() => up({ deload: f.deload.includes(w) ? f.deload.filter((x) => x !== w) : [...f.deload, w] })}>{w}</button>)}</div></>}
    <label className="f"><span>Key lift (optional)</span><select value={f.lift} onChange={(e) => up({ lift: e.target.value })}><option value="">None</option>{[...new Set([f.lift, ...lifts])].filter(Boolean).map((l) => <option key={l}>{l}</option>)}</select></label>
    <button className="addx" disabled={!weeks || !f.start} onClick={() => { onSave({ ...f, name: f.name.trim() || 'Training block', weeks: String(weeks), deload: f.deload.filter((w) => w <= weeks) }); onClose() }}>Save block</button>
    {b && <button className="dk red" onClick={() => { onSave(null); onClose() }}>Remove block</button>}</Sheet>
}

export default function TrainingBlock({ block: b, workouts, lifts, today, onSave }) {
  const [ed, setEd] = useState(false), s = b && blockStatus(b, workouts, today)
  return <section className="card"><div className="row between"><h2>Training block</h2>{b && <button className="iconbtn" style={{ margin: '-8px -10px -8px 0' }} aria-label="Edit training block" onClick={() => setEd(true)}><Ico n="edit" s={20} /></button>}</div>
    {!b ? <><p className="mut small">Track a block of weeks: progress, sessions and one key lift.</p><button className="dk" onClick={() => setEd(true)}>+ Set up a block</button></> : <>
      <div className="row between"><b style={{ fontSize: 17, minWidth: 0, overflowWrap: 'anywhere' }}>{b.name}</b><span className={'status ' + (s.state === 'done' ? 'opt' : s.deload ? 'mod' : '')}><i />{s.state === 'soon' ? 'Starts ' + day(b.start) : s.state === 'done' ? 'Finished' : s.deload ? 'Deload week' : 'Active'}</span></div>
      <p className="mut small num" style={{ margin: '4px 0 8px' }}>Week {s.week} of {s.total}</p>
      <div className="weeks">{Array.from({ length: s.total }, (_, i) => <i key={i} className={(s.state === 'done' || i + 1 < s.week ? 'past' : s.state === 'on' && i + 1 === s.week ? 'now' : '') + ((b.deload || []).includes(i + 1) ? ' deload' : '')} />)}</div>
      <div className="hero" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', marginTop: 16 }}><div><span>{s.state === 'done' ? 'Last week' : 'This week'}</span><b>{s.sessions}{b.target ? ` / ${b.target}` : ''}</b></div>
        <div><span><em className="lc">e</em>1RM change</span><b className={s.delta > 0 ? 'up' : ''}>{s.delta === null ? '\u2014' : `${s.delta > 0 ? '+' : ''}${s.delta} kg`}</b></div></div>
      {b.lift && <p className="mut small center" style={{ marginTop: 8 }}>{b.lift}{s.last && s.delta !== null ? `: ${Math.round(s.base * 10) / 10} to ${Math.round(s.last * 10) / 10} kg` : ': needs two sessions to compare'}</p>}</>}
    {ed && <Editor b={b} lifts={lifts} today={today} onSave={onSave} onClose={() => setEd(false)} />}</section>
}
