import { useMemo, useRef, useState } from 'react'
import { LineChart, LoadChart, Sparkline } from './StatsCharts.jsx'
import { Ico } from './icons.jsx'
import { exId, nameParts } from '../data/exercises.js'
import { setText } from '../lib/progressionEngine.js'
import { RANGES, acwrZone, dayText, exercisePoints, inRange, insightOf, latestOf, liftList, loadDays, loadSplit, metricOf, trendOf, weekLoad, weeklyHardSets } from '../lib/statsAnalytics.js'

const dash = '\u2014', fmt = (v) => Math.round(v).toLocaleString('en')
const Pills = ({ opts, val, on, label }) => <div className="seg even" role="radiogroup" aria-label={label}>{opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <button key={v} role="radio" aria-checked={v === val} className={v === val ? 'on' : ''} onClick={() => on(v)}>{l}</button> })}</div>
const Tiles = ({ list }) => <section className="card tiles">{list.map(([label, value, sub, color]) => <div key={label}><span>{label}</span><b className="num" style={color ? { color } : undefined}>{value}</b><small className="num">{sub}</small></div>)}</section>

// ---------- Strength ----------
// ruleFor(name): { loadMode, weightMode } of the lift, the same one the running workout uses. prs: computeTrueSessionPRs of all workouts.
export function StrengthTab({ data, prs, ruleFor, openEx }) {
  const lifts = useMemo(() => liftList(data.workouts), [data.workouts])
  const all = useMemo(() => new Map(lifts.map((x) => { const rule = ruleFor(x.name), points = exercisePoints(data.workouts, x.id, { loadMode: rule.loadMode, bodyweightKg: data.bodyweight, prs }); return [x.id, { ...x, rule, points, trend: trendOf(points), plus: rule.loadMode === 'bw_plus' || rule.bodyweight }] })), [lifts, data.workouts, data.bodyweight, prs, ruleFor])
  // Start with the lift of the latest workout that has been trained most often
  const first = useMemo(() => lifts.filter((x) => x.last === lifts[0].last).sort((a, b) => b.count - a.count)[0]?.id, [lifts])
  const [picked, setPicked] = useState(null), [metric, setMetric] = useState('Est. 1RM'), [range, setRange] = useState('3M'), [sel, setSel] = useState(null), [more, setMore] = useState(false), card = useRef(null)
  if (!lifts.length) return <section className="card"><h2>Strength</h2><p className="mut">Finish a workout with sets and reps to see your progress here.</p></section>
  const cur = all.get(picked) || all.get(first), choose = (id) => { setPicked(id); setSel(null) }, set = (s) => setText(s.weight, s.reps, cur.plus)
  const m = metricOf(cur.points, metric), shown = inRange(cur.points, range, data.today), rows = shown.map((p) => ({ d: p.d, v: m.get(p), pr: p.pr, p })).filter((r) => r.v !== null), last = rows[rows.length - 1], [, tag] = nameParts(cur.name)
  const lead = metric === 'Top Set' ? 'top' : 'best', now = last && (metric === 'Volume' ? `${last.p.sets} ${last.p.sets === 1 ? 'set' : 'sets'}` : set(last.p[lead]))
  const jump = (id) => { choose(id); const el = card.current; if (el && el.getBoundingClientRect().top < 60) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'smooth' }) }
  return <>
    <section className="card" ref={card}><h2>Exercise progress</h2>
      <select aria-label="Exercise" value={cur.id} onChange={(e) => choose(e.target.value)}>{[...lifts].sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <div style={{ height: 12 }} /><Pills label="Metric" opts={['Est. 1RM', 'Top Set', 'Volume']} val={metric} on={(v) => { setMetric(v); setSel(null) }} /><Pills label="Period" opts={Object.keys(RANGES)} val={range} on={(v) => { setRange(v); setSel(null) }} />
      {last ? <><div className="row between lastv"><span className="grow"><b className="bignum num">{last.v.toLocaleString('en')}<small>{m.unit}</small></b><span className="mut small num">{now} {'\u00b7'} {dayText(last.d)}</span></span>{last.pr && <Pr />}</div>
        <LineChart rows={rows} kind={m.kind} sel={sel} onSel={setSel} label={`${cur.name}, ${metric}, ${rows.length} workouts`} tip={({ d, p, pr }) => <><span className="row between"><b>{dayText(d)}</b>{pr && <Pr />}</span><span>{metric === 'Top Set' ? 'Top' : 'Best'} set <b>{set(p[lead])}</b></span><span>Est. 1RM <b>{p.e1 ? `${p.e1} kg` : dash}</b></span>{metric === 'Volume' && <span>Volume <b>{fmt(p.volume)} kg</b></span>}</>} />
        <p className="insight num">{insightOf(cur.points, metric, cur.plus)}</p></>
        : <p className="mut empty">{!shown.length ? 'No workouts with this exercise in this period.' : metric === 'Est. 1RM' ? 'An estimated 1RM needs a weight and 1 to 12 reps. Try Top Set.' : 'No weight logged in this period.'}</p>}
      <div className="row between"><span className="mut small">{[tag, cur.rule.loadMode === 'bw_plus' && 'BW + Load', cur.rule.weightMode === 'pin_stack' && 'Pin Stack'].filter(Boolean).join(' \u00b7 ')}</span><button className="slim" onClick={() => openEx(cur.name)}>All sessions</button></div></section>
    <section className="card"><h2>Key lifts</h2>
      {lifts.slice(0, more ? undefined : 8).map((x) => { const o = all.get(x.id), [name, sub] = nameParts(x.name), p = o.points[o.points.length - 1], t = o.trend
        return <button key={x.id} className={'lift' + (x.id === cur.id ? ' on' : '')} aria-pressed={x.id === cur.id} onClick={() => jump(x.id)}><span className="grow"><b>{name}</b><small>{sub || dayText(x.last)}</small></span><Sparkline values={t.values} state={t.state} /><span className="lv num"><b>{setText(p.best.weight, p.best.reps, o.plus)}</b><em className={t.state}>{t.state === 'new' ? 'New' : t.state === 'flat' ? 'Flat' : `${t.pct > 0 ? '+' : ''}${t.pct}%`}</em></span></button> })}
      {lifts.length > 8 && <button className="dk" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${lifts.length}`}</button>}
      <p className="mut small" style={{ margin: '10px 0 0' }}>Best set of the last workout, and the change over the last 6.</p></section></>
}
export const Pr = () => <em className="prpill">PR</em>

// ---------- Muscles ----------
export function MusclesTab({ data }) {
  const [period, setPeriod] = useState('this'), [open, setOpen] = useState(null), [zero, setZero] = useState(false), s = useMemo(() => weeklyHardSets(data.workouts, data.today, period), [data.workouts, data.today, period])
  const sub = period === 'avg' ? 'per week' : period === 'last' ? 'last week' : 'this week', when = period === 'avg' ? 'on average' : sub
  return <><Pills label="Period" opts={[['this', 'This Week'], ['last', 'Last Week'], ['avg', '4W Avg']]} val={period} on={(v) => { setPeriod(v); setOpen(null) }} />
    <Tiles list={[['Hard sets', s.total, sub], ['Muscles hit', s.hit, `of ${s.hit + s.missing.length}`], ['In target', s.inTarget, 'muscles', s.inTarget ? 'var(--zone-optimal)' : undefined]]} />
    <section className="card"><h2>Weekly hard sets</h2>
      {!s.rows.length && <p className="mut">No hard sets {when} yet.</p>}
      {s.rows.map((r) => { const top = r.target ? Math.max(r.target[1] * 1.25, r.sets) : Math.max(16, r.sets), on = open === r.group
        return <div className="mrow" key={r.group}><button aria-expanded={on} onClick={() => setOpen(on ? null : r.group)}><span className="row between"><b>{r.group}</b><span className="mut num"><b className={r.state}>{r.sets}</b>{r.target ? ` / ${r.target[0]}\u2013${r.target[1]} sets` : r.sets === 1 ? ' set' : ' sets'}</span></span>
          <span className="mbar">{r.target && <u style={{ left: r.target[0] / top * 100 + '%', width: (r.target[1] - r.target[0]) / top * 100 + '%' }} />}<i className={r.state} style={{ width: r.sets / top * 100 + '%' }} /></span></button>
          {on && <div className="drawer">{r.exercises.map((x) => <div className="row between" key={exId(x.name)}><span>{x.name}</span><span className="mut num">{x.sets} {x.sets === 1 ? 'set' : 'sets'}</span></div>)}</div>}</div> })}
      {s.missing.length > 0 && <div className="mrow"><button className="row between" aria-expanded={zero} onClick={() => setZero(!zero)}><span className="mut">0 sets {when} ({s.missing.length})</span><span className={'chev' + (zero ? ' up' : '')}><Ico n="down" s={16} /></span></button>{zero && <div className="drawer"><span className="mut">{s.missing.join(', ')}</span></div>}</div>}
      <p className="mut small" style={{ margin: '12px 0 0' }}>Counts working & Failure (F) sets {'\u00b7'} Excludes W & D. The shaded part of each bar is the target.{period === 'avg' && s.weeks < 4 ? ` Average of ${s.weeks} full ${s.weeks === 1 ? 'week' : 'weeks'} so far.` : ''}</p></section></>
}

// ---------- Load ----------
const LINES = { HRV: ['hrv', 'ms', 'var(--zone-optimal)', 'count'], Sleep: ['sleep', '', 'var(--set-drop)', 'count'], RHR: ['rhr', 'bpm', 'var(--zone-moderate)', 'count'], ACWR: ['acwr', '', 'var(--text-primary)', 'ratio'] }
// acwrAt(days ago) and ratio ({ v, t }) are the app's own load ratio, the same as on Home
export function LoadTab({ data, loadOf, acwrAt, ratio, keep }) {
  const [days, setDays] = useState(14), [line, setLine] = useState('HRV'), [sel, setSel] = useState(null)
  const rows = useMemo(() => loadDays({ workouts: data.workouts, activities: data.garminActivities, daily: data.daily, today: data.today, days: 90, loadOf }).map((r, i) => ({ ...r, acwr: acwrAt(89 - i) })), [data.workouts, data.garminActivities, data.daily, data.today, loadOf, acwrAt])
  const view = rows.slice(-days), wk = weekLoad(rows), sp = loadSplit(view), hrv = latestOf(data.daily, 'hrv_ms', data.today), sleep = latestOf(data.daily, 'sleep_score', data.today), settled = ratio.v !== null && ratio.t !== 'Building', zone = settled ? acwrZone(ratio.v) : null, L = LINES[line], got = L && view.some((r) => r[L[0]] !== null)
  const oldest = (data.garminActivities || []).reduce((a, x) => (x.activity_date < a ? x.activity_date : a), '9'), cut = (data.garminActivities || []).length >= keep && oldest > view[0].d
  const val = (r) => { const v = r[L[0]]; return v === null ? dash : line === 'ACWR' ? v.toFixed(2) : `${v}${L[1] && ' ' + L[1]}` }
  return <><Pills label="Period" opts={[[14, '14D'], [30, '30D'], [90, '90D']]} val={days} on={(v) => { setDays(v); setSel(null) }} />
    <Tiles list={[['ACWR', settled ? ratio.v.toFixed(2) : dash, zone ? <><i className="gdot" style={{ background: `var(--zone-${zone.zone})` }} />{zone.text}</> : ratio.t, zone ? `var(--zone-${zone.zone})` : undefined], ['7D load', fmt(wk.week), wk.pct === null ? 'no prior week' : `${wk.pct > 0 ? '+' : ''}${wk.pct}% vs prev 7d`], ['Recovery', hrv ? <>{hrv.v}<small> ms</small></> : dash, `Sleep ${sleep ? sleep.v : dash}`]]} />
    <section className="card"><h2>Load and recovery</h2><Pills label="Recovery line" opts={['HRV', 'Sleep', 'RHR', 'ACWR', 'Off']} val={line} on={setLine} />
      <LoadChart rows={view} line={L && ((r) => r[L[0]])} kind={L?.[3]} color={L?.[2]} band={line === 'ACWR' ? [0.8, 1.3] : null} sel={sel} onSel={setSel} label={`Training load and ${line}, last ${days} days`} tip={(r) => { const names = [...new Set(r.items.filter((x) => x.key === 'cond').map((x) => x.name))]
        return <><b>{dayText(r.d)}</b><span>Strength <b>{r.strength || dash}</b></span><span>Conditioning <b>{r.cond || dash}</b></span>{names.length > 0 && <span className="mut cutline">{names.join(', ')}</span>}{L && <span style={{ color: L[2] }}>{line} <b>{val(r)}</b></span>}</> }} />
      <div className="legend" style={{ marginTop: 10 }}><span><u style={{ background: 'var(--accent-telemetry)' }} />Strength</span><span><u style={{ background: 'var(--cat-teal)' }} />Conditioning</span>{L && <span><u style={{ background: L[2] }} />{line}</span>}</div>
      {L && !got && <p className="mut small">No {line} values in this period yet.</p>}
      <p className="mut small" style={{ margin: '10px 0 0' }}>Load is minutes x effort. For Garmin activities the effort is estimated from Training Effect or heart rate. Training that is also in your log counts once. ACWR uses your log only, like on Home.{cut ? ` This phone keeps the latest ${keep} Garmin activities, so days before ${dayText(oldest)} may miss some.` : ''}</p></section>
    <section className="card"><div className="row between"><h2>Load split</h2><span className="mut small num">Last {days} days {'\u00b7'} {fmt(sp.total)}</span></div>
      <div className="stack">{sp.total ? <>{sp.strength > 0 && <i style={{ flex: sp.strength, background: 'var(--accent-telemetry)' }} />}{sp.cond > 0 && <i style={{ flex: sp.cond, background: 'var(--cat-teal)' }} />}</> : <i style={{ flex: 1, background: 'var(--ring-track)' }} />}</div>
      <div className="legend num"><span><u style={{ background: 'var(--accent-telemetry)' }} />Strength {sp.total ? sp.share : 0}%</span><span><u style={{ background: 'var(--cat-teal)' }} />Garmin & conditioning {sp.total ? 100 - sp.share : 0}%</span></div>
      <div className="m3" style={{ marginTop: 14 }}><div><span>Avg HRV</span><b>{sp.hrv ?? dash}{sp.hrv && <small> ms</small>}</b></div><div><span>Avg sleep</span><b>{sp.sleep ?? dash}</b></div><div><span>Avg RHR</span><b>{sp.rhr ?? dash}{sp.rhr && <small> bpm</small>}</b></div></div></section></>
}
