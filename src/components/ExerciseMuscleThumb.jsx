import { FIGURES } from '../data/anatomyPaths.js'
import { token } from '../lib/theme.js'

const BACK = new Set(['traps', 'rear_delts', 'lats', 'lower_back', 'triceps', 'glutes', 'hamstrings', 'calves'])
// The front and side heads read as one shoulder at this size
const DELTS = new Set(['front_delts', 'side_delts'])
// Square crop (x, y, size) of the 400 x 880 figure for each muscle
const UPPER = [48, 42, 304], CORE = [70, 175, 260], HIPS = [50, 320, 300], THIGHS = [50, 385, 300], SHINS = [50, 570, 300]
const CROP = { abs: CORE, obliques: CORE, lower_back: [60, 180, 280], forearms: [30, 130, 340], glutes: HIPS, quads: THIGHS, adductors: THIGHS, hamstrings: THIGHS, calves: SHINS, tibialis: SHINS }

const cache = new Map()
const draw = (primary, secondary) => {
  const key = [primary || '', ...[...secondary].sort()].join('|'); if (cache.has(key)) return cache.get(key)
  const f = FIGURES[BACK.has(primary) ? 'back' : 'front'], c = ['--thumb-muscle', '--load-1', '--load-2', '--load-3'].map(token), line = token('--thumb-line'), [x, y, s] = CROP[primary] || UPPER
  const level = (id) => (!primary ? 1 : id === primary || (DELTS.has(id) && DELTS.has(primary)) ? 3 : secondary.includes(id) ? 2 : 0)
  const half = f.parts.map(([id, d]) => `<path d="${d}" fill="${c[level(id)]}"/>`).join('')
  const src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" viewBox="${x} ${y} ${s} ${s}"><path d="${f.base}" fill="${token('--thumb-body')}" stroke="${line}" stroke-width="4.5"/><g stroke="${line}" stroke-width="2">${half}<g transform="matrix(-1 0 0 1 400 0)">${half}</g></g></svg>`)
  cache.set(key, src); return src
}

// The one exercise thumbnail: primary muscle bright, secondary muscles dimmer, front or back chosen from the primary muscle.
// primary and secondary are muscle ids ('lats'). Without a primary muscle it shows a neutral upper body.
export default function ExerciseMuscleThumb({ primary, secondary = [], size = 44 }) {
  return <img className="athumb" src={draw(primary, secondary.filter((x) => x && x !== primary))} width={size} height={size} alt="" draggable={false} decoding="async" />
}
