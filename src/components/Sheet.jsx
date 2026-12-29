import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ico } from './icons.jsx'
import { justDismissed, useScrollLock } from '../lib/device.js'

// Bottom sheet: drag the header down, tap outside, or use the close button. Sits above the iOS keyboard (--kb).
export default function Sheet({ title, onClose, children, over, action }) {
  const [dy, setDy] = useState(0), g = useRef(null)
  useScrollLock()
  const start = (e) => { g.current = { y: e.touches[0].clientY, t: Date.now(), d: 0 } }
  const move = (e) => { if (!g.current) return; g.current.d = Math.max(0, e.touches[0].clientY - g.current.y); setDy(g.current.d) }
  const end = () => { const o = g.current; g.current = null; if (!o) return; if (o.d > 110 || (o.d > 40 && o.d / (Date.now() - o.t) > 0.6)) onClose(); else setDy(0) }
  return createPortal(<div className={'sheet-bg' + (over ? ' over' : '')} onClick={() => justDismissed() || onClose()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : { transition: 'transform .3s var(--spring)' }}>
      <div className="sheet-head" onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}><h2>{title}</h2>{action}<button className="iconbtn" aria-label="Close" onClick={onClose}><Ico n="close" /></button></div>
      <div className="sheet-body">{children}</div>
    </div></div>, document.body)
}
