import { useState } from 'react'
import Sheet from './Sheet.jsx'
import NumericInput from './NumericInput.jsx'
import DurationInput, { DurationEditor } from './DurationInput.jsx'
import { parseDecimal } from '../lib/number.js'
import { SLOTS, scheduleText } from '../lib/training.js'

const KINDS = ['Boxing', 'Swimming', 'Sprints', 'Plyo / Conditioning', 'Recovery'], TYPES = ['Sauna', 'Cold Shower', 'Contrast', 'Mobility', 'Stretching / Foam Roll']
const EXTRA = { Boxing: ['rounds', 'Rounds'], Swimming: ['distance', 'Distance (m)'], Sprints: ['rounds', 'Reps'], 'Plyo / Conditioning': ['rounds', 'Rounds'] }
const num = parseDecimal
export const Pills = ({ opts, val, on, clear }) => <div className="chips tight">{opts.map((o) => <button key={o} className={'chip' + (val === o ? ' on' : '')} aria-pressed={val === o} onClick={() => on(clear && val === o ? '' : o)}>{o}</button>)}</div>
const Num = ({ l, v, on, ...p }) => <label className="f"><span>{l}</span><NumericInput value={v} onChange={on} {...p} /></label>
export const DetailFields = ({ v = {}, on }) => <div className="grid3"><DurationInput optional picks={[10, 15, 20, 30, 45]} secs={num(v.min) * 60} onChange={(s) => on({ ...v, min: s ? String(s / 60) : '' })} />
  {[['rounds', 'Rounds', 99, false], ['temp', 'Temp (°C)', 150, true]].map(([k, l, max, decimal]) => <div key={k}>{Num({ l, v: v[k], max, decimal, on: (x) => on({ ...v, [k]: x }) })}</div>)}</div>
export const SlotFields = ({ slot, time, on }) => <><p className="mut small">Time of day (optional)</p>{Pills({ opts: SLOTS, val: slot, clear: true, on: (timeSlot) => on({ timeSlot }) })}
  <label className="f"><span>Exact time (optional)</span><input type="time" value={time || ''} onChange={(e) => on({ scheduledTime: e.target.value })} /></label></>

// Recovery on one date: attach a saved protocol, or log a one-off. With `row` it edits an existing entry.
function RecoveryForm({ date, setDate, today, row, protocols, doneFirst, onSave, onDelete }) {
  const [src, setSrc] = useState(row?.kind === 'proto' ? 'Protocol' : 'One-off'), [f, setF] = useState(() => ({ title: row?.title || '', pid: row?.pid || '', timeSlot: row?.timeSlot || '', scheduledTime: row?.scheduledTime || '', details: row?.details || {}, note: row?.note || '' })), [done, setDone] = useState(row ? !!row.done : date < today || (doneFirst && date === today))
  const up = (p) => setF({ ...f, ...p }), proto = src === 'Protocol', ok = proto ? f.pid : f.title
  const save = () => onSave(date, { ...(row || {}), ...f, kind: row && !row.kind ? undefined : proto ? 'proto' : 'rec', pid: proto ? f.pid : undefined, title: proto ? protocols.find((p) => p.id === f.pid)?.title || f.title : f.title, done: date > today ? false : done })
  return <>
    {!row && protocols.length > 0 && <div className="seg">{['One-off', 'Protocol'].map((x) => <button key={x} className={src === x ? 'on' : ''} onClick={() => setSrc(x)}>{x === 'Protocol' ? 'Saved protocol' : x}</button>)}</div>}
    {row ? null : proto ? <div style={{ marginBottom: 14 }}>{protocols.map((p) => <button key={p.id} className="gitem" aria-pressed={f.pid === p.id} onClick={() => up({ pid: p.id, timeSlot: p.timeSlot || '', scheduledTime: p.scheduledTime || '', details: p.details || {} })}><span className={'radio' + (f.pid === p.id ? ' on' : '')} /><span className="grow">{p.title}{scheduleText(p) && <small>{scheduleText(p)}</small>}</span></button>)}</div>
      : <><p className="mut small">Type</p>{Pills({ opts: TYPES, val: f.title, on: (title) => up({ title }) })}</>}
    {!row && <label className="f"><span>Date</span><input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>}
    {SlotFields({ slot: f.timeSlot, time: f.scheduledTime, on: up })}{DetailFields({ v: f.details, on: (details) => up({ details }) })}
    <label className="f"><span>Notes</span><textarea rows="2" value={f.note} onChange={(e) => up({ note: e.target.value })} /></label>
    {date <= today && <div className="seg">{['Done', 'Planned'].map((x) => <button key={x} className={done === (x === 'Done') ? 'on' : ''} onClick={() => setDone(x === 'Done')}>{x}</button>)}</div>}
    <button className="addx" disabled={!ok} onClick={save}>{row ? 'Save changes' : date > today ? 'Add to plan' : 'Save recovery'}</button>
    {row && <button className="dk red" onClick={() => onDelete(date, row)}>{row.kind === 'proto' ? 'Remove from this day' : 'Delete entry'}</button>}</>
}

// Quick log for everything that is not lifting. mode 'recovery' opens straight on the recovery form.
export default function LogSheet({ at, today, protocols, onSession, onRecovery, onDelete, onClose }) {
  const rec = at.mode === 'recovery', [kind, setKind] = useState(rec ? 'Recovery' : 'Boxing'), [date, setDate] = useState(at.date || today), [f, setF] = useState({ slot: '', min: '', rpe: 0, extra: '', notes: '' })
  const up = (p) => setF((c) => ({ ...c, ...p })), [ek, el] = EXTRA[kind] || []
  return <Sheet title={at.row ? at.row.title : rec ? 'Add recovery' : 'Quick log'} onClose={onClose}>
    {!rec && <><p className="mut small">Activity</p>{Pills({ opts: KINDS, val: kind, on: setKind })}</>}
    {kind === 'Recovery' ? <RecoveryForm date={date} setDate={setDate} today={today} row={at.row} protocols={protocols} doneFirst={!rec} onSave={onRecovery} onDelete={onDelete} /> : <>
      <label className="f"><span>Date</span><input type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      <p className="mut small">Time of day (optional)</p>{Pills({ opts: SLOTS, val: f.slot, clear: true, on: (slot) => up({ slot }) })}
      <div className="f"><span>Duration</span><DurationEditor label="Duration, minutes" value={f.min} onChange={(min) => up({ min })} /></div>
      {Num({ l: el + ' (optional)', v: f.extra, decimal: ek === 'distance', max: ek === 'distance' ? 99999 : 999, on: (extra) => up({ extra }) })}
      <p className="mut small">Session RPE (1 easy, 10 maximal)</p><div className="rpe">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <button key={v} className={'chip' + (f.rpe === v ? ' on' : '')} aria-pressed={f.rpe === v} onClick={() => up({ rpe: f.rpe === v ? 0 : v })}>{v}</button>)}</div>
      <label className="f"><span>Notes</span><textarea rows="2" value={f.notes} onChange={(e) => up({ notes: e.target.value })} /></label>
      {date > today && <p className="small amber">Pick today or an earlier date.</p>}
      <button className="addx" disabled={!num(f.min) || date > today} onClick={() => onSession({ kind, date, slot: f.slot, min: num(f.min), rpe: f.rpe, [ek]: num(f.extra), notes: f.notes.trim() })}>Save session</button></>}
  </Sheet>
}
