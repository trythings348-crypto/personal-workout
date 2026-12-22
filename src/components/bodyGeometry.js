// Builds a closed 3D body shell from the front and back photos (100 x 220 samples each).
// The union silhouette is inflated by distance-to-edge, so the shell is rounded; photo luminance adds muscle relief.
export const GW = 200, GH = 440
const T = 28, D = 24 // half-thickness at the core (grid units), distance at which thickness stops growing

export function buildBody(THREE, df, db) {
  const N = GW * GH, L = (d, k) => d[k * 4] / 255, at = (a, i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 0 : a[j * GW + i])
  const lit = new Uint8Array(N), dil = new Uint8Array(N), bg = new Uint8Array(N), inside = new Uint8Array(N), stack = []
  for (let k = 0; k < N; k++) lit[k] = L(df, k) > 0.06 || L(db, k) > 0.06 ? 1 : 0
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { let v = 0; for (let y = -1; y <= 1 && !v; y++) for (let x = -1; x <= 1; x++) if (at(lit, i + x, j + y)) { v = 1; break } dil[j * GW + i] = v }
  const push = (i, j) => { const k = j * GW + i; if (!dil[k] && !bg[k]) { bg[k] = 1; stack.push(k) } }
  for (let i = 0; i < GW; i++) { push(i, 0); push(i, GH - 1) }
  for (let j = 0; j < GH; j++) { push(0, j); push(GW - 1, j) }
  while (stack.length) { const k = stack.pop(), i = k % GW, j = (k / GW) | 0; if (i > 0) push(i - 1, j); if (i < GW - 1) push(i + 1, j); if (j > 0) push(i, j - 1); if (j < GH - 1) push(i, j + 1) }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { let ok = 1; for (let y = -1; y <= 1 && ok; y++) for (let x = -1; x <= 1; x++) { const a = i + x, b = j + y; if (a < 0 || b < 0 || a >= GW || b >= GH || bg[b * GW + a]) { ok = 0; break } } inside[j * GW + i] = ok }
  const d = new Float32Array(N), g = (i, j) => (i < 0 || j < 0 || i >= GW || j >= GH ? 0 : d[j * GW + i])
  for (let k = 0; k < N; k++) d[k] = inside[k] ? 1e6 : 0
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; if (d[k]) d[k] = Math.min(d[k], g(i - 1, j) + 1, g(i, j - 1) + 1, g(i - 1, j - 1) + 1.4, g(i + 1, j - 1) + 1.4) }
  for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) { const k = j * GW + i; if (d[k]) d[k] = Math.min(d[k], g(i + 1, j) + 1, g(i, j + 1) + 1, g(i + 1, j + 1) + 1.4, g(i - 1, j + 1) + 1.4) }
  const side = (s, data) => {
    const pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = []
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i, e = Math.max(0, d[k] - 1), h = Math.max(0, T * Math.sqrt(Math.min(e, D) / D) + (L(data, k) - 0.45) * 4.6 * Math.min(1, e / 4)), u = (i + 0.5) / GW
      pos.set([i - GW / 2, GH / 2 - j, s * h], k * 3); uv.set([s > 0 ? u : 1 - u, 1 - (j + 0.5) / GH], k * 2) }
    for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) { const a = j * GW + i, b = a + 1, c = a + GW, e = c + 1
      if (inside[a] && inside[b] && inside[c] && inside[e]) idx.push(...(s > 0 ? [a, c, b, b, c, e] : [a, b, c, b, e, c])) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo
  }
  return { front: side(1, df), back: side(-1, db), inside }
}
