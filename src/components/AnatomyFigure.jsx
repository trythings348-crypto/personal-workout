import { useEffect, useRef } from 'react'
import { asset } from '../lib/assets.js'

// All 2D anatomy is pre-rendered from the same 3D model used by BodyModel3D.
export const LEVEL_COLORS = ['#1C212B', '#143B66', '#1868C4', '#38BDF8']
export const LEVEL_LABELS = ['Untrained', 'Low', 'Moderate', 'High']
// How strongly light lifts each level, so dark levels stay visible on black and bright ones do not wash out
export const LEVEL_GAIN = [2.3, 2.1, 1.35, 1]
// Order used when ids-front.png and ids-back.png were rendered: pixel value = (index + 1) * 12
const IDS = ['chest', 'front_delts', 'side_delts', 'biceps', 'forearms', 'abs', 'obliques', 'quads', 'adductors', 'tibialis', 'traps', 'rear_delts', 'lats', 'lower_back', 'triceps', 'glutes', 'hamstrings', 'calves']
const W = 400, H = 880
const cache = {}
const pixels = (name) => (cache[name] = cache[name] || new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); if (!x) return no(new Error('canvas')); x.drawImage(i, 0, 0, W, H); ok(x.getImageData(0, 0, W, H).data) }; i.onerror = no; i.src = asset(name) }))
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// Small front or back figure. levels: { chest: 0..3 }
export function AnatomyFigure({ view = 'front', levels = {}, onSelect }) {
  const ref = useRef(null), ids = useRef(null), k = JSON.stringify(levels)
  useEffect(() => { let dead = false
    Promise.all([pixels(`fig-${view}.webp`), pixels(`ids-${view}.png`)]).then(([f, m]) => { const x = !dead && ref.current?.getContext('2d'); if (!x) return
      ids.current = m; const out = x.createImageData(W, H), tone = [...IDS.map((id) => levels[id] || 0), 0].map((l) => rgb(LEVEL_COLORS[l]).map((c) => c * LEVEL_GAIN[l] * 1.45))
      for (let p = 0; p < f.length; p += 4) { if (!f[p + 3]) continue; const i = Math.round(m[p] / 12) - 1, t = tone[i < 0 || i >= IDS.length ? IDS.length : i], s = f[p] / 255; out.data[p] = t[0] * s; out.data[p + 1] = t[1] * s; out.data[p + 2] = t[2] * s; out.data[p + 3] = f[p + 3] }
      x.putImageData(out, 0, 0) }).catch(() => {})
    return () => { dead = true } }, [view, k]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (e) => { const r = ref.current.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H), i = ids.current ? Math.round(ids.current[(y * W + x) * 4] / 12) - 1 : -1; if (IDS[i]) onSelect(IDS[i]) }
  return <canvas ref={ref} width={W} height={H} className="afig" role="img" aria-label={view + ' muscles'} onClick={onSelect ? pick : undefined} />
}

// Round thumbnail of one muscle. No id shows the whole body.
export const AnatomyThumb = ({ id, size = 44 }) => <img className="athumb" src={asset(`thumbs/${id || 'full'}.webp`)} width={size} height={size} alt="" draggable={false} />
