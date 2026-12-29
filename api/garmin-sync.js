// Vercel function: copies Garmin Connect data into Supabase. Keys are read from the server environment only and never sent to the app.
//   GET   daily cron from vercel.json        POST  { days, activityLimit, today } from the app
// It writes daily_metrics and garmin_activities. It never touches workouts, templates or plans.
import { isValidSupabaseUrl, normalizeSupabaseUrl, restUrl } from '../src/lib/supabaseUrl.js'

const GARMIN = 'https://personal.connectapi.garmin.com', TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token'
const COOLDOWN = 60000, BUDGET = 40000 // at most one run a minute; no new Garmin requests after 40 seconds

class Fail extends Error { constructor(code, message, status = 502, info = null) { super(message); this.code = code; this.status = status; this.info = info } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const timed = async (url, o = {}, ms = 10000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await fetch(url, { ...o, signal: c.signal }) } finally { clearTimeout(t) } }

// ---------- Reading values safely ----------
export const num = (v) => { const x = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof x === 'number' && Number.isFinite(x) ? x : null }
const int = (v, min = 0) => { const x = num(v); return x === null || x < min ? null : Math.round(x) } // Garmin uses negative numbers for "not measured"
const dec = (v) => { const x = num(v); return x === null || x < 0 ? null : Math.round(x * 100) / 100 }
const first = (...l) => l.find((v) => v !== null && v !== undefined) ?? null
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== null && o?.[k] !== undefined).map((k) => [k, o[k]]))
const known = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined))
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d
export const shift = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10)
export const clamp = (v, def, lo, hi) => { const x = num(v); return Math.min(hi, Math.max(lo, x === null ? def : Math.round(x))) }

export const readSummary = (s) => (!s || typeof s !== 'object' ? null : { cols: known({ steps: int(first(s.totalSteps, s.steps)), body_battery_high: int(first(s.bodyBatteryHighestValue, s.bodyBatteryHigh)), body_battery_low: int(first(s.bodyBatteryLowestValue, s.bodyBatteryLow)), stress_avg: int(first(s.averageStressLevel, s.avgStressLevel)), resting_hr: int(s.restingHeartRate, 20) }),
  raw: pick(s, ['totalSteps', 'dailyStepGoal', 'totalDistanceMeters', 'totalKilocalories', 'activeKilocalories', 'restingHeartRate', 'minHeartRate', 'maxHeartRate', 'averageStressLevel', 'maxStressLevel', 'bodyBatteryHighestValue', 'bodyBatteryLowestValue', 'bodyBatteryMostRecentValue', 'bodyBatteryAtWakeTime', 'moderateIntensityMinutes', 'vigorousIntensityMinutes', 'floorsAscended', 'averageSpo2', 'avgWakingRespirationValue', 'lastSyncTimestampGMT']) })
export const readSleep = (j) => { const s = j?.dailySleepDTO || j; if (!s || typeof s !== 'object') return null
  const secs = int(s.sleepTimeSeconds, 1), score = int(first(s.sleepScores?.overall?.value, j?.sleepScores?.overall?.value, num(s.sleepScore)), 1)
  return { cols: known({ sleep_minutes: secs === null ? null : Math.round(secs / 60), sleep_score: score }), raw: { ...pick(s, ['sleepTimeSeconds', 'napTimeSeconds', 'deepSleepSeconds', 'lightSleepSeconds', 'remSleepSeconds', 'awakeSleepSeconds', 'awakeCount', 'avgSleepStress', 'avgHeartRate', 'averageRespirationValue', 'averageSpO2Value', 'sleepStartTimestampLocal', 'sleepEndTimestampLocal', 'sleepScoreFeedback']), ...(score === null ? {} : { score }) } } }
