// The one way the app reads numbers people type. "62,5" and "62.5" are both 62.5. Empty or invalid input gives the fallback, never NaN.
// With both separators the last one is the decimal: "1,234.5" and "1.234,5" are 1234.5. A lone comma is always a decimal comma.
export const dotted = (v) => { const s = String(v ?? '').replace(/[\s\u00a0\u202f]/g, ''), c = s.lastIndexOf(','), d = s.lastIndexOf('.')
  if (c < 0) return s
  if (d >= 0) return c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  return s.indexOf(',') === c ? s.replace(',', '.') : s.replace(/,/g, '') }
export const parseDecimal = (v, fallback = 0) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback
  if (v === null || v === undefined || v === '') return fallback
  const m = /^[+-]?(\d+\.?\d*|\.\d+)/.exec(dotted(v)), x = m ? Number(m[0]) : NaN // text after the number is ignored: "20 min" is 20
  return Number.isFinite(x) ? x : fallback }
// For text fields while typing: decimals keep a dot, whole-number fields (reps, steps) keep digits only
export const digits = (v) => String(v ?? '').replace(/\D/g, '')
export const typedReps = (v) => /^\s*\d*/.exec(String(v ?? ''))[0].trim()
