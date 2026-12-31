import { useEffect, useId, useRef, useState } from 'react'
import { computeCleanYAxis, dayText, pickDates, segments } from '../lib/statsAnalytics.js'

// Plain SVG in real pixels, so lines and text stay sharp at every width.
const useWidth = () => { const ref = useRef(null), [w, setW] = useState(0)
  useEffect(() => { const el = ref.current; if (!el) return; const read = () => setW(Math.floor(el.clientWidth)); read(); if (typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(read); o.observe(el); return () => o.disconnect() }, [])
  return [ref, w] }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), at = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`
const TIP = 172, T = 14, B = 24
const near = (e, count, xOf) => { const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left; let best = 0; for (let i = 1; i < count; i++) if (Math.abs(xOf(i) - x) < Math.abs(xOf(best) - x)) best = i; return best }
const Dates = ({ days, xOf, w, h, room }) => pickDates(days, room).map((i) => <text key={i} x={clamp(xOf(i), 20, w - 20)} y={h - 5} textAnchor="middle">{dayText(days[i])}</text>)
// The box sits above the point, or below it when there is no room, and never leaves the card
const Tip = ({ x, y, w, h, tall, children }) => <div className="ctip num" role="status" style={{ width: TIP, left: clamp(x - TIP / 2, 0, w - TIP), ...(y > tall + 12 ? { bottom: h - y + 12 } : { top: Math.min(y + 14, h - tall) }) }}>{children}</div>

// rows: [{ d, v, pr }], v may be null. tip(row) fills the box.
export function LineChart({ rows, kind, height = 208, sel, onSel, tip, label }) {
  const [ref, w] = useWidth(), id = useId().replace(/:/g, ''), l = rows.filter((r) => r.v !== null), y = computeCleanYAxis(l.map((r) => r.v), { kind })
  const left = Math.max(26, ...y.ticks.map((t) => t.label.length * 7.1 + 9)), wide = Math.max(1, w - left - 12), xOf = (i) => left + (l.length === 1 ? wide / 2 : 6 + (wide - 6) * i / (l.length - 1)), yOf = (v) => T + (height - T - B) * (1 - (v - y.min) / (y.max - y.min))
  const pts = l.map((r, i) => at(xOf(i), yOf(r.v))), last = l.length - 1, line = pts.length > 1 ? 'M' + pts.join('L') : '', s = l[sel]
  return <div className="schart" ref={ref} style={{ height }}>{w > 0 && l.length > 0 && <>
    <svg width={w} height={height} role="img" aria-label={label} onClick={(e) => { const i = near(e, l.length, xOf); onSel(i === sel ? null : i) }}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent-telemetry)" stopOpacity=".28" /><stop offset="1" stopColor="var(--accent-telemetry)" stopOpacity="0" /></linearGradient></defs>
      {y.ticks.map((t) => <g key={t.v}><line className="gl" x1={left} x2={w} y1={yOf(t.v)} y2={yOf(t.v)} /><text x={left - 8} y={yOf(t.v) + 4} textAnchor="end">{t.label}</text></g>)}
      {line ? <><path d={`${line}L${at(xOf(last), height - B)}L${at(xOf(0), height - B)}Z`} fill={`url(#${id})`} /><path className="ln" d={line} /></> : <rect x={left} width={w - left} y={yOf(l[0].v) - 12} height={24} rx={12} fill="var(--accent-telemetry)" fillOpacity=".12" />}
      {s && <line className="cur" x1={xOf(sel)} x2={xOf(sel)} y1={T} y2={height - B} />}
      {l.map((r, i) => { const big = i === last || i === sel; if (!big && !r.pr && l.length > 24) return null; const c = r.pr ? 'var(--zone-optimal)' : 'var(--accent-telemetry)'; return <g key={i}>{(r.pr || big) && <circle cx={xOf(i)} cy={yOf(r.v)} r={big ? 9 : 7} fill={c} fillOpacity=".22" />}<circle className={r.pr ? 'pr' : undefined} cx={xOf(i)} cy={yOf(r.v)} r={big ? 4.5 : 3.2} fill={c} /></g> })}
      <Dates days={l.map((r) => r.d)} xOf={xOf} w={w} h={height} room={wide / 62} /></svg>
    {s && <Tip x={xOf(sel)} y={yOf(s.v)} w={w} h={height} tall={92}>{tip(s)}</Tip>}</>}</div>
}