export const readHeart = (h) => ({ cols: known({ resting_hr: int(first(h?.restingHeartRate, h?.heartRateSummary?.restingHeartRate), 20) }), raw: pick(h, ['restingHeartRate', 'minHeartRate', 'maxHeartRate', 'lastSevenDaysAvgRestingHeartRate']) })
export const readHrv = (j) => Object.fromEntries((Array.isArray(j) ? j : j?.hrvSummaries || (j?.hrvSummary ? [j.hrvSummary] : [])).filter((x) => isDay(x?.calendarDate)).map((x) => [x.calendarDate, {
  cols: known({ hrv_ms: int(first(x.lastNightAvg, x.lastNightAverage), 1), hrv_status: typeof x.status === 'string' && !['NONE', 'INVALID'].includes(x.status.toUpperCase()) ? x.status.toUpperCase() : null }), raw: pick(x, ['lastNightAvg', 'weeklyAvg', 'lastNight5MinHigh', 'baseline', 'status', 'feedbackPhrase']) }]))
// Only what is needed. Positions, owner names and pictures are left out on purpose.
export const readActivity = (a) => { const start = String(first(a?.startTimeLocal, a?.summaryDTO?.startTimeLocal) || '').replace('T', ' ').slice(0, 19), date = start.slice(0, 10), id = first(a?.activityId, a?.id); if (id === null || !isDay(date)) return null
  const type = first(a.activityType?.typeKey, typeof a.activityType === 'string' ? a.activityType : null, a.activityTypeDTO?.typeKey), d = a.summaryDTO || {}
  return { garmin_activity_id: String(id), activity_date: date, start_time_local: start, name: String(a.activityName || '').trim().slice(0, 200) || null, activity_type: type ? String(type).toLowerCase() : 'other', duration_sec: int(first(a.duration, d.duration, a.elapsedDuration)), distance_m: dec(first(a.distance, d.distance)),
    avg_hr: int(first(a.averageHR, d.averageHR, a.avgHr), 1), max_hr: int(first(a.maxHR, d.maxHR, a.maxHr), 1), calories: int(first(a.calories, d.calories)), aerobic_te: dec(first(a.aerobicTrainingEffect, d.trainingEffect)), anaerobic_te: dec(first(a.anaerobicTrainingEffect, d.anaerobicTrainingEffect)),
    garmin_raw: { ...pick(a, ['startTimeGMT', 'elapsedDuration', 'movingDuration', 'elevationGain', 'averageSpeed', 'maxSpeed', 'averageSwolf', 'activeLengths', 'poolLength', 'strokes', 'steps', 'avgPower', 'maxPower', 'vO2MaxValue', 'trainingStressScore', 'lapCount', 'isPR', 'parentId']), ...(a.eventType?.typeKey ? { eventType: a.eventType.typeKey } : {}), ...(Array.isArray(a.summarizedExerciseSets) ? { exerciseSets: a.summarizedExerciseSets.slice(0, 40).map((x) => pick(x, ['category', 'subCategory', 'reps', 'sets', 'volume', 'maxWeight', 'duration'])) } : {}) } } }

