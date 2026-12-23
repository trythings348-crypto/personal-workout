import { useId } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceArea } from 'recharts'

const CYAN = '#38BDF8', GREY = '#8A93A2'
const short = (v) => (Math.abs(v) >= 10000 ? Math.round(v / 1000) + 'k' : Math.abs(v) >= 1000 ? Math.round(v / 100) / 10 + 'k' : String(Math.round(v * 100) / 100))
// "12-08" -> "8 Dec"
const day = (d) => (/^\d\d-\d\d$/.test(d) ? +d.slice(3) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(0, 2) - 1] : d)

// The one chart style: smooth 2px lines, soft fill, no grid, 12px labels, the latest and record points emphasized.
// series: [{ key, name, color, quiet }], band: [from, to] shades a target zone, mark(row) highlights a point
export default function TrendChart({ data, series, height = 200, band, domain = ['auto', 'auto'], mark, unit = '' }) {
  const id = useId().replace(/:/g, ''), last = data.length - 1
  const dot = (s) => ({ cx, cy, index, payload }) => { const m = mark?.(payload), big = m || index === last
    if (cx == null || cy == null || payload[s.key] == null || (s.quiet && !big) || (!big && data.length > 14)) return <g key={index} />
    return <circle key={index} cx={cx} cy={cy} r={big ? 4.5 : 2.2} fill={m ? '#16E070' : s.color || CYAN} stroke="#101216" strokeWidth={big ? 2 : 0} /> }
  return <div style={{ height, margin: '0 -6px' }}><ResponsiveContainer><AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
    <defs>{series.map((s, i) => <linearGradient key={i} id={id + i} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color || CYAN} stopOpacity={0.28} /><stop offset="1" stopColor={s.color || CYAN} stopOpacity={0} /></linearGradient>)}</defs>
    {band && <ReferenceArea y1={band[0]} y2={band[1]} fill="#16E070" fillOpacity={0.09} stroke="none" />}
    <XAxis dataKey="d" tickFormatter={day} tick={{ fill: GREY, fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={34} tickMargin={6} />
    <YAxis tick={{ fill: GREY, fontSize: 12 }} tickLine={false} axisLine={false} width={42} domain={domain} tickCount={4} tickFormatter={short} allowDataOverflow={Array.isArray(domain) && typeof domain[1] === 'number'} />
    <Tooltip labelFormatter={day} cursor={{ stroke: 'rgba(255,255,255,.16)' }} formatter={(v, n) => [Number(v).toLocaleString('en') + unit, n]} contentStyle={{ background: '#171A21', border: '1px solid rgba(255,255,255,.16)', borderRadius: 10, fontSize: 13 }} labelStyle={{ color: GREY }} itemStyle={{ color: '#F5F7FA', padding: 0 }} />
    {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || CYAN} strokeWidth={2} fill={series.length > 1 ? 'none' : `url(#${id + i})`} dot={dot(s)} activeDot={{ r: 5, stroke: '#101216', strokeWidth: 2 }} connectNulls isAnimationActive={false} />)}
  </AreaChart></ResponsiveContainer></div>
}
