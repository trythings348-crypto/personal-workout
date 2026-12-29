import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { Ico } from './icons.jsx'
import { agoText, clockOf, dayName, distText, hrvLook, lengthText, typeIcon, typeLabel } from '../lib/garmin.js'
import { getLocalDateKey } from '../lib/schedule.js'

const has = (v) => v !== null && v !== undefined && v !== '', dash = '\u2014'
const Dot = ({ look }) => <i className="gdot" style={{ background: look.zone ? `var(--zone-${look.zone})` : 'var(--text-secondary)' }} />
// g: { last, busy, run(), note } from App. One place starts every sync, so all buttons show the same state.
const SyncNow = ({ g, label = 'Sync Garmin Now', className = 'addx' }) => <button className={className} disabled={g.busy || !g.run} onClick={g.run}>{g.busy ? 'Syncing...' : label}</button>
const Note = ({ g, left }) => g.note ? <div className={'small gnote' + (left ? '' : ' center')} role={g.note.ok ? 'status' : 'alert'}><p className={g.note.ok ? 'mut' : 'red'}>{g.note.text}</p>{g.note.detail && <p className="mut">{g.note.detail}</p>}</div> : null

export function TelemetryStrip({ day, target, onOpen }) {
  const look = hrvLook(day.hrv_status), st = Number(day.steps) || 0
  const tile = (label, value, unit, sub) => <span className="gt"><span className="lb">{label}</span><b className={has(value) ? '' : 'mut'}>{has(value) ? value : dash}{has(value) && unit && <small>{unit}</small>}</b><em>{sub}</em></span>
  return <button className="gstrip" aria-label="Today's telemetry" onClick={onOpen}>
    {tile('Steps', st ? st.toLocaleString('en') : null, '', <span className="gbar"><i style={{ width: Math.min(100, st / target * 100) + '%' }} /></span>)}
    {tile('HRV', day.hrv_ms, ' ms', look && <><Dot look={look} />{look.text}</>)}
    {tile('Sleep', day.sleep_minutes ? lengthText(day.sleep_minutes * 60) : null, '', has(day.sleep_score) && <span className="gscore">{day.sleep_score}</span>)}
    {tile('RHR', day.resting_hr, ' bpm', null)}</button>
}

export function TelemetrySheet({ day, target, g, onClose, children }) {
  const look = hrvLook(day.hrv_status), row = (l, v) => <div className="row between pr-row" key={l}><span>{l}</span><b className={'num' + (has(v) ? '' : ' mut')}>{has(v) ? v : dash}</b></div>, u = (v, unit) => (has(v) ? `${v} ${unit}` : null)
  return <Sheet title="Today's Telemetry" onClose={onClose}>
    {row('Steps', has(day.steps) ? `${Number(day.steps).toLocaleString('en')} of ${target.toLocaleString('en')}` : null)}
    {row('HRV', has(day.hrv_ms) || look ? <>{look && <Dot look={look} />}{[u(day.hrv_ms, 'ms'), look?.text].filter(Boolean).join(' \u00b7 ')}</> : null)}
    {row('Sleep', has(day.sleep_minutes) ? lengthText(day.sleep_minutes * 60) : null)}{row('Sleep score', day.sleep_score)}{row('Resting heart rate', u(day.resting_hr, 'bpm'))}
    {row('Body Battery', has(day.body_battery_high) || has(day.body_battery_low) ? `High ${day.body_battery_high ?? dash} \u00b7 Low ${day.body_battery_low ?? dash}` : null)}{row('Stress average', day.stress_avg)}
    <p className="mut small" style={{ margin: '14px 0 10px' }}>Last synced: {agoText(g.last)}</p><SyncNow g={g} /><Note g={g} />{children}</Sheet>
}

