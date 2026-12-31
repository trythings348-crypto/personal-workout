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
// What stays in a number field while typing: digits, and for decimals one "." or ",". A leading zero goes away as soon as another digit follows.
export const cleanTyped = (raw, decimal = true) => { const s = String(raw ?? '').replace(/[^\d.,]/g, '').replace(/^0+(?=\d)/, '')
  if (!decimal && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) return s.replace(/\D/g, '') // "8,450" steps is 8450. "10.5" reps becomes 10 when the field is left
  if (/^[1-9]\d{0,2}(,\d{3})+\.\d*$|^[1-9]\d{0,2}(\.\d{3})+,\d*$/.test(s)) return dotted(s) // a pasted "1,234.5" is 1234.5
  const k = s.search(/[.,]/); return k < 0 ? s : s.slice(0, k + 1) + s.slice(k + 1).replace(/[.,]/g, '') } // a second separator is ignored
// Typed text to a number inside min and max, or null when there is nothing to read
export const toNumber = (text, { decimal = true, min = 0, max = 999999 } = {}) => { const x = parseDecimal(text, null); return x === null ? null : Math.min(max, Math.max(min, decimal ? Math.round(x * 1000) / 1000 : Math.floor(x))) }
// 2400 is "40 min", 4500 is "1h 15m"
export const durationText = (secs) => { const s = Math.max(0, parseDecimal(secs)); if (s > 0 && s < 60) return '< 1 min'; const m = Math.round(s / 60), h = Math.floor(m / 60); return !h ? `${m} min` : m % 60 ? `${h}h ${m % 60}m` : `${h}h` }
