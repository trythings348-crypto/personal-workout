import { FIGURES } from '../data/anatomyPaths.js'

// Front and back body figures. Thumbnails (ExerciseMuscleThumb) and the weekly map use the same paths and color scale.
export const LEVEL_COLORS = ['var(--load-0)', 'var(--load-1)', 'var(--load-2)', 'var(--load-3)']
export const LEVEL_LABELS = ['Untrained', 'Low', 'Moderate', 'High']

// levels: { chest: 0..3 }. onSelect(id) makes the muscles tappable.
export function AnatomyFigure({ view = 'front', levels = {}, onSelect }) {
  const f = FIGURES[view]
  const half = f.parts.map(([id, d], i) => <path key={i} d={d} style={{ fill: LEVEL_COLORS[levels[id] || 0] }} onClick={onSelect ? () => onSelect(id) : undefined} />)
  return <svg className="afig" viewBox="0 0 400 880" role="img" aria-label={view + ' muscles'}><path className="afig-body" d={f.base} /><g className="afig-m">{half}<g transform="matrix(-1 0 0 1 400 0)">{half}</g></g></svg>
}
export const BodyPair = ({ levels, onSelect }) => <div className="bodypair"><AnatomyFigure view="front" levels={levels} onSelect={onSelect} /><AnatomyFigure view="back" levels={levels} onSelect={onSelect} /></div>