// ---------- Garmin ----------
export const parseToken = (text) => { const t = String(text || '').trim(); if (t.startsWith('{')) try { const j = JSON.parse(t); return String(j.access_token || j.accessToken || j.token || '') } catch { return '' } return t.replace(/^"|"$/g, '') }
const expiry = (jwt) => { try { return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).exp * 1000 || 0 } catch { return 0 } }
let token = { key: '', value: '', until: 0 } // reused while this function stays warm. Garmin tokens last 24 hours.
async function getToken(key, fresh) {
  if (!fresh && token.key === key && token.until > Date.now()) return token.value
  let r; try { r = await timed(GARMIN + TOKEN_PATH, { method: 'POST', headers: { Accept: '*/*', Authorization: 'ApiKey ' + key } }) } catch { throw new Fail('garmin', 'Garmin did not answer. Try again later.') }
  if (r.status === 401 || r.status === 403) throw new Fail('key', 'Garmin rejected the API key. It may have expired. Create a new one and update it in Vercel.')
  if (r.status === 429) throw new Fail('limit', 'Garmin is limiting requests. Try again later.', 429)
  const value = r.ok ? parseToken(await r.text()) : ''; if (!value || /\s|</.test(value)) throw new Fail('garmin', `Garmin sign-in failed (${r.status}). Try again later.`)
  token = { key, value, until: Math.max(Date.now() + 600000, expiry(value) - 3600000) }; return value
}
function client(key, started, bearer) {
  let stop = null, renewed = null
  const get = async (path) => {
    if (stop) throw stop
    if (Date.now() - started > BUDGET) throw new Fail('time', 'Out of time')
    const used = bearer, r = await timed(GARMIN + path, { headers: { Accept: 'application/json, */*;q=0.8', Authorization: 'Bearer ' + used } })
    if (r.status === 401) { // renew the token once for the whole run, then stop
      try { renewed = renewed || getToken(key, true).then((t) => { bearer = t }); await renewed } catch (e) { stop = e; throw e }
      if (used !== bearer) return get(path); stop = new Fail('key', 'Garmin rejected the access token. Check the API key in Vercel.'); throw stop }
    if (r.status === 429) { stop = new Fail('limit', 'Garmin is limiting requests. Try again later.', 429); throw stop }
    if (r.status === 204) return null
    if (!r.ok) throw Object.assign(new Fail('http', 'HTTP ' + r.status), { http: r.status })
    const t = await r.text(); return t.trim() ? JSON.parse(t) : null
  }
  return get
}
const pool = async (jobs, size) => { const l = [...jobs]; await Promise.all(Array.from({ length: size }, async () => { while (l.length) await l.shift()() })) }

// ---------- Supabase, over its REST API ----------
// Pasted values often carry spaces, line breaks or quotes
export const cleanEnv = (v) => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim()
export const readEnv = (env) => ({ url: normalizeSupabaseUrl(cleanEnv(env.SUPABASE_URL) || cleanEnv(env.VITE_SUPABASE_URL)), key: cleanEnv(env.SUPABASE_SERVICE_ROLE_KEY).replace(/\s+/g, '') })
const isLegacyJwt = (key) => key.startsWith('eyJ') && key.split('.').length === 3
export const keyFormat = (key) => (key.startsWith('sb_secret_') ? 'sb_secret' : key.startsWith('sb_publishable_') ? 'sb_publishable' : isLegacyJwt(key) ? 'legacy_jwt' : 'other')
// New secret keys are not JWTs, so they go into apikey only. A legacy service_role key is also the bearer token.
export const authHeaders = (key) => ({ apikey: key, ...(isLegacyJwt(key) ? { Authorization: 'Bearer ' + key } : {}) })
// What is wrong with a rejected key, as far as the key itself shows it
const keyProblem = (url, key) => { const f = keyFormat(key)
  if (f === 'sb_publishable') return 'That is the publishable key. Use the secret key (sb_secret_...) in Vercel.'
  if (f === 'other') return 'SUPABASE_SERVICE_ROLE_KEY does not look like a Supabase key. Copy it again.'
  if (f === 'legacy_jwt') try { const c = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()), ref = new URL(url).hostname.split('.')[0]
    if (c.role && c.role !== 'service_role') return `That is the ${c.role === 'anon' ? 'anon' : 'wrong'} key. Use the service_role key in Vercel.`
    if (c.ref && /\.supabase\.co$/.test(new URL(url).hostname) && c.ref !== ref) return 'The key belongs to another Supabase project than the URL.' } catch { /* unreadable: use the general text */ }
  return 'Supabase rejected SUPABASE_SERVICE_ROLE_KEY. Check it in Vercel.' }
