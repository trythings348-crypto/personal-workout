import { useRef, useState } from 'react'
import { cleanTyped, dotted, toNumber } from '../lib/number.js'

// The one number field of the app. While it has focus it shows exactly what was typed ("62," or empty), and the app already gets the clean value.
//   onChange(text)      on every keystroke: '' or a valid number as text, inside min and max. A Save button works while the keyboard is still open.
//   onCommit(number)    on Done, Enter or leaving the field: the number, or null when empty
// Text is never selected by code, so iOS does not open its Cut / Copy / Paste menu.
export default function NumericInput({ value, onChange, onCommit, decimal = true, min = 0, max = 999999, suffix, clearZeroOnFocus = true, enterKeyHint = 'done', inputRef, className = '', onFocus, onBlur, ...rest }) {
  const now = String(value ?? ''), [d, setD] = useState(null), at = useRef(0) // d: { text, sent } while focused
  const toEnd = (el) => { try { if (document.activeElement === el && el.selectionStart === el.selectionEnd) el.setSelectionRange(el.value.length, el.value.length) } catch { /* not supported */ } }
  const shown = d && d.sent === now ? d.text : dotted(now) // a value changed from outside (a stepper, an accepted hint) replaces the draft
  const type = (e) => { const text = cleanTyped(e.target.value, decimal), x = toNumber(text, { decimal, min, max }), sent = x === null ? '' : String(x); setD({ text, sent }); if (sent !== now) onChange?.(sent) }
  const field = <input {...rest} ref={inputRef} type="text" inputMode={decimal ? 'decimal' : 'numeric'} pattern={decimal ? '[0-9.,]*' : '[0-9]*'} dir="ltr" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint={enterKeyHint}
    className={(className + (suffix ? ' sfx' : '')).trim() || undefined} value={shown} onChange={type}
    onFocus={(e) => { const el = e.target; setD({ text: clearZeroOnFocus && now !== '' && Number(dotted(now)) === 0 ? '' : dotted(now), sent: now }); at.current = Date.now(); requestAnimationFrame(() => toEnd(el)); onFocus?.(e) }}
    onClick={(e) => { if (Date.now() - at.current < 400) toEnd(e.target) }} // the first tap puts the cursor at the end, later taps place it freely
    onBlur={(e) => { setD(null); onCommit?.(toNumber(now, { decimal, min, max })); onBlur?.(e) }}
    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } }} />
  return suffix ? <span className="numf">{field}<i aria-hidden="true">{suffix}</i></span> : field
}
