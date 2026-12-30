import { useEffect, useState } from 'react'
import { parseDecimal } from '../lib/number.js'

const STEPS = { kg: [-5, -2.5, 2.5, 5], reps: [-1, 1], sec: [-15, -5, 5, 15] }
// Writes through the input itself, so React sees a normal edit
const setValue = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }

// Quick adjust bar above the keyboard while a set field is focused (inputs opt in with data-step)
export default function StepperBar({ rest, clock }) {
  const [el, setEl] = useState(null)
  useEffect(() => {
    let t; const on = (e) => { clearTimeout(t); setEl(e.target?.dataset?.step ? e.target : null) }, off = () => { t = setTimeout(() => setEl(null), 60) }
    document.addEventListener('focusin', on); document.addEventListener('focusout', off)
    return () => { clearTimeout(t); document.removeEventListener('focusin', on); document.removeEventListener('focusout', off) }
  }, [])
  useEffect(() => { document.body.classList.toggle('stepping', !!el); return () => document.body.classList.remove('stepping') }, [el])
  if (!el) return null
  const kind = el.dataset.step, bump = (d) => { const now = parseDecimal(el.value !== '' ? el.value : el.placeholder); setValue(el, String(Math.max(0, Math.round((now + d) * 100) / 100))) }
  const hold = (e) => e.preventDefault() // keep the field focused, so the keyboard stays open
  return <div className="step" role="toolbar" aria-label="Quick adjust" onPointerDown={hold} onMouseDown={hold}>
    {rest.left > 0 && <b>{clock(rest.left)}</b>}
    {STEPS[kind].map((d) => <button key={d} onClick={() => bump(d)}>{d > 0 ? '+' : '\u2212'}{Math.abs(d)}</button>)}
    <button className="pri" onClick={() => el.blur()}>Done</button></div>
}