function database(url, key) {
  const headers = { ...authHeaders(key), 'Content-Type': 'application/json' }
  // Safe to show: never contains the key
  const info = (status, text) => ({ supabaseStatus: status, supabaseError: String(text || '').split(key).join('[key]').replace(/\s+/g, ' ').trim().slice(0, 200), urlHost: new URL(url).hostname, keyFormat: keyFormat(key) })
  return async (table, query, body) => { let r; for (let k = 0; ; k++) { try { r = await timed(restUrl(url, table, query), body ? { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body) } : { headers }) } catch { r = null }
      if (r && r.status < 500) break; if (k) throw new Fail('db', 'Supabase did not answer. Try again later.', 502, r ? info(r.status, await r.text().catch(() => '')) : info(0, 'No connection')); await wait(400) }
    if (r.ok) return body ? true : r.json()
    const text = await r.text().catch(() => ''), d = info(r.status, text); let j = {}; try { j = JSON.parse(text) || {} } catch { /* not JSON */ }
    if (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(j.code)) throw new Fail('sql', 'Run supabase-garmin.sql in Supabase first.', 502, d)
    if (j.code === '42501') throw new Fail('dbperm', `Supabase accepted the key, but it may not use ${table}. Run supabase-garmin.sql again.`, 502, d)
    if (r.status === 401 || r.status === 403) throw new Fail('dbkey', keyProblem(url, key), 502, d)
    throw new Fail('db', `Supabase answered with error ${r.status}.`, 502, d) }
}

let lastRun = 0, running = null
export const reset = () => { token = { key: '', value: '', until: 0 }; lastRun = 0; running = null } // for tests

export async function sync({ days, activityLimit, today }, env) {
  const started = Date.now(), { url, key: secret } = readEnv(env), garminKey = cleanEnv(env.GARMIN_PERSONAL_API_KEY), missing = [!garminKey && 'GARMIN_PERSONAL_API_KEY', !isValidSupabaseUrl(url) && 'SUPABASE_URL', !secret && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean)
  if (missing.length) throw new Fail('config', `Add ${missing.join(', ')} in Vercel, then redeploy.`, 500)
  const db = database(url, secret), project = new URL(url).host, from = shift(today, 1 - days), dates = Array.from({ length: days }, (_, k) => shift(today, -k)) // newest first
  // Checks the SQL before Garmin is asked for anything, and reads what is there so a failed part is not lost
  const old = Object.fromEntries((await db('daily_metrics', `select=date,garmin_raw,garmin_synced_at,hrv_ms&date=gte.${from}&date=lte.${today}`)).map((r) => [r.date, r])); await db('garmin_activities', 'select=garmin_activity_id&limit=1')
  const last = Math.max(0, ...Object.values(old).map((r) => Date.parse(r.garmin_synced_at) || 0)); if (Date.now() - last < COOLDOWN) return { ok: true, skipped: true, project, synced_at: new Date(last).toISOString() }

  const get = client(garminKey, started, await getToken(garminKey)), got = {}, warnings = [], add = (d, part, x) => { if (!x) return; got[d] = got[d] || { cols: {}, raw: {} }; Object.assign(got[d].cols, x.cols); if (Object.keys(x.raw).length) got[d].raw[part] = x.raw }
  let fatal = null, activities = null
  const part = (name, fn) => async () => { try { await fn() } catch (e) { if (['key', 'limit', 'garmin'].includes(e.code)) fatal = fatal || e; warnings.push(`${name}: ${e.name === 'AbortError' ? 'no answer' : e.message}`) } } // one missing metric never stops the rest
  const q = (d) => encodeURIComponent(d)
  await pool([
    part('activities', async () => { const l = await get(`/activitylist-service/activities/search/activities?start=0&limit=${activityLimit}`); activities = [...new Map((Array.isArray(l) ? l : l?.activities || []).map(readActivity).filter(Boolean).map((a) => [a.garmin_activity_id, a])).values()] }),
    part('HRV', async () => { Object.entries(readHrv(await get(`/hrv-service/hrv/daily/${from}/${today}`))).forEach(([d, x]) => dates.includes(d) && add(d, 'hrv', x)) }),
    ...dates.flatMap((d) => [
      part('summary ' + d, async () => { let x = null; try { x = readSummary(await get(`/usersummary-service/usersummary/daily?calendarDate=${q(d)}`)) } finally { add(d, 'summary', x); if (x?.cols.resting_hr === undefined) add(d, 'heart', readHeart(await get(`/wellness-service/wellness/dailyHeartRate?date=${q(d)}`))) } }), // the summary normally holds the resting heart rate
      part('sleep ' + d, async () => { let j; try { j = await get(`/sleep-service/sleep/dailySleep?date=${q(d)}`) } catch (e) { if (e.http !== 400) throw e; j = await get(`/sleep-service/sleep/dailySleep?calendarDate=${q(d)}`) } add(d, 'sleep', readSleep(j)) }),
    ])], 2)

  const at = new Date().toISOString(), rows = Object.entries(got).filter(([, g]) => Object.keys(g.cols).length)
  if (!rows.length && !activities) throw fatal || new Fail('garmin', 'Garmin returned no data. Try again later.')
  // One request per day with known values only, so an empty answer never replaces a stored value
  for (const [date, g] of rows) await db('daily_metrics', 'on_conflict=date', [{ date, ...g.cols, ...(g.cols.steps === undefined ? {} : { source: 'garmin' }), garmin_raw: { ...(old[date]?.garmin_raw || {}), ...g.raw }, garmin_synced_at: at }])
  // linked_workout_id is not sent, so a link made later survives every sync
  if (activities?.length) await db('garmin_activities', 'on_conflict=garmin_activity_id', activities.map((a) => ({ ...a, synced_at: at })))
  return { ok: true, project, days: rows.length, activities: activities?.length ?? null, synced_at: at, limited: fatal?.code === 'limit', warnings: warnings.slice(0, 10) }
}

