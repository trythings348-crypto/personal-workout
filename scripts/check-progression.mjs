// Checks for src/lib/progressionEngine.js. Run with: npm run check:progression
import assert from 'node:assert/strict'
import { epley, getEligibleHistory, getTarget, isBodyLift, loadModeOf, rangeOf, readinessOf, recordBase, recordHits, ruleOf, stalledTwice, targetForSet, totalLoad } from '../src/lib/progressionEngine.js'

const B = 'Bench Press (Barbell)', P = 'Pull-Up (Overhand / Weighted)', TODAY = '2026-12-29'
const set = (weight, reps, x = {}) => ({ weight: String(weight), reps: String(reps), type: 'normal', done: true, ...x }), warm = set(40, 5, { type: 'warmup', warm: true })
const wk = (d, sets, name = B, mode = 'weight', x = {}) => ({ id: d, workout_date: d, created_at: d + 'T18:00:00Z', exercises: [{ name, mode, sets }], ...x })
const hist = (l, id = 'bench-press-barbell') => getEligibleHistory(l, id)
const rule = (ex, name = B) => ruleOf(undefined, name, { mode: 'weight', ...ex })
const pick = (t) => t && [t.type, t.weight, t.reps, t.label]
let count = 0; const check = (name, f) => { f(); count++; console.log('ok  ' + name) }

check('defaults: 2.5 kg for compounds, 1.25 kg for isolations', () => { assert.equal(rule().incrementKg, 2.5); assert.equal(ruleOf(undefined, 'Bicep Curl (Dumbbell)', {}).incrementKg, 1.25) })
check('rep range: numbers, "6-8" on the exercise, "8-10" on a set, old templates', () => {
  assert.deepEqual(rangeOf({ repMin: 5, repMax: '7' }), { repMin: 5, repMax: 7 }); assert.deepEqual(rangeOf({ reps: '6-8' }), { repMin: 6, repMax: 8 }); assert.deepEqual(rangeOf({ sets: [warm, { reps: '8\u201310' }] }), { repMin: 8, repMax: 10 })
  assert.deepEqual(rangeOf({ sets: [{ reps: '8' }] }), {}); assert.deepEqual(rangeOf(null), {}); assert.deepEqual(rangeOf({ reps: '10-6' }), {}) })
check('template values win over the general rule', () => { const r = ruleOf({ repRangeMin: 8, repRangeMax: 12, incrementKg: 5 }, B, { repMin: 6, repMax: 8 }); assert.deepEqual([r.repRangeMin, r.repRangeMax, r.incrementKg], [6, 8, 5]) })
const r68 = rule({ repMin: 6, repMax: 8 })
check('level_up: every working set at the top, warm-ups ignored', () => { const t = getTarget({ history: hist([wk('2026-12-26', [warm, set(80, 8), set(80, 9), set(80, 8)])]), rule: r68 }); assert.deepEqual(pick(t), ['level_up', 82.5, 6, 'Target: 82.5 \u00d7 6']); assert.deepEqual(targetForSet(t, 7), { weight: 82.5, reps: 6 }) })
check('level_up adds exactly one step', () => assert.equal(getTarget({ history: hist([wk('2026-12-26', [set(61, 8)])]), rule: r68 }).weight, 63.5))
check('add_reps: one more rep only below the top', () => { const t = getTarget({ history: hist([wk('2026-12-26', [set(80, 8), set(80, 7), set(80, 6)])]), rule: r68 }); assert.equal(t.type, 'add_reps'); assert.deepEqual(t.sets, [{ weight: 80, reps: 8 }, { weight: 80, reps: 8 }, { weight: 80, reps: 7 }]) })
const top = hist([wk('2026-12-26', [set(80, 8), set(80, 8)])]), nights = (ms, k = 7) => Object.fromEntries(Array.from({ length: k }, (_, i) => ['2026-12-' + (28 - i), { hrv_ms: ms }]))
check('hold on low HRV status, low sleep score, HRV 13% under average', () => {
  for (const d of [{ [TODAY]: { hrv_status: 'LOW' } }, { [TODAY]: { hrv_status: 'poor' } }, { [TODAY]: { sleep_score: 64 } }, { ...nights(70), [TODAY]: { hrv_ms: 60 } }]) { const t = getTarget({ history: top, rule: r68, readiness: readinessOf(d, TODAY) }); assert.deepEqual([t.type, t.weight, t.reps, t.badge], ['hold', 80, 8, 'Low readiness \u00b7 -1 set optional']) } })
check('no hold at the limits: sleep 65, HRV exactly 12% under, too few nights, old nights', () => {
  for (const d of [{ [TODAY]: { sleep_score: 65 } }, { ...nights(100), [TODAY]: { hrv_ms: 88 } }, { ...nights(100, 4), [TODAY]: { hrv_ms: 50 } }, { '2026-12-01': { hrv_ms: 100 }, [TODAY]: { hrv_ms: 50 } }]) assert.equal(readinessOf(d, TODAY).low, false) })
