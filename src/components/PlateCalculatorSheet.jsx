import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { dotted, parseDecimal } from '../lib/number.js'
import { platesFor } from '../lib/training.js'

const LS = 'wos-plates'
const read = () => { try { return { bar: 20, min: 1.25, ...JSON.parse(localStorage.getItem(LS) || '{}') } } catch { return { bar: 20, min: 1.25 } } }
const SIZE = { 25: 92, 20: 84, 15: 74, 10: 62, 5: 48, 2.5: 38, 1.25: 30 }

// What to put on each side of the bar. onUse writes the loadable weight back to the active set.
export default function PlateCalculatorSheet({ start, onUse, onClose }) {
  const [t, setT] = useState(dotted(start || '')), [o, setO] = useState(read), v = parseDecimal(t), r = platesFor(v, o.bar, o.min)
  const set = (p) => { const x = { ...o, ...p }; setO(x); try { localStorage.setItem(LS, JSON.stringify(x)) } catch { /* private mode */ } }
  const count = [...new Set(r.plates)].map((p) => `${r.plates.filter((x) => x === p).length} x ${p}`).join(', ')
  const Pick = ({ k, l }) => <div className="seg">{l.map((x) => <button key={x} className={o[k] === x ? 'on' : ''} aria-pressed={o[k] === x} onClick={() => set({ [k]: x })}>{x} kg</button>)}</div>
  return <Sheet title="Plate calculator" onClose={onClose}>
    <label className="f"><span>Target weight (kg)</span><input inputMode="decimal" value={t} onChange={(e) => setT(dotted(e.target.value))} onFocus={(e) => e.target.select()} /></label>
    <p className="mut small">Bar</p>{Pick({ k: 'bar', l: [20, 15, 10] })}<p className="mut small">Smallest plate</p>{Pick({ k: 'min', l: [1.25, 2.5] })}
    <div className="plates" role="img" aria-label={count ? 'Per side: ' + count : 'Empty bar'}><i className="sleeve" />{r.plates.map((p, i) => <b key={i} style={{ height: SIZE[p] }} className={p >= 15 ? 'big' : p >= 5 ? 'mid' : ''}>{p}</b>)}<i className="end" /></div>
    <p className="center" style={{ margin: '0 0 4px' }}>{!v ? 'Enter a weight.' : r.under ? `Lighter than the ${o.bar} kg bar.` : count ? <>Per side: <b className="num">{count}</b></> : 'Empty bar'}</p>
    {!r.under && r.rest > 0 && <p className="small amber center" role="alert">Not evenly loadable. Closest below is {r.loaded} kg, {r.rest} kg short.</p>}
    {onUse && v > 0 && !r.under && <button className="addx" style={{ marginTop: 14 }} onClick={() => { onUse(String(r.loaded)); onClose() }}>Use {r.loaded} kg</button>}</Sheet>
}
