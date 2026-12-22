import { useId, useState } from 'react'

// Shared anatomy system. Coordinates use a 100 x 220 figure box. Tune the shapes below to line up with your PNG crop.
export const LEVEL_COLORS = ['transparent', '#5ac8fa', '#ffb340', '#0A84FF']
export const LEVEL_LABELS = ['Untrained', 'Low', 'Moderate', 'High']
const e = (cx, cy, rx, ry, r = 0) => ({ cx, cy, rx, ry, r })
// Calibrated to public/anatomy/body-front.png and body-back.png (400 x 880 crops of the reference figure).
export const FRONT_Z = {
  chest: [e(39.7, 51.5, 9.1, 7, -6), e(60, 51.5, 9.1, 7, 6)],
  front_delts: [e(28.5, 50.1, 4.9, 6.3, -20), e(71.2, 50.1, 4.9, 6.3, 20)],
  side_delts: [e(22.9, 55.4, 3.5, 5.6, -15), e(76.8, 55.4, 3.5, 5.6, 15)],
  biceps: [e(18.7, 71.1, 4.9, 11.2, -12), e(81, 71.1, 4.9, 11.2, 12)],
  forearms: [e(12.4, 90, 4.2, 13.3, -8), e(87.3, 90, 4.2, 13.3, 8)],
  abs: [e(49.8, 76.4, 7.7, 18.2)],
  obliques: [e(35.5, 81.3, 4.2, 13.3, -8), e(64.2, 81.3, 4.2, 13.3, 8)],
  quads: [e(33.7, 132.4, 9.8, 23.1, -4), e(65.9, 132.4, 9.8, 23.1, 4)],
  adductors: [e(44.6, 126.1, 2.8, 17.5), e(55.1, 126.1, 2.8, 17.5)],
  tibialis: [e(31.6, 177.9, 4.2, 17.5, -2), e(68, 177.9, 4.2, 17.5, 2)] }
export const BACK_Z = {
  traps: [e(50.4, 48.1, 12, 12)],
  rear_delts: [e(27.1, 49.5, 7.1, 7.1, -20), e(73.6, 49.5, 7.1, 7.1, 20)],
  lats: [e(37.6, 76.3, 10.6, 15.5, -15), e(63.1, 76.3, 10.6, 15.5, 15)],
  lower_back: [e(50.4, 88.3, 7.1, 6.4)],
  triceps: [e(19.3, 69.9, 4.9, 12.7, -10), e(81.4, 69.9, 4.9, 12.7, 10)],
  glutes: [e(40.8, 109.5, 10.6, 9.2), e(59.9, 109.5, 10.6, 9.2)],
  hamstrings: [e(37.3, 137, 8.5, 21.9, -4), e(63.4, 137, 8.5, 21.9, 4)],
  calves: [e(29.5, 170.5, 6, 14.1), e(71.2, 170.5, 6, 14.1)] }
const SIL = [e(50, 14, 9, 11), e(50, 30, 4, 5), e(50, 74, 21, 36), e(50, 112, 19, 10), e(21, 62, 7, 22, -5), e(79, 62, 7, 22, 5), e(16, 98, 5.5, 19, -6), e(84, 98, 5.5, 19, 6),
  e(14, 122, 4, 6), e(86, 122, 4, 6), e(41, 140, 12, 32, -3), e(59, 140, 12, 32, 3), e(41, 188, 7, 26, -2), e(59, 188, 7, 26, 2), e(39, 214, 6, 4), e(61, 214, 6, 4)]
const Ell = ({ s, ...p }) => <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} transform={s.r ? `rotate(${s.r} ${s.cx} ${s.cy})` : undefined} {...p} />

// Loads /anatomy/body-{front|back}.png when present (blended onto black); otherwise draws a silver striated SVG figure.
export function AnatomyFigure({ view = 'front', levels = {}, active, onSelect, tint }) {
  const u = useId().replace(/:/g, ''), [png, setPng] = useState(false), Z = view === 'front' ? FRONT_Z : BACK_Z, all = Object.values(Z).flat()
  return (<div className="afig">
    <img src={(typeof window !== 'undefined' && window.__ANATOMY && window.__ANATOMY[view]) || `/anatomy/body-${view}.png`} alt="" draggable={false} className="afig-img" style={{ visibility: png ? 'visible' : 'hidden' }} onLoad={() => setPng(true)} onError={() => setPng(false)} />
    <svg viewBox="0 0 100 220" className="afig-svg">
      <defs><filter id={'g' + u} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <pattern id={'p' + u} width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(72)"><line x1="0" y1="0" x2="0" y2="2.4" stroke="#000" strokeOpacity=".5" strokeWidth=".7" /></pattern>
        <linearGradient id={'s' + u} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d4d4d8" /><stop offset="1" stopColor="#71717a" /></linearGradient></defs>
      {!png && <g>{SIL.map((s, i) => <Ell key={i} s={s} fill={`url(#s${u})`} fillOpacity=".45" />)}{all.map((s, i) => <Ell key={'m' + i} s={s} fill={`url(#s${u})`} fillOpacity=".8" />)}
        <g fill={`url(#p${u})`}>{[...SIL, ...all].map((s, i) => <Ell key={'f' + i} s={s} />)}</g></g>}
      {Object.entries(Z).map(([id, shapes]) => { const lv = levels[id] || 0, col = lv ? (tint || LEVEL_COLORS[lv]) : null
        return <g key={id} onClick={onSelect ? () => onSelect(id) : undefined} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
          {shapes.map((s, i) => <Ell key={i} s={s} fill={col || 'transparent'} fillOpacity={col ? 0.6 : 0} filter={col ? `url(#g${u})` : undefined} stroke={active === id ? '#fff' : 'transparent'} strokeWidth={active === id ? 0.8 : 3} style={{ mixBlendMode: 'screen' }} />)}</g> })}
    </svg></div>)
}

// Zoomed crop centered on one muscle, lit in cool blue. id=null shows the whole figure; full=true lights everything.
export function AnatomyThumb({ id, size = 40, full }) {
  const view = BACK_Z[id] && !FRONT_Z[id] ? 'back' : 'front', shapes = id ? (view === 'front' ? FRONT_Z : BACK_Z)[id] : null, Zm = shapes ? 3.2 : 1
  const cx = shapes ? shapes.reduce((a, s) => a + s.cx, 0) / shapes.length : 50, cy = shapes ? shapes.reduce((a, s) => a + s.cy, 0) / shapes.length : 110, W = size * Zm, H = W * 2.2
  const levels = full ? Object.fromEntries(Object.keys(FRONT_Z).map((k) => [k, 2])) : id ? { [id]: 2 } : {}
  return <span className="athumb" style={{ width: size, height: size }}><span style={{ position: 'absolute', width: W, height: H, left: size / 2 - cx / 100 * W, top: size / 2 - cy / 220 * H }}><AnatomyFigure view={view} levels={levels} tint="#5ac8fa" /></span></span>
}
