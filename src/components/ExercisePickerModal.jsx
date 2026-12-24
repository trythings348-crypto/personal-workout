import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ico, Box } from './icons.jsx'
import { useScrollLock } from '../lib/device.js'
import ExerciseMuscleThumb from './ExerciseMuscleThumb.jsx'
import { EXERCISES, MUSCLE_GROUPS, EQUIPMENT_FILTERS, TRACKING_TYPES, ID_LABEL, GROUP_OF_ID, exId, modeOf } from '../data/exercises.js'

const PAGE = 40
const TRACK = { bodyweight: 'bodyweight_reps', timed: 'time', distance: 'distance', height: 'plyo', broad: 'plyo' }

// Searchable, filterable exercise picker shared by the Template Builder and the Active Workout.
// onAdd receives [{ name, exerciseId, muscle, secondary, mode }]. `single` turns it into a replace picker.
export default function ExercisePickerModal({ data, muscles, toId, topSetText, onAdd, onClose, onInfo, onCreate, single = false, group = 'All', title = 'Add exercises' }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState(MUSCLE_GROUPS.includes(group) ? group : 'All'), [eq, setEq] = useState('All'), [sel, setSel] = useState([]), [lim, setLim] = useState(PAGE)
  const [form, setForm] = useState(null)
  useScrollLock()
  const custom = data.profile?.custom_exercises || []
  // Catalog + saved custom exercises + anything already used in history or templates
  const { all, tops } = useMemo(() => {
    const m = new Map([...EXERCISES, ...custom].map((x) => [x.id, x])), t = {}
    const see = (e) => { const id = exId(e.name); if (!id || m.has(id)) return
      const p = toId(e.muscle || 'Chest') || 'chest'
      m.set(id, { id, name: e.name, muscleGroup: GROUP_OF_ID[p], primaryMuscle: p, secondaryMuscles: (e.secondary || []).map(toId).filter(Boolean), equipment: 'Other', trackingType: TRACK[e.mode] || 'weight_reps', mode: e.mode }) }
    data.workouts.forEach((w) => (w.exercises || []).forEach((e) => { see(e); const id = exId(e.name); if (!(id in t)) t[id] = topSetText(e) }))
    data.templates.forEach((x) => (x.exercises || []).forEach(see))
    return { all: [...m.values()], tops: t }
  }, [data])
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const list = all.filter((x) => (cat === 'All' || x.muscleGroup === cat) && (eq === 'All' || x.equipment === eq)
    && (!words.length || words.every((k) => `${x.name} ${x.equipment} ${ID_LABEL[x.primaryMuscle]} ${x.muscleGroup}`.toLowerCase().includes(k))))
  const filter = (set) => (v) => { set(v); setLim(PAGE) }
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((i) => i !== id) : single ? [id] : [...s, id]))
  const create = () => {
    const p = toId(form.muscle) || 'chest', name = form.name.trim(), id = exId(name)
    if (!all.some((x) => x.id === id)) onCreate({ id, name, muscleGroup: GROUP_OF_ID[p], primaryMuscle: p, secondaryMuscles: [], equipment: form.equipment, trackingType: form.tracking })
    setSel((s) => (single ? [id] : [...s.filter((i) => i !== id), id])); setForm(null) }
  const done = () => {
    onAdd(sel.map((id) => all.find((x) => x.id === id)).filter(Boolean).map((x) => ({ name: x.name, exerciseId: x.id, muscle: ID_LABEL[x.primaryMuscle], secondary: x.secondaryMuscles.map((i) => ID_LABEL[i]), mode: modeOf(x) })))
    onClose() }
  const Chips = ({ opts, val, on, small }) => <div className={'pk-chips' + (small ? ' sm' : '')}>{['All', ...opts].map((c) => <button key={c} className={'chip' + (val === c ? ' on' : '')} onClick={() => on(c)}>{c}</button>)}</div>
  return createPortal(<div className="full" role="dialog" aria-label={title}>
    <div className="full-top">
      <div className="full-head"><h2>{title}</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Ico n="close" /></button></div>
      <input type="search" placeholder="Search exercises or equipment..." value={q} onChange={(e) => filter(setQ)(e.target.value)} />
      {Chips({ opts: MUSCLE_GROUPS, val: cat, on: filter(setCat) })}
      {Chips({ opts: EQUIPMENT_FILTERS, val: eq, on: filter(setEq), small: true })}
    </div>
    <div className="full-body">
      {list.slice(0, lim).map((x) => { const on = sel.includes(x.id)
        return <div key={x.id} className="pk-row">
          <button className="pk-main" aria-pressed={on} onClick={() => toggle(x.id)}><ExerciseMuscleThumb primary={x.primaryMuscle} secondary={x.secondaryMuscles} size={40} />
            <span className="grow"><b>{x.name}</b><small>{ID_LABEL[x.primaryMuscle]} · {x.equipment}</small></span>
            {tops[x.id] && <em className="pill num">{tops[x.id]}</em>}</button>
          <button className="iconbtn mut" aria-label={'History for ' + x.name} onClick={() => onInfo(x.name)}><Ico n="info" /></button>
          <button className="pk-ck" aria-label={'Select ' + x.name} onClick={() => toggle(x.id)}><Box on={on} /></button></div> })}
      {list.length > lim && <button className="dk wide2" onClick={() => setLim(lim + 60)}>Show more ({list.length - lim})</button>}
      {!list.length && <p className="mut center" style={{ padding: '24px 0 8px' }}>No matches for these filters.</p>}
      {form ? <div className="card" style={{ marginTop: 14 }}>
        <label className="f"><span>Exercise name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="f"><span>Primary muscle</span><select value={form.muscle} onChange={(e) => setForm({ ...form, muscle: e.target.value })}>{muscles.filter(toId).map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="f"><span>Equipment</span><select value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })}>{[...EQUIPMENT_FILTERS, 'Other'].map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="f"><span>Tracking</span><select value={form.tracking} onChange={(e) => setForm({ ...form, tracking: e.target.value })}>{TRACKING_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <button className="addx" disabled={!form.name.trim()} onClick={create}>Create and select</button></div>
        : <button className="dk wide2" onClick={() => setForm({ name: q.trim(), muscle: 'Chest', equipment: 'Machine', tracking: 'weight_reps' })}>+ Create Custom Exercise</button>}
    </div>
    <div className="full-foot"><button className="addx" disabled={!sel.length} onClick={done}>{single ? 'Replace Exercise' : `Add (${sel.length}) Exercise${sel.length === 1 ? '' : 's'}`}</button></div>
  </div>, document.body)
}
