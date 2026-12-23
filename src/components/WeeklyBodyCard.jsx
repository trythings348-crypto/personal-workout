import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { AnatomyFigure, LEVEL_COLORS, LEVEL_LABELS } from './AnatomyFigure.jsx'
import BodyModel3D from './BodyModel3D.jsx'

// Flat figure, shown while the 3D model loads or when WebGL is unavailable
export const AnatomyViewer = forwardRef(function AnatomyViewer({ levels, onSelect }, ref) {
  const [view, setView] = useState('front')
  useImperativeHandle(ref, () => ({ front: () => setView('front'), back: () => setView('back') }), [])
  return <AnatomyFigure view={view} levels={levels} onSelect={onSelect} />
})
export const LoadLegend = () => <div className="legend caps">{LEVEL_LABELS.map((t, i) => <span key={t}><u style={{ background: LEVEL_COLORS[i], boxShadow: i ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,.3)' }} />{t}</span>)}</div>

export default function WeeklyBodyCard({ stats, range, onRange, onSelect, Viewer = BodyModel3D }) {
  const v = useRef(null), levels = {}, sets = Object.values(stats).reduce((a, o) => { levels[o.id] = o.level; return a + o.direct }, 0), [face, setFace] = useState('front')
  return (<section className="card wbc">
    <div className="row between"><div style={{ minWidth: 0 }}><h2 style={{ margin: 0, whiteSpace: 'nowrap' }}>Muscle map</h2><span className="mut small num">{sets} working set{sets === 1 ? '' : 's'}</span></div>
      <div className="seg">{[['week', 'This week'], ['14', '14 days']].map(([k, l]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => onRange(k)}>{l}</button>)}</div></div>
    <Viewer ref={v} levels={levels} onSelect={onSelect} Fallback={AnatomyViewer} />
    <div className="seg" style={{ margin: '0 auto 14px' }}>{[['front', 'Front'], ['back', 'Back']].map(([k, l]) => <button key={k} className={face === k ? 'on' : ''} onClick={() => { v.current?.[k]?.(); setFace(k) }}>{l}</button>)}</div>
    <LoadLegend /></section>)
}