check('empty, loading or partial daily_metrics never throws or blocks', () => {
  for (const d of [undefined, null, {}, { [TODAY]: null }, { [TODAY]: {} }, { [TODAY]: { hrv_ms: null, hrv_status: undefined, sleep_score: null } }, { '2026-12-28': null, [TODAY]: { hrv_ms: 60 } }]) { const x = readinessOf(d, TODAY); assert.equal(x.low, false); assert.equal(getTarget({ history: top, rule: r68, readiness: x }).type, 'level_up') } assert.equal(getTarget({ history: top, rule: r68 }).type, 'level_up') })
check('hold after two sessions without progress, not after one, not after more weight', () => {
  const s = (...l) => hist(l.map((x, i) => wk('2026-12-' + (10 + i), x)))
  assert.equal(getTarget({ history: s([set(80, 7)], [set(80, 7)], [set(80, 6)]), rule: r68 }).badge, 'Hold'); assert.equal(stalledTwice(s([set(80, 7)], [set(80, 7)]), r68), false); assert.equal(stalledTwice(s([set(80, 6)], [set(80, 7)], [set(80, 7)]), r68), false); assert.equal(stalledTwice(s([set(80, 8)], [set(80, 8)], [set(82.5, 6)]), r68), false) })
check('nothing to suggest without usable history', () => { assert.equal(getTarget({ history: [], rule: r68 }), null); assert.equal(getTarget({ history: hist([wk('2026-12-26', [warm])]), rule: r68 }), null); assert.equal(targetForSet(null, 0), null) })
check('Epley: 1 rep is the load, 2 to 15 reps are estimated, others are not', () => { assert.equal(epley(100, 1), 100); assert.equal(epley(100, 5), 116.7); assert.equal(epley(100, 15), 150); assert.equal(epley(100, 16), 0); assert.equal(epley(100, 0), 0); assert.equal(epley(0, 5), 0) })
check('bw_plus: body weight plus added load, or the load alone when no body weight is stored', () => { assert.equal(totalLoad(20, 'bw_plus', 80), 100); assert.equal(epley(totalLoad(20, 'bw_plus', 80), 5), 116.7); assert.equal(totalLoad(20, 'bw_plus', undefined), 20); assert.equal(totalLoad('20', 'external', 80), 20) })
check('load mode: pull-ups and dips on, others off, a stored choice wins', () => { assert.equal(loadModeOf({ mode: 'bodyweight' }, null, P), 'bw_plus'); assert.equal(loadModeOf({ mode: 'bodyweight' }, null, 'Push-Up'), 'external'); assert.equal(loadModeOf({ mode: 'weight' }, null, B), 'external'); assert.equal(loadModeOf({ mode: 'bodyweight', loadMode: 'external' }, null, P), 'external'); assert.equal(isBodyLift('Assisted Dip (Machine)'), false); assert.equal(isBodyLift('Dips'), true) })
const old = [wk('2026-12-20', [set(100, 5), set(90, 8)])], hits = (sets, w = old) => recordHits(recordBase(w, B, 'external', 80), { mode: 'weight', sets }, 'external', 80).map((h) => h && h.kinds)
check('records: weight, e1RM, reps, and none for a new exercise', () => { assert.deepEqual(hits([set(102.5, 3)]), [['weight']]); assert.deepEqual(hits([set(100, 6)]), [['e1rm', 'reps']]); assert.deepEqual(hits([set(100, 5)]), [null]); assert.deepEqual(hits([set(200, 5)], []), [null]) })
check('records: the same set twice counts once, warm-ups never', () => assert.deepEqual(hits([set(105, 5), set(105, 5), set(150, 5, { warm: true, type: 'warmup' })]), [['e1rm', 'weight'], null, null]))
check('records disappear when a set is unticked or lowered', () => { assert.deepEqual(hits([set(105, 5, { done: false })]), [null]); assert.deepEqual(hits([set(95, 5)]), [null]); assert.deepEqual(hits([set(105, 5, { done: false }), set(105, 5)]), [null, ['e1rm', 'weight']]) })
check('records with body weight use the weight of that day', () => { const w = [wk('2026-12-20', [set(20, 5)], P, 'bodyweight', { bw_kg: 85 })], h = (s) => recordHits(recordBase(w, P, 'bw_plus', 80), { mode: 'bodyweight', sets: [s] }, 'bw_plus', 80)[0]; assert.equal(h(set(20, 5)), null); assert.deepEqual(h(set(22.5, 5)).kinds, ['weight']); assert.equal(h(set(27.5, 5)).tag, 'e1RM 125.4 kg') })
check('inputs are never changed', () => { const w = JSON.stringify(old); hits([set(105, 5)]); assert.equal(JSON.stringify(old), w) })
console.log(`\n${count} checks passed`)
