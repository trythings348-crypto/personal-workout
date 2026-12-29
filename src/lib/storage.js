// Every important write to this phone goes through safeSet. A failed write is remembered and shown, never ignored.
const failed = new Map(), subs = new Set() // key -> 'full' | 'blocked'
export const isQuotaError = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014)
export const storageState = () => ({ failing: failed.size > 0, full: [...failed.values()].includes('full'), keys: [...failed.keys()] })
export const onStorage = (fn) => { subs.add(fn); return () => subs.delete(fn) }
const tell = () => { const s = storageState(); queueMicrotask(() => subs.forEach((f) => f(s))) } // later, so a write during rendering stays legal
// Returns true only when the value is really on the phone
export const safeSet = (key, value) => {
  try { localStorage.setItem(key, value); if (failed.delete(key)) tell(); return true }
  catch (e) { const why = isQuotaError(e) ? 'full' : 'blocked'; if (failed.get(key) !== why) { failed.set(key, why); tell() } return false } }

// Approximate size by key, largest first. Browsers store two bytes per character; Safari allows about 5 MB per app.
export const LIMIT_MB = 5
const mb = (chars) => Math.round(chars * 2 / 1048576 * 100) / 100
export const footprint = () => {
  try {
    const keys = Object.keys(localStorage).map((key) => ({ key, mb: mb(key.length + (localStorage.getItem(key) || '').length) })).sort((a, b) => b.mb - a.mb)
    let parts = []; try { parts = Object.entries(JSON.parse(localStorage.getItem('workout-os-v1')) || {}).map(([key, v]) => ({ key, mb: mb(JSON.stringify(v)?.length || 0) })).filter((x) => x.mb >= 0.1).sort((a, b) => b.mb - a.mb) } catch { /* unreadable */ }
    return { total: Math.round(keys.reduce((a, x) => a + x.mb, 0) * 100) / 100, keys, parts }
  } catch { return { total: 0, keys: [], parts: [] } } }
