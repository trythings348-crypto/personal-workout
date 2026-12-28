import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { Box, Ico } from './icons.jsx'
import { ModeTag } from './Progression.jsx'
import { daysText } from '../lib/schedule.js'

// The planned and finished workouts of one day. Status comes from lib/schedule.js, so there is nothing to tick by hand.
export function PlanRows({ plan, sub, sum, onStart, onView, onRestore, running }) {
  const first = plan.items.find((i) => i.status === 'todo')
  const done = (w, title, tag, instead) => <button className="gitem done planrow" key={w.id} aria-label={`${title}, completed. View workout`} onClick={() => onView(w)}><Box round on s={14} /><span className="grow"><b>{title}</b><ModeTag w={w} /><small className="num">{[sum(w), instead && 'Instead of ' + instead, tag].filter(Boolean).join(' · ')}</small></span><Ico n="right" s={18} /></button>
  return <>{plan.items.map((i) => i.status === 'done' ? done(i.workout, i.title, '', i.instead)
    : <div className={'planrow row' + (i.status === 'skipped' ? ' off' : '')} key={i.key}><Box round s={14} /><span className="grow"><b>{i.title}</b><small>{i.status === 'skipped' ? 'Skipped today' : [i.instead && 'Instead of ' + i.instead, i.template ? sub(i.template) : i.session_type, i.source === 'added' && 'Added today'].filter(Boolean).join(' · ')}</small></span>
      {i.status === 'skipped' ? onRestore && <button className="slim" onClick={() => onRestore(i)}>Restore</button> : onStart && <button className={'btn' + (i === first ? ' pri' : '')} aria-label={(running && running === i.templateId ? 'Resume ' : 'Start ') + i.title} onClick={() => onStart(i)}>{running && running === i.templateId ? 'Resume' : 'Start'}</button>}</div>)}
    {plan.extra.map((w) => done(w, w.title || w.session_type, 'Extra'))}</>
}

const Pick = ({ list, onPick }) => list.map((t) => <button className="gitem planrow" key={t.id} onClick={() => onPick(t)}><span className="grow"><b>{t.name}</b><small>{daysText(t.days)}</small></span><Ico n="right" s={18} /></button>)

function ChangeSheet({ plan, templates, api, onClose }) {
  const [step, setStep] = useState('menu'), [from, setFrom] = useState(null), todo = plan.items.filter((i) => i.status === 'todo'), taken = new Set(plan.items.map((i) => i.templateId)), free = templates.filter((t) => !taken.has(t.id)), extra = templates.filter((t) => !todo.some((i) => i.templateId === t.id))
  const go = (fn) => () => { onClose(); fn() }, opt = (title, note, fn, off) => <button className="gitem planrow" disabled={off} onClick={fn}><span className="grow"><b>{title}</b><small>{note}</small></span><Ico n="right" s={18} /></button>
  const back = <button className="ghostbtn" onClick={() => setStep('menu')}>Back</button>, none = <p className="mut small">No other templates. Create one in Workout.</p>
  if (step === 'swap') return <Sheet title={from ? 'Replace ' + from.title : 'Which workout?'} onClose={onClose}>{from ? <><p className="mut small">For today only. Your weekly schedule stays the same.</p>{free.length ? <Pick list={free} onPick={(t) => go(() => api.swap(from, t))()} /> : none}</>
    : todo.map((i) => <button className="gitem planrow" key={i.key} onClick={() => setFrom(i)}><span className="grow"><b>{i.title}</b></span><Ico n="right" s={18} /></button>)}{back}</Sheet>
  if (step === 'add') return <Sheet title="Add extra workout" onClose={onClose}>{opt('Empty strength session', 'Add exercises as you go', go(api.empty))}{extra.length ? <Pick list={extra} onPick={(t) => go(() => api.add(t))()} /> : none}{back}</Sheet>
  if (step === 'skip') return <Sheet title="Skip today" onClose={onClose}><p className="mut small">For today only. You can restore it on Home.</p><button className="addx" onClick={go(() => api.skip(todo))}>Rest day: skip all</button>{todo.map((i) => <button className="dk wide2" key={i.key} onClick={go(() => api.skip([i]))}>Skip {i.title}</button>)}{back}</Sheet>
  return <Sheet title="Change today" onClose={onClose}>
    {opt("Swap today's workout", todo.length ? 'Pick another template for today only' : 'Nothing left to swap today', () => { setFrom(todo.length === 1 ? todo[0] : null); setStep('swap') }, !todo.length)}
    {opt('Add extra workout', 'Any template, or an empty session', () => setStep('add'))}
    {opt('Quick log', 'Boxing, swimming, sprints, plyo or recovery', go(api.quick))}
    {opt('Rest today', todo.length ? 'Skip what is planned, for today only' : 'Nothing left to skip today', () => (todo.length > 1 ? setStep('skip') : go(() => api.skip(todo))()), !todo.length)}
    {plan.changed && <button className="dk" style={{ marginTop: 14 }} onClick={go(api.reset)}>Undo today's changes</button>}</Sheet>
}

export default function TodayPlan({ plan, templates, sub, sum, api, running, children }) {
  const [open, setOpen] = useState(false)
  return <section className="card plan"><div className="row between"><h2>Today's Plan</h2><span className="row planact">{plan.total > 0 && <span className="mut small num">{plan.done} / {plan.total}</span>}<button className="slim" onClick={() => setOpen(true)}>+ Add / Change</button></span></div>
    <PlanRows plan={plan} sub={sub} sum={sum} running={running} onStart={api.start} onView={api.view} onRestore={api.restore} />
    {plan.rest && !plan.items.length && <div className="restday"><b>Rest day</b><p className="mut small">{templates.length ? 'No workout is scheduled today.' : 'Create a template in Workout and give it weekdays to plan your week.'}</p></div>}
    {plan.note && <p className="note small">Gear: {plan.note}</p>}
    {children}
    {open && <ChangeSheet plan={plan} templates={templates} api={api} onClose={() => setOpen(false)} />}</section>
}
