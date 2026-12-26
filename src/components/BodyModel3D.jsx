import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { token } from '../lib/theme.js'
import { asset } from '../lib/assets.js'

// Anatomical mesh derived from BodyParts3D, (c) The Database Center for Life Science, CC BY-SA 2.1 JP. See public/anatomy/LICENSE.md.
// How strongly light lifts each load level, so dark levels stay visible and bright ones do not wash out
const LEVEL_GAIN = [2.3, 2.1, 1.35, 1]
const SRC = () => asset('body.bin')
let cache = null // parsed once, shared by Home and Stats
const loadBody = () => (cache = cache || (async () => {
  const src = SRC(); let raw
  if (src.startsWith('data:')) raw = Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0)).buffer
  else { const res = await fetch(src); if (!res.ok) throw new Error('model missing'); raw = await res.arrayBuffer() }
  const m = new Uint8Array(raw, 0, 2)
  if (m[0] === 0x1f && m[1] === 0x8b) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const hl = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))); let at = 4 + hl
  return head.parts.map(({ id, v, i }) => {
    const d = new Int16Array(raw, at, v * 3), pos = new Float32Array(v * 3); at += Math.ceil(v * 6 / 4) * 4
    for (let c = 0; c < 3; c++) { let acc = 0; for (let k = 0; k < v; k++) { acc = ((acc + d[c * v + k]) << 16) >> 16; pos[k * 3 + c] = acc * head.q + head.o } }
    const e = new Int32Array(raw, at, i), idx = new Uint32Array(i); at += i * 4; for (let k = 0, acc = 0; k < i; k++) { acc += e[k]; idx[k] = acc }
    return { id, pos, idx } })
})().catch((e) => { cache = null; throw e }))
const nearest = (yaw) => Math.round(yaw / 180) * 180

// Real WebGL viewer: every muscle is its own mesh, lit by key, fill and rim lights.
async function init(THREE, el, api, selRef) {
  const parts = await loadBody()
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); const dom = renderer.domElement
  dom.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;outline:none'; el.appendChild(dom)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 1, 200), group = new THREE.Group(), ray = new THREE.Raycaster()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x20242c, 1.1))
  const key = new THREE.DirectionalLight(0xffffff, 3.1); key.position.set(-4, 6, 6); const fill = new THREE.DirectionalLight(0xdbe7ff, 0.6); fill.position.set(6, 0, 4)
  const rim = new THREE.DirectionalLight(0x9cc8ff, 2.2); rim.position.set(4, 3, -6); scene.add(key, fill, rim, group)
  const tone = (m, l) => m.color.set(token('--load-' + l)).multiplyScalar(LEVEL_GAIN[l])
  const faces = parts.map((p) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); geo.setIndex(new THREE.BufferAttribute(p.idx, 1)); geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 })); tone(mesh.material, 0); group.add(mesh); return { id: p.id, mesh, muscle: p.id !== 'base' && p.id !== 'skin' } })
  let dirty = true, raf = 0, prev = performance.now(); const s = { yaw: 0, vel: 0, target: null, tilt: 0, drag: false, moved: false, x: 0, y: 0 }
  api.current.paint = (levels) => { faces.forEach((f) => { if (f.muscle) tone(f.mesh.material, levels[f.id] || 0) }); dirty = true }
  api.current.go = (a) => { s.target = a === 0 ? Math.round(s.yaw / 360) * 360 : Math.round((s.yaw - 180) / 360) * 360 + 180; dirty = true }
  const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); cam.position.set(0, 0, Math.max(8.6 / t, 4 / t / cam.aspect) + 1.5); cam.updateProjectionMatrix(); dirty = true }
  resize(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; ro && ro.observe(el)
  const pick = (e) => { const r = dom.getBoundingClientRect(); group.updateMatrixWorld(true); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam)
    const h = ray.intersectObjects(faces.map((f) => f.mesh))[0], f = h && faces.find((q) => q.mesh === h.object); if (f && f.muscle) selRef.current(f.id) }
  const down = (e) => { s.drag = true; s.moved = false; s.x = e.clientX; s.y = e.clientY; s.vel = 0; s.target = null }
  const move = (e) => { if (!s.drag) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!s.moved && Math.abs(dx) < 6) return
    if (!s.moved) { s.moved = true; try { dom.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ } }
    s.yaw += dx * 0.6; s.vel = dx * 0.6 * 60; s.tilt = Math.max(-10, Math.min(10, s.tilt + dy * 0.08)); s.x = e.clientX; s.y = e.clientY; dirty = true }
  const up = (e) => { if (!s.drag) return; s.drag = false; if (!s.moved) pick(e); else if (Math.abs(s.vel) <= 25) s.target = nearest(s.yaw); dirty = true }
  const cancel = () => { s.drag = false; s.target = nearest(s.yaw); dirty = true }
  dom.addEventListener('pointerdown', down); dom.addEventListener('pointermove', move); dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', cancel)
  const tick = (t) => { raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (t - prev) / 1000); prev = t; let live = dirty
    if (s.drag) { s.vel *= Math.pow(0.0005, dt); live = true }
    else { if (s.target !== null) { s.vel += ((s.target - s.yaw) * 90 - s.vel * 14) * dt; s.yaw += s.vel * dt; live = true
        if (Math.abs(s.target - s.yaw) < 0.05 && Math.abs(s.vel) < 2) { s.yaw = s.target; s.vel = 0; s.target = null } }
      else if (Math.abs(s.vel) > 25) { s.yaw += s.vel * dt; s.vel *= Math.pow(0.04, dt); live = true; if (Math.abs(s.vel) <= 25) s.target = nearest(s.yaw) }
      else s.vel = 0
      if (Math.abs(s.tilt) > 0.02) { s.tilt *= Math.max(0, 1 - dt * 5); live = true } }
    if (!live) return
    group.rotation.set((s.tilt * Math.PI) / 180, (s.yaw * Math.PI) / 180, 0); rim.intensity = 2.2 + Math.min(2.5, Math.abs(s.vel) / 150); renderer.render(scene, cam); dirty = false }
  raf = requestAnimationFrame(tick)
  return () => { cancelAnimationFrame(raf); ro && ro.disconnect(); dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', cancel)
    faces.forEach((f) => { f.mesh.geometry.dispose(); f.mesh.material.dispose() }); renderer.dispose(); dom.remove() }
}

// Shows the CSS viewer (Fallback) while the model loads, and permanently if WebGL or the model file is unavailable.
export default forwardRef(function BodyModel3D({ levels, onSelect, Fallback }, ref) {
  const box = useRef(null), api = useRef({}), fb = useRef(null), sel = useRef(onSelect), [ready, setReady] = useState(false), lk = JSON.stringify(levels)
  sel.current = onSelect
  useEffect(() => { if (api.current.paint) api.current.paint(levels) }, [lk, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({ front: () => (ready ? api.current.go(0) : fb.current?.front()), back: () => (ready ? api.current.go(180) : fb.current?.back()) }), [ready])
  useEffect(() => { let dead = false, cleanup = null
    ;(async () => { try { const THREE = await import('three'); const c = await init(THREE, box.current, api, sel); if (dead) return c(); cleanup = c; setReady(true) } catch (e) { /* stay on the CSS viewer */ } })()
    return () => { dead = true; if (cleanup) cleanup() } }, [])
  return (<div className="m3d"><div ref={box} className="m3d-gl" style={{ visibility: ready ? 'visible' : 'hidden' }} />{!ready && <div className="m3d-fb"><Fallback ref={fb} levels={levels} onSelect={onSelect} /></div>}</div>)
})
