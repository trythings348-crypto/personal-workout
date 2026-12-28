import { useRef, useState } from 'react'
import Sheet from './Sheet.jsx'
import NumericInput from './NumericInput.jsx'
import { Ico } from './icons.jsx'
import { durationText, parseDecimal } from '../lib/number.js'

const UNITS = { min: { step: 5, min: 1, max: 600, picks: [30, 45, 60, 75, 90], name: 'Minutes' }, s: { step: 15, min: 0, max: 600, picks: [], name: 'Seconds' } }

// A length of time as one whole number, with steppers and quick picks. value and onChange use the unit shown: minutes or seconds. Empty is ''.
export function DurationEditor({ value, onChange, unit = 'min', picks, label }) {
  const u = UNITS[unit], cur = Math.round(parseDecimal(value)), set = (v) => onChange(String(Math.min(u.max, Math.max(u.min, v))))
  return <div className="dur"><div className="durrow"><button className="btn" aria-label={`${u.step} ${u.name.toLowerCase()} less`} disabled={cur <= u.min} onClick={() => set(cur - u.step)}>{'\u2212'}{u.step}</button>
    <NumericInput decimal={false} min={u.min} max={u.max} maxLength={3} suffix={unit} placeholder="0" aria-label={label || u.name} value={value} onChange={onChange} />
    <button className="btn" aria-label={`${u.step} ${u.name.toLowerCase()} more`} disabled={cur >= u.max} onClick={() => set(cur + u.step)}>+{u.step}</button></div>
    {(picks || u.picks).length > 0 && <div className="durpicks">{(picks || u.picks).map((v) => <button key={v} className={'chip' + (cur === v ? ' on' : '')} aria-pressed={cur === v} onClick={() => set(v)}>{v}m</button>)}</div>}</div>
}

// Shows a duration as text. A tap opens the editor. Seconds in and out. The exact seconds stay as they are until something is changed.
export default function DurationInput({ secs, onChange, label = 'Duration', hero, optional, picks }) {
  const [draft, setDraft] = useState(null), before = useRef(0), open = draft !== null, text = secs > 0 ? durationText(secs) : 'Not set'
  const edit = (v) => { setDraft(v); if (v !== '') onChange(Number(v) * 60); else onChange(optional ? 0 : before.current) } // clearing "55" passes through "5", so an emptied field goes back to the start value
  const show = () => { before.current = secs; setDraft(secs > 0 ? String(Math.max(1, Math.round(secs / 60))) : '') }
  return <>{hero ? <button className="durhero" aria-label={`${label}: ${text}. Edit`} onClick={show}><b>{text}</b><span>{label}<Ico n="edit" s={14} /></span></button>
    : <div className="f"><span>{label}</span><button className={'durbox' + (secs > 0 ? '' : ' mut')} aria-label={`${label}: ${text}. Edit`} onClick={show}>{text}<Ico n="edit" s={16} /></button></div>}
    {open && <Sheet title={label} over onClose={() => setDraft(null)}><DurationEditor value={draft} onChange={edit} picks={picks} label={label + ', minutes'} />
      <p className="mut small center num" style={{ minHeight: 20 }}>{Number(draft) >= 60 ? durationText(Number(draft) * 60) : draft === '' && !optional && secs > 0 ? `Empty. ${text} is kept.` : ''}</p>
      <button className="addx" onClick={() => setDraft(null)}>Done</button>{optional && secs > 0 && <button className="dk wide2" onClick={() => { onChange(0); setDraft(null) }}>Clear</button>}</Sheet>}</>
}

// Pace as minutes and seconds in two boxes, stored as "4:50"
export function PaceInput({ value, onChange, label }) {
  const m = /^\D*(\d{1,2})(?:\s*[:.,]\s*(\d{1,2}))?/.exec(String(value || '')), a = m?.[1] ?? '', b = m?.[2] ?? '', next = useRef(null)
  const [draft, setDraft] = useState(null), mm = draft?.a ?? a, ss = draft?.b ?? b, put = (x, y) => { setDraft({ a: x, b: y }); onChange(x === '' && y === '' ? '' : `${x || 0}:${String(y || 0).padStart(2, '0')}`) }
  return <div className="pace" role="group" aria-label={label}><NumericInput decimal={false} max={59} maxLength={2} clearZeroOnFocus={false} placeholder="min" aria-label={label + ', minutes'} value={mm} onChange={(v) => { put(v, ss); if (v.length === 2) next.current?.focus() }} /><b>:</b>
    <NumericInput decimal={false} max={59} maxLength={2} inputRef={next} placeholder="sec" aria-label={label + ', seconds'} value={ss} onChange={(v) => put(mm, v)} onBlur={() => setDraft(null)} /></div>
}
