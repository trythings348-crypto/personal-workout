import { useId } from 'react'
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceArea, ReferenceLine } from 'recharts'

const CYAN = 'var(--accent-telemetry)', GREY = 'var(--text-secondary)', GREEN = 'var(--zone-optimal)'
const short = (v) => (Math.abs(v) >= 10000 ? Math.round(v / 1000) + 'k' : Math.abs(v) >= 1000 ? Math.round(v / 100) / 10 + 'k' : String(Math.round(v * 100) / 100))
// "12-08" -> "8 Dec"
const day = (d) => (/^\d\d-\d\d$/.test(d) ? +d.slice(3) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(0, 2) - 1] : d)

// The one chart style: smooth 2px lines, soft fill, faint horizontal lines, 12px labels, the latest and record points emphasized.
// series: [{ key, name, color, quiet }], band: [from, to] shades a target zone with dashed edges, mark(row) highlights a point
// hero: no value axis, only every 7th date, last label "Now" and lastColor for the end point
export default function TrendChart({ data, series, height = 200, band, domain = ['auto', 'auto'], mark, unit = '', hero, lastColor }) {
  const id = useId().replace(/:/g, ''), last = data.length - 1, ticks = hero ? data.filter((_, i) => (last - i) % 7 === 0).map((x) => x.d) : undefined
  const dot = (s) => ({ cx, cy, index, payload }) => { const m = mark?.(payload), end = index === last, big = m || end, fill = m ? GREEN : (end && lastColor) || s.color || CYAN
    if (cx == null || cy == null || payload[s.key] == null || (s.quiet && !big) || (!big && (hero || data.length > 14))) return <g key={index} />
    return <g key={index}>{end && !s.quiet && <circle cx={cx} cy={cy} r={9} fill={fill} fillOpacity={0.22} />}<circle cx={cx} cy={cy} r={big ? 4.5 : 2.2} fill={fill} /></g> }
  const tick = ({ x, y, payload, index }) => <text x={x} y={y + 14} fontSize={12} fill={GREY} textAnchor={index === 0 ? 'start' : payload.value === data[last]?.d ? 'end' : 'middle'}>{payload.value === data[last]?.d ? 'Now' : day(payload.value)}</text>
  return <div className="chart" style={{ height }}><ResponsiveContainer><AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: hero ? 2 : 0 }}>
    <defs>{series.map((s, i) => <linearGradient key={i} id={id + i} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color || CYAN} stopOpacity={0.32} /><stop offset="1" stopColor={s.color || CYAN} stopOpacity={0} /></linearGradient>)}</defs>
    <CartesianGrid vertical={false} stroke="var(--divider)" />
    {band && <ReferenceArea y1={band[0]} y2={band[1]} fill={GREEN} fillOpacity={0.13} stroke="none" />}
    {band?.map((y) => <ReferenceLine key={y} y={y} stroke={GREEN} strokeOpacity={0.55} strokeDasharray="4 3" />)}
    <XAxis dataKey="d" tickFormatter={day} tick={hero ? tick : { fill: GREY, fontSize: 12 }} ticks={ticks} interval={hero ? 0 : 'preserveEnd'} tickLine={false} axisLine={false} minTickGap={34} tickMargin={6} />
    <YAxis hide={!!hero} tick={{ fill: GREY, fontSize: 12 }} tickLine={false} axisLine={false} width={42} domain={domain} tickCount={4} tickFormatter={short} allowDataOverflow={Array.isArray(domain) && typeof domain[1] === 'number'} />
    <Tooltip labelFormatter={day} cursor={{ stroke: 'var(--border-strong)' }} formatter={(v, n) => [Number(v).toLocaleString('en') + unit, n]} contentStyle={{ background: 'var(--bg-float)', border: '1px solid var(--border-strong)', borderRadius: 14, fontSize: 13 }} labelStyle={{ color: GREY }} itemStyle={{ color: 'var(--text-primary)', padding: 0 }} />
    {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || CYAN} strokeWidth={2} fill={series.length > 1 ? 'none' : `url(#${id + i})`} dot={dot(s)} activeDot={{ r: 5, strokeWidth: 0 }} connectNulls isAnimationActive={false} />)}
  </AreaChart></ResponsiveContainer></div>
}

// Slim columns with the value above and the label below. Only the last one (the current week) is highlighted.
export const WeekBars = ({ rows, fmt = short }) => { const top = Math.max(1, ...rows.map((r) => r.v))
  return <div className="wbars">{rows.map((r, i) => <div key={r.d} className={i === rows.length - 1 ? 'on' : ''}><b>{r.v ? fmt(r.v) : '0'}</b><i style={{ height: Math.max(3, r.v / top * 132) }} /><span>{r.d}</span></div>)}</div> }
