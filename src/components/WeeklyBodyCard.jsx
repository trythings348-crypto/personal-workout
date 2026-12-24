import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { AnatomyFigure, BodyPair } from './AnatomyFigure.jsx'
import BodyModel3D from './BodyModel3D.jsx'
import Sheet from './Sheet.jsx'

// Flat figure shown inside the 3D view while the model loads, or when WebGL is unavailable
const FlatViewer = forwardRef(function FlatViewer({ levels, onSelect }, ref) {
  const [view, setView] = useState('front')
  useImperativeHandle(ref, () => ({ front: () => setView('front'), back: () => setView('back') }), [])
  return <AnatomyFigure view={view} levels={levels} onSelect={onSelect} />
})
export const LoadScale = () => <div className="scale"><i /><div><span>Low</span><span>High</span></div></div>
const levelsOf = (stats) => Object.fromEntries(Object.values(stats).map((o) => [o.id, o.level]))

function Model({ levels, onSelect }) {
  const v = useRef(null), [face, setFace] = useState('front')
  return <><BodyModel3D ref={v} levels={levels} onSelect={onSelect} Fallback={FlatViewer} />
    <div className="seg">{[['front', 'Front'], ['back', 'Back']].map(([k, l]) => <button key={k} className={face === k ? 'on' : ''} onClick={() => { v.current?.[k]?.(); setFace(k) }}>{l}</button>)}</div></>
}

// Home: this week's muscle load, front and back. The rotating 3D model opens from the corner button.
export default function WeeklyBodyCard({ stats, onSelect }) {
  const [open, setOpen] = useState(false), levels = levelsOf(stats)
  return <section className="card wbc">
    <div className="row between"><h2>Weekly Muscle Map</h2><button className="slim" onClick={() => setOpen(true)}>3D</button></div>
    <BodyPair levels={levels} onSelect={onSelect} /><LoadScale />
    {open && <Sheet title="Muscle map" onClose={() => setOpen(false)}><Model levels={levels} onSelect={(id) => { setOpen(false); onSelect(id) }} /><LoadScale /></Sheet>}</section>
}