const Row = ({ a, onClick, date }) => <button className="garow" onClick={onClick}><span className="gicon"><Ico n={typeIcon(a.activity_type)} s={20} /></span>
  <span className="grow"><b>{a.name || typeLabel(a.activity_type)}</b><small>{[date && dayName(a.activity_date), clockOf(a), typeLabel(a.activity_type)].filter(Boolean).join(' \u00b7 ')}</small></span>
  <span className="gend num"><b>{lengthText(a.duration_sec)}</b><small>{[distText(a.distance_m), a.avg_hr && a.avg_hr + ' bpm'].filter(Boolean).join(' \u00b7 ')}</small></span></button>

function GarminActivitySheet({ a, onClose }) {
  const te = (v) => (has(v) ? Number(v).toFixed(1) : dash), row = (l, v) => v ? <div className="row between pr-row" key={l}><span>{l}</span><b className="num" style={{ textAlign: 'right' }}>{v}</b></div> : null
  return <Sheet title={a.name || typeLabel(a.activity_type)} over onClose={onClose}>
    {row('Date & Time', [new Date(a.activity_date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), clockOf(a)].filter(Boolean).join(', '))}{row('Type', typeLabel(a.activity_type))}{row('Duration', lengthText(a.duration_sec))}
    {row('Avg / Max HR', (a.avg_hr || a.max_hr) && `${a.avg_hr || dash} / ${a.max_hr || dash} bpm`)}{row('Distance', distText(a.distance_m))}{row('Calories', a.calories > 0 && `${Number(a.calories).toLocaleString('en')} kcal`)}{row('Aerobic / Anaerobic TE', (has(a.aerobic_te) || has(a.anaerobic_te)) && `${te(a.aerobic_te)} / ${te(a.anaerobic_te)}`)}
    <p className="mut small center" style={{ marginTop: 16 }}>Synced from Garmin · Not linked to plan yet</p></Sheet>
}

export function GarminActivities({ list, g }) {
  const [all, setAll] = useState(false), [open, setOpen] = useState(null), today = getLocalDateKey(), days = [...new Set(list.map((a) => a.activity_date))]
  return <section className="card gcard"><div className="row between"><h2>Garmin Activities</h2>{list.length > 0 && <span className="row planact"><span className="mut small num">{g.busy ? 'Syncing...' : `${list.length} · ${agoText(g.last)}`}</span>{list.length > 3 && <button className="slim" aria-label="All Garmin activities" onClick={() => setAll(true)}>All</button>}</span>}</div>
    {!list.length ? <><div className="row between gempty"><span className="mut">No Garmin activities synced yet</span><SyncNow g={g} label="Sync Now" className="slim" /></div>{g.note && !g.note.ok && <Note g={g} left />}</> : list.slice(0, 3).map((a) => <Row key={a.garmin_activity_id} a={a} date onClick={() => setOpen(a)} />)}
    {all && <Sheet title="Garmin Activities" action={<SyncNow g={g} label="Sync" className="slim" />} onClose={() => setAll(false)}><Note g={g} />{days.map((d) => <div key={d}><h3 className="grp">{dayName(d, today)}</h3>{list.filter((a) => a.activity_date === d).map((a) => <Row key={a.garmin_activity_id} a={a} onClick={() => setOpen(a)} />)}</div>)}</Sheet>}
    {open && <GarminActivitySheet a={open} onClose={() => setOpen(null)} />}</section>
}

export function GarminSettings({ g, auto, setAuto, cloud }) {
  return <section className="card"><div className="row between"><h2 style={{ margin: 0 }}>Garmin Connect</h2><span className={'status ' + (g.last ? 'opt' : '')}><i />{g.last ? 'Synced' : 'Not synced yet'}</span></div>
    <p className="mut small" style={{ marginTop: 8 }}>{!cloud ? 'Connect Supabase first. Garmin data is stored there.' : g.last ? `Last synced: ${agoText(g.last)}` : 'Steps, HRV, sleep, heart rate and activities. Your Garmin key stays in Vercel.'}</p>
    <SyncNow g={cloud ? g : { ...g, busy: false, run: undefined }} /><Note g={g} />
    <button className="switch" role="switch" aria-checked={auto} onClick={() => setAuto(!auto)}><span>Auto-Sync on Open (every 2h)<small>Refreshes quietly when you open the app.</small></span><i /></button></section>
}
