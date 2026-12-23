import { useEffect, useState } from 'react'
import { beep, unlockAudio } from '../lib/device.js'

const LS = 'wos-rest-end'
const read = () => { try { const r = JSON.parse(localStorage.getItem(LS)); return r && r.end > Date.now() ? r : null } catch { return null } }

// Rest timer. Only the end time is stored, so reloads and a locked screen cannot make it drift.
export function useRest() {
  const [r, setR] = useState(read), [over, setOver] = useState(false), [, tick] = useState(0)
  useEffect(() => { try { r ? localStorage.setItem(LS, JSON.stringify(r)) : localStorage.removeItem(LS) } catch { /* private mode */ } }, [r])
  useEffect(() => {
    if (!r) return undefined
    const f = () => { const late = Date.now() - r.end
      if (late < 0) return tick(Math.ceil(-late / 1000)) // re-render once a second
      setR(null); if (late < 60000) { setOver(true); if (late < 2000) beep() } }
    const i = setInterval(f, 200); document.addEventListener('visibilitychange', f)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) }
  }, [r])
  useEffect(() => { if (!over) return undefined; const t = setTimeout(() => setOver(false), 5000); return () => clearTimeout(t) }, [over])
  const left = r ? Math.max(0, Math.ceil((r.end - Date.now()) / 1000)) : 0
  const start = (s) => { unlockAudio(); setOver(false); setR({ end: Date.now() + s * 1000, total: s }) }
  return { left, total: r?.total || 0, over, start, stop: () => { setR(null); setOver(false) },
    add: (s) => { unlockAudio(); setR((x) => { if (!x) return s > 0 ? { end: Date.now() + s * 1000, total: s } : null; const end = x.end + s * 1000; return end <= Date.now() ? null : { end, total: Math.max(1, x.total + s) } }) } }
}

export default function RestBar({ rest, clock }) {
  if (rest.over) return <div className="restbar over" role="alert"><b>Rest over</b><button className="ghostbtn" style={{ color: 'inherit', background: 'none' }} onClick={rest.stop}>Dismiss</button></div>
  if (!rest.left) return null
  return <div className="restbar" role="timer" aria-label="Rest timer"><b>{clock(rest.left)}</b><button onClick={() => rest.add(-15)}>&minus;15s</button><button onClick={() => rest.add(15)}>+15s</button><button className="pri" onClick={rest.stop}>Skip</button><i style={{ width: Math.min(100, rest.left / rest.total * 100) + '%' }} /></div>
}
