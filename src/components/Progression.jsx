import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { Ico } from './icons.jsx'
import NumericInput from './NumericInput.jsx'
import { parseDecimal } from '../lib/number.js'
import { MODES, MODE_TAGS, modeOf } from '../utils/progression.js'
import { isBodyLift } from '../lib/progressionEngine.js'

const NOTES = { standard: 'The workout as planned.', low_energy: 'One set less on exercises with 3 or more sets. Same weights, stop about 2 reps before failure.', time_crunched: 'About 35 minutes. Main lifts up to 3 sets, accessories 2 sets with 90s rest. Exercises after the fourth become optional.', deload: '85% of the weight and one set less on exercises with 3 or more sets.' }
const day = (d) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// Small badge on sessions that were changed for a day. Standard sessions show nothing.
export const ModeTag = ({ w }) => { const t = MODE_TAGS[modeOf(w)]; return t ? <span className="modetag">{t}</span> : null }

export function ModePicker({ mode, onPick, tips = [] }) {
  return <><div className="modes" role="radiogroup" aria-label="Session mode">{Object.entries(MODES).map(([k, l]) => <button key={k} role="radio" aria-checked={mode === k} className={'chip' + (mode === k ? ' on' : '')} onClick={() => onPick(k)}>{l}</button>)}</div>
    {tips.length > 0 && <p className="mut small num">{tips.join(', ')} — Low Energy or Deload recommended</p>}<p className="mut small modenote">{NOTES[mode]}</p></>
}
export function StartSheet({ t, tips, onStart, onClose }) {
  const [mode, setMode] = useState('standard')
  return <Sheet title={'Start ' + t.name} onClose={onClose}><ModePicker mode={mode} onPick={setMode} tips={tips} /><button className="addx" onClick={() => onStart(mode)}>Start</button></Sheet>
}

// Target of the exercise plus the advice that belongs to it
export const Target = ({ t }) => <><span className={'tgt num ' + t.type}>{t.label}</span>{t.badge && <span className="advice" title={t.reasons.join(', ')}>{t.badge}</span>}</>

export function ProgressionRuleSheet({ name, pref, onSave, onClose, over, bw, scope }) {
  const [f, setF] = useState({ enabled: pref.enabled, min: String(pref.repRangeMin), max: String(pref.repRangeMax), inc: String(pref.incrementKg), win: pref.plateauWindow, bw: pref.loadMode === 'bw_plus' }), up = (p) => setF({ ...f, ...p })
  const min = Math.floor(parseDecimal(f.min)), max = Math.floor(parseDecimal(f.max)), inc = parseDecimal(f.inc, -1), err = min < 1 || max < 1 ? 'Enter both ends of the rep range.' : min > max ? 'The lower number must come first.' : inc < 0 ? 'Enter a step, or choose Reps only.' : ''
  const field = (k, l) => <label className="f"><span>{l}</span><NumericInput decimal={k === 'inc'} max={100} value={f[k]} onChange={(v) => up({ [k]: v })} /></label>
  return <Sheet title="Progression rule" onClose={onClose} over={over}><p className="mut">{name}</p>{scope && <p className="mut small">{scope}</p>}
    <button className="switch" role="switch" aria-checked={f.enabled} onClick={() => up({ enabled: !f.enabled })}><span>Suggest next target<small>Also checks for stalled progress.</small></span><i /></button>
    {f.enabled && <><div className="grid" style={{ marginTop: 10 }}>{field('min', 'Reps from')}{field('max', 'Reps to')}</div>
      <p className="mut small">Step (kg)</p><div className="chips tight">{[['1.25', '1.25'], ['2.5', '2.5'], ['5', '5'], ['0', '0 / Reps']].map(([v, l]) => <button key={v} className={'chip' + (inc === Number(v) ? ' on' : '')} aria-pressed={inc === Number(v)} onClick={() => up({ inc: v })}>{l}</button>)}</div>{field('inc', 'Other step (kg)')}
      <p className="mut small">Stalled after this many sessions without progress</p><div className="seg">{[3, 4, 5].map((v) => <button key={v} className={f.win === v ? 'on' : ''} aria-pressed={f.win === v} onClick={() => up({ win: v })}>{v}</button>)}</div>
      <p className="mut small">{inc > 0 ? `When every working set reaches ${max || '-'} reps, the next target is ${inc} kg more for ${min || '-'} reps. Until then, one more rep.` : 'The target is always one more rep.'}</p></>}
    {bw !== undefined && <><button className="switch" role="switch" aria-checked={f.bw} onClick={() => up({ bw: !f.bw })}><span>BW + Load<small>{bw > 0 ? `Adds your body weight (${bw} kg) to e1RM and records. You still enter only the added weight.` : 'Adds your body weight to e1RM and records. Enter it under Stats, Load first.'}</small></span><i /></button>
      {!f.bw && isBodyLift(name) && <p className="small amber">This lift usually moves your body weight too. Turn on BW + Load for a realistic e1RM.</p>}</>}
    {f.enabled && err && <p className="small red" role="alert">{err}</p>}
    <button className="addx" disabled={f.enabled && !!err} onClick={() => { onSave({ enabled: f.enabled, ...(err ? {} : { repRangeMin: min, repRangeMax: max, incrementKg: inc, plateauWindow: f.win }), ...(bw !== undefined && f.bw !== (pref.loadMode === 'bw_plus') ? { loadMode: f.bw ? 'bw_plus' : 'external' } : {}) }); onClose() }}>Save rule</button></Sheet>
}

export function PlateauSheet({ name, info, onSwap, onRule, onDismiss, onClose, over }) {
  const d = info.deltaE1RM
  return <Sheet title="Stalled progress" onClose={onClose} over={over}><p className="mut">{name}</p>
    <div className="ptab num"><span>Date</span><span>Top set</span><span>e1RM</span><span>Reps</span>{info.recentSessions.map((r, i) => [<b key={i + 'd'}>{day(r.date)}</b>, <b key={i + 't'}>{r.topSetLabel}</b>, <b key={i + 'e'}>{r.e1RM ? Math.round(r.e1RM * 10) / 10 : '\u2014'}</b>, <b key={i + 'r'}>{r.workingReps}</b>])}</div>
    <p className="small">{info.bestE1RM ? `Estimated 1RM changed by ${d > 0 ? '+' : ''}${Math.round(d * 10) / 10} kg` : 'Reps did not rise'} over the last {info.exposures} standard sessions, and reps at similar weight did not go up.</p>
    {onSwap && <button className="dk" onClick={onSwap}>Swap Exercise</button>}<button className="dk wide2" onClick={onRule}>Adjust Rep Range</button><button className="dk wide2" onClick={onDismiss}>Dismiss</button><p className="mut small" style={{ marginTop: 10 }}>Dismiss starts the count again from your next session.</p></Sheet>
}
export const StalledBadge = ({ info, onClick }) => <button className="stalled" aria-label={`Stalled for ${info.exposures} sessions, show details`} onClick={onClick}><i>STALLED · {info.exposures}x</i></button>
export const ModeTitle = ({ title, mode, locked, onClick }) => <button className="modettl" disabled={locked} aria-label={`Session mode: ${MODES[mode]}${locked ? ', locked' : ''}`} onClick={onClick}><b>{title}</b><span className={mode === 'standard' ? '' : 'alt'}>{MODES[mode]}{!locked && <Ico n="down" s={14} />}</span></button>
