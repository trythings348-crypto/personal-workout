import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { AnatomyFigure, LEVEL_COLORS, LEVEL_LABELS } from './AnatomyFigure.jsx'
import BodyModel3D from './BodyModel3D.jsx'

// CSS-3D viewer (used as the fallback for the WebGL model). Swap it for a .glb viewer by passing a component with the same props (levels, onSelect) and ref methods (front, back, flip).
export const AnatomyViewer = forwardRef(function AnatomyViewer({ levels, onSelect }, ref) {
  const spin = useRef(null), rim = useRef(null), s = useRef({ yaw: 0, vel: 0, target: 0, tilt: 0, tTilt: 0, drag: false, moved: false, x: 0, y: 0 })
  useEffect(() => { let raf, prev = performance.now()
    const tick = (t) => { const o = s.current, dt = Math.min(0.04, (t - prev) / 1000); prev = t
      if (!o.drag) { o.vel += ((o.target - o.yaw) * 90 - o.vel * 14) * dt; o.yaw += o.vel * dt; o.tilt += (o.tTilt - o.tilt) * Math.min(1, dt * 8) }
      if (spin.current) spin.current.style.transform = `rotateX(${o.tilt}deg) rotateY(${o.yaw}deg)`
      if (rim.current) { rim.current.style.backgroundPosition = `${50 - (o.yaw % 360) * 0.6}% 0`; rim.current.style.opacity = Math.min(0.9, Math.abs(o.vel) / 400 + (o.drag && o.moved ? 0.35 : 0)) }
      raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [])
  useImperativeHandle(ref, () => ({ front: () => { s.current.target = Math.round(s.current.yaw / 360) * 360 }, back: () => { s.current.target = Math.round((s.current.yaw - 180) / 360) * 360 + 180 }, flip: () => { s.current.target = Math.round(s.current.yaw / 180) * 180 + 180 } }))
  const down = (ev) => { const o = s.current; o.drag = true; o.moved = false; o.x = ev.clientX; o.y = ev.clientY }
  const move = (ev) => { const o = s.current; if (!o.drag) return; const dx = ev.clientX - o.x, dy = ev.clientY - o.y
    if (!o.moved && Math.abs(dx) < 6) return
    if (!o.moved) { o.moved = true; try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch (e) { /* ignore */ } }
    o.yaw += dx * 0.7; o.vel = dx * 0.7 * 60; o.tilt = Math.max(-8, Math.min(8, o.tilt + dy * 0.08)); o.tTilt = 0; o.x = ev.clientX; o.y = ev.clientY }
  const up = () => { const o = s.current; if (!o.drag) return; o.drag = false; o.target = Math.round((o.yaw + o.vel * 0.15) / 180) * 180 }
  const pick = (id) => { if (!s.current.moved) onSelect(id) }
  return (<div className="wbc-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div className="wbc-spin" ref={spin}>
      <div className="wbc-face"><AnatomyFigure view="front" levels={levels} onSelect={pick} /></div>
      <div className="wbc-face back"><AnatomyFigure view="back" levels={levels} onSelect={pick} /></div></div>
    <div className="wbc-rim" ref={rim} /></div>)
})

export default function WeeklyBodyCard({ stats, range, onRange, onSelect, Viewer = BodyModel3D }) {
  const v = useRef(null), levels = {}, sets = Object.values(stats).reduce((a, o) => { levels[o.id] = o.level; return a + o.direct }, 0)
  const [face, setFace] = useState('Front')
  const go = (k) => { v.current && v.current[k] && v.current[k](); setFace(k === 'flip' ? (f) => (f === 'Front' ? 'Back' : 'Front') : k === 'front' ? 'Front' : 'Back') }
  return (<section className="glass wbc">
    <div className="row between"><div><h2 style={{ margin: 0 }}>Muscle map</h2><span className="mut small num">{sets} working sets | {face}</span></div>
      <div className="row" style={{ gap: 6 }}>{[['week', 'This Week'], ['14', '14 Days']].map(([k, l]) => <button key={k} className={'chip' + (range === k ? ' on' : '')} style={{ minHeight: 34, padding: '0 12px' }} onClick={() => onRange(k)}>{l}</button>)}</div></div>
    <Viewer ref={v} levels={levels} onSelect={onSelect} Fallback={AnatomyViewer} />
    <div className="row" style={{ gap: 6, justifyContent: 'center' }}>{[['Front', 'front'], ['Back', 'back'], ['Flip', 'flip']].map(([l, k]) => <button key={k} className="tg w" onClick={() => go(k)}>{l}</button>)}</div>
    <div className="legend" style={{ justifyContent: 'center', marginTop: 10 }}>{LEVEL_LABELS.map((t, i) => <span key={t}><u style={{ background: i ? LEVEL_COLORS[i] : '#52525b' }} />{t}</span>)}</div>
    <p className="mut small center" style={{ margin: '6px 0 0' }}>Drag to rotate. Tap a muscle for details.</p></section>)
}