export default async function handler(req, res) {
  const send = (status, body) => { res.setHeader('Cache-Control', 'no-store'); return res.status(status).json(body) }, h = req.headers || {}, env = process.env
  if (!['GET', 'POST'].includes(req.method)) return send(405, { ok: false, error: 'Use POST.' })
  if (req.method === 'GET') { if (env.CRON_SECRET ? h.authorization !== 'Bearer ' + env.CRON_SECRET : !/^vercel-cron\//.test(h['user-agent'] || '')) return send(401, { ok: false, error: 'Not allowed.' }) }
  else { const site = h['sec-fetch-site'], host = h['x-forwarded-host'] || h.host; let from = ''; try { from = h.origin ? new URL(h.origin).host : '' } catch { from = 'invalid' }
    if ((site && site !== 'same-origin') || (from && from !== host)) return send(403, { ok: false, error: 'Not allowed.' }) }
  let body = {}; try { body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {} } catch { /* defaults are used */ }
  const o = { ...(req.query || {}), ...body }, utc = new Date().toISOString().slice(0, 10), today = isDay(o.today) && o.today >= shift(utc, -1) && o.today <= shift(utc, 1) ? o.today : utc // the phone knows its local date
  try {
    if (running) return send(200, { ...(await running), skipped: true })
    if (Date.now() - lastRun < COOLDOWN) return send(429, { ok: false, code: 'wait', error: 'Synced a moment ago. Wait a minute.' })
    lastRun = Date.now(); running = sync({ days: clamp(o.days, 7, 1, 14), activityLimit: clamp(o.activityLimit, 25, 1, 50), today }, env)
    const r = await running; console.log('garmin-sync', JSON.stringify(r)); return send(200, r)
  } catch (e) { if (['config', 'sql', 'dbkey', 'dbperm'].includes(e.code)) lastRun = 0; console.error('garmin-sync', e.code || e.name, e.message, e.info ? JSON.stringify(e.info) : ''); return send(e.status || 500, { ok: false, code: e.code || 'error', error: e instanceof Fail ? e.message : 'The sync failed. See the function log in Vercel.', ...(e.info || {}) }) } finally { running = null }
}