// Bars: training load per day (two parts). Line: one recovery value with its own axis on the right, with gaps for missing days.
export function LoadChart({ rows, line, kind = 'count', color, band, height = 216, sel, onSel, tip, label }) {
  const [ref, w] = useWidth(), y = computeCleanYAxis(rows.map((r) => r.total), { kind: 'load', zero: true }), vals = line ? rows.map(line) : [], r = computeCleanYAxis(vals, { kind }), on = r.ticks.length > 0
  const left = Math.max(26, ...y.ticks.map((t) => t.label.length * 7.1 + 9)), right = on ? Math.max(24, ...r.ticks.map((t) => t.label.length * 7.1 + 9)) : 4, wide = Math.max(1, w - left - right), slot = wide / rows.length, bar = clamp(slot * 0.62, 1.5, 16), xOf = (i) => left + slot * (i + 0.5), H = height - T - B
  const yOf = (v) => T + H * (1 - v / y.max), rOf = (v) => T + H * (1 - (v - r.min) / (r.max - r.min)), s = rows[sel], segs = segments(vals)
  return <div className="schart" ref={ref} style={{ height }}>{w > 0 && <>
    <svg width={w} height={height} role="img" aria-label={label} onClick={(e) => { const i = near(e, rows.length, xOf); onSel(i === sel ? null : i) }}>
      {y.ticks.map((t) => <g key={t.v}><line className="gl" x1={left} x2={left + wide} y1={yOf(t.v)} y2={yOf(t.v)} /><text x={left - 8} y={yOf(t.v) + 4} textAnchor="end">{t.label}</text></g>)}
      {on && band && <rect x={left} width={wide} y={rOf(Math.min(r.max, band[1]))} height={Math.max(0, rOf(Math.max(r.min, band[0])) - rOf(Math.min(r.max, band[1])))} fill="var(--zone-optimal)" fillOpacity=".09" />}
      {on && r.ticks.map((t) => <text key={t.v} x={left + wide + 7} y={rOf(t.v) + 4} style={{ fill: color }}>{t.label}</text>)}
      {s && <rect x={xOf(sel) - Math.max(slot, 12) / 2} width={Math.max(slot, 12)} y={T} height={H} rx={4} fill="rgba(255,255,255,.07)" />}
      {rows.map((d, i) => { const a = yOf(d.strength), b = yOf(d.total); return d.total > 0 && <g key={d.d}>{d.strength > 0 && <rect className="b1" x={xOf(i) - bar / 2} width={bar} y={a} height={Math.max(1, T + H - a)} rx={Math.min(3, bar / 3)} />}{d.cond > 0 && <rect className="b2" x={xOf(i) - bar / 2} width={bar} y={b} height={Math.max(1, a - b - (d.strength ? 1 : 0))} rx={Math.min(3, bar / 3)} />}</g> })}
      {on && segs.map((g) => <g key={g[0][0]}>{g.length > 1 && <path className="ln" style={{ stroke: color }} d={'M' + g.map(([i, v]) => at(xOf(i), rOf(v))).join('L')} />}{(g.length === 1 || rows.length <= 14) && g.map(([i, v]) => <circle key={i} cx={xOf(i)} cy={rOf(v)} r={rows.length <= 14 ? 3 : 2} fill={color} />)}</g>)}
      <Dates days={rows.map((d) => d.d)} xOf={xOf} w={w} h={height} room={wide / 62} /></svg>
    {s && <Tip x={xOf(sel)} y={T + 6} w={w} h={height} tall={130}>{tip(s)}</Tip>}</>}</div>
}

const TREND = { up: 'var(--zone-optimal)', down: 'var(--zone-moderate)', flat: 'var(--accent-telemetry)', new: 'var(--text-secondary)' }
export function Sparkline({ values, state, w = 54, h = 24 }) {
  const lo = Math.min(...values), hi = Math.max(...values), flat = hi === lo, x = (i) => (values.length === 1 ? w - 4 : 4 + (w - 8) * i / (values.length - 1)), y = (v) => (flat ? h / 2 : 4 + (h - 8) * (1 - (v - lo) / (hi - lo))), c = TREND[state], k = values.length - 1
  return <svg className="spark" width={w} height={h} aria-hidden="true">{k > 0 && <path className="ln" style={{ stroke: c }} d={'M' + values.map((v, i) => at(x(i), y(v))).join('L')} />}<circle cx={x(k)} cy={y(values[k])} r="2.6" fill={c} /></svg>
}
