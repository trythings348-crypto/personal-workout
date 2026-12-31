// Garmin on the app side: starts the sync on the server and formats what it stored. The Garmin key never reaches this code.
import { getLocalDateKey, shiftDay } from './schedule.js'
import { safeSet } from './storage.js'

const LS = 'wos-garmin', EVERY = 2 * 36e5, BACKOFF = 15 * 6e4
const read = () => { try { return JSON.parse(localStorage.getItem(LS)) || {} } catch { return {} } }
export const GARMIN_KEYS = ['steps', 'source', 'hrv_ms', 'hrv_status', 'resting_hr', 'sleep_score', 'sleep_minutes', 'body_battery_high', 'body_battery_low', 'stress_avg', 'garmin_synced_at']
export const KEEP = 30 // activities kept on the phone

// ---------- Sync ----------
// The daily cron counts too, so its time stamp in the data is used as well
export const lastSynced = (data) => Math.max(0, read().ok || 0, ...Object.values(data?.daily || {}).map((r) => Date.parse(r?.garmin_synced_at) || 0))
export const autoDue = (data, now = Date.now()) => now - lastSynced(data) >= EVERY && now - (read().fail || 0) >= BACKOFF
let running = null // one sync at a time
export const syncing = () => !!running
// Resolves to { ok, days, activities, text } and never throws
export function syncGarmin(o) {
  if (running) return running
  const bad = (text, detail = '') => { safeSet(LS, JSON.stringify({ ...read(), fail: Date.now() })); return { ok: false, text, detail } }
  running = (async () => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 65000)
    try {
      const r = await fetch('/api/garmin-sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...o, today: getLocalDateKey() }), signal: c.signal }), j = await r.json().catch(() => null)
      if (!j || typeof j.ok !== 'boolean') return bad(r.status === 504 ? 'The sync took too long. Try again.' : 'Garmin sync is not available at this address. Open the app from your Vercel address.')
      if (j.code === 'wait') return { ok: true, skipped: true, text: 'Synced a moment ago.' }
      if (!j.ok) return bad(j.error || 'The sync failed. Try again later.', j.urlHost ? [j.supabaseStatus ? `Supabase ${j.supabaseStatus}` : '', j.supabaseError, j.urlHost, `key: ${j.keyFormat}`].filter(Boolean).join(' \u00b7 ') : '')
      safeSet(LS, JSON.stringify({ ok: Date.parse(j.synced_at) || Date.now() }))
      if (j.skipped) return { ...j, text: 'Synced a moment ago.' }
      return { ...j, text: `Synced ${j.days} day${j.days === 1 ? '' : 's'} \u00b7 ${j.activities === null ? 'activities not available' : `${j.activities} ${j.activities === 1 ? 'activity' : 'activities'}`}${j.limited ? '. Garmin limited the rest, try again later.' : ''}` }
    } catch { return bad(navigator.onLine === false ? 'You are offline.' : 'No answer from the server. Try again.') } finally { clearTimeout(t) }
  })().finally(() => { running = null })
  return running
}

// ---------- Data ----------
const given = (v) => v !== null && v !== undefined
export const mergeDaily = (daily, rows) => { const out = { ...daily }; (rows || []).forEach((r) => { out[r.date] = { ...(out[r.date] || {}), date: r.date, ...Object.fromEntries(GARMIN_KEYS.filter((k) => given(r[k])).map((k) => [k, r[k]])) } }); return out }
const order = (a, b) => String(b.start_time_local || b.activity_date).localeCompare(String(a.start_time_local || a.activity_date))
export const validActivity = (a) => !!a && typeof a === 'object' && !!a.garmin_activity_id && /^\d{4}-\d\d-\d\d$/.test(a.activity_date || '')
export const mergeActivities = (have, fresh) => [...new Map([...(have || []), ...(fresh || [])].filter(validActivity).map((a) => [String(a.garmin_activity_id), a])).values()].sort(order).slice(0, KEEP)
// Garmin's own step count wins, also when another source wrote to the same day later
export const slimDay = ({ garmin_raw: raw, ...r }) => (Number.isFinite(raw?.summary?.totalSteps) ? { ...r, steps: raw.summary.totalSteps, source: 'garmin' } : r)

// ---------- Text ----------
const TYPES = [['swim', /swim/], ['strength', /strength|weight|gym/], ['bike', /cycl|bik|spin/], ['run', /run|track|treadmill/], ['walk', /walk|hik|stair/], ['stretch', /yoga|pilates|stretch|mobility/], ['breathing', /breath|meditat/]]
export const typeIcon = (t) => (TYPES.find(([, re]) => re.test(String(t || '')))?.[0]) || 'pulse'
export const typeLabel = (t) => { const s = String(t || 'other').replace(/_v\d+$/, '').replace(/_/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1) }
export const dayName = (key, today = getLocalDateKey()) => (key === today ? 'Today' : key === shiftDay(today, -1) ? 'Yesterday' : new Date(key + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))
export const clockOf = (a) => String(a.start_time_local || '').slice(11, 16) // Garmin already gives the local time of the activity
export const lengthText = (secs) => { const m = Math.round((secs || 0) / 60), h = Math.floor(m / 60); return !secs ? '\u2014' : secs < 60 ? `${Math.round(secs)}s` : h ? `${h}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m` }
export const distText = (m) => { const x = Number(m); return !(x > 0) ? '' : x < 1000 ? `${Math.round(x)} m` : `${(x / 1000).toFixed(x < 1e5 ? 1 : 0)} km` }
export const agoText = (t, now = Date.now()) => { const m = Math.floor((now - t) / 6e4); return !t ? 'Never' : m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago` }
export const hrvLook = (s) => { const k = String(s || '').toUpperCase(); return !k ? null : { text: k.charAt(0) + k.slice(1).toLowerCase(), zone: k === 'BALANCED' ? 'optimal' : k === 'UNBALANCED' ? 'moderate' : ['LOW', 'POOR'].includes(k) ? 'peak' : '' } }
// Reasons to take it easier today. Only ever shown as advice.
export const recoveryNotes = (d) => [['LOW', 'POOR'].includes(String(d?.hrv_status || '').toUpperCase()) && `HRV ${String(d.hrv_status).toLowerCase()}`, given(d?.sleep_score) && d.sleep_score > 0 && d.sleep_score < 65 && `Sleep score ${d.sleep_score}`].filter(Boolean)
