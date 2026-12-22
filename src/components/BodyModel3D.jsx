import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FRONT_Z, BACK_Z, LEVEL_COLORS } from './AnatomyFigure.jsx'
import { buildBody, GW, GH } from './bodyGeometry.js'

const SRC = (v) => (typeof window !== 'undefined' && window.__ANATOMY && window.__ANATOMY[v]) || `/anatomy/body-${v}.png`
const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
const sample = (img) => { const c = document.createElement('canvas'); c.width = GW; c.height = GH; const x = c.getContext('2d'); x.drawImage(img, 0, 0, GW, GH); return x.getImageData(0, 0, GW, GH).data }
const nearest = (yaw) => Math.round(yaw / 180) * 180

function paintFace(ctx, Z, levels) {
  ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 880)
  Object.entries(Z).forEach(([id, shapes]) => { const lv = levels[id] || 0; if (!lv) return; const col = LEVEL_COLORS[lv]
    shapes.forEach((s) => { ctx.save(); ctx.translate(s.cx * 4, s.cy * 4); ctx.rotate((s.r * Math.PI) / 180); ctx.shadowColor = col; ctx.shadowBlur = 40; ctx.globalAlpha = 0.65; ctx.fillStyle = col
      ctx.beginPath(); ctx.ellipse(0, 0, s.rx * 4, s.ry * 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore() }) })
}

// Real WebGL viewer: the figure is a closed 3D shell (see bodyGeometry.js) wrapped with the two photos, lit by key, fill and rim lights.
async function init(THREE, el, api, selRef) {
  const [fi, bi] = await Promise.all([load(SRC('front')), load(SRC('back'))])
  const body = buildBody(THREE, sample(fi), sample(bi))
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); const dom = renderer.domElement
  dom.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;outline:none'; el.appendChild(dom)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 10, 4000), group = new THREE.Group(), ray = new THREE.Raycaster()
  scene.add(new THREE.AmbientLight(0xffffff, 0.6))
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-240, 320, 440); const fill = new THREE.DirectionalLight(0xdbe7ff, 0.55); fill.position.set(280, -120, 320)
  const rim = new THREE.DirectionalLight(0x5aa8ff, 1.2); rim.position.set(320, 120, -400); scene.add(key, fill, rim, group)
  const mk = (geo, img, Z) => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 880
    const glow = new THREE.CanvasTexture(cv); glow.colorSpace = THREE.SRGBColorSpace
    const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true
    const mat = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.2, roughness: 0.62, metalness: 0.12, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1 })
    return { mesh: new THREE.Mesh(geo, mat), cv, glow, Z } }
  const faces = [mk(body.front, fi, FRONT_Z), mk(body.back, bi, BACK_Z)]; faces.forEach((f) => group.add(f.mesh))
  let dirty = true, raf = 0, prev = performance.now(); const s = { yaw: 0, vel: 0, target: null, tilt: 0, drag: false, moved: false, x: 0, y: 0 }
  api.current.paint = (levels) => { faces.forEach((f) => { paintFace(f.cv.getContext('2d'), f.Z, levels); f.glow.needsUpdate = true }); dirty = true }
  api.current.go = (a) => { s.target = a === 0 ? Math.round(s.yaw / 360) * 360 : Math.round((s.yaw - 180) / 360) * 360 + 180; dirty = true }
  api.current.flip = () => { s.target = nearest(s.yaw) + 180; dirty = true }
  const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); cam.position.set(0, 0, Math.max((GH / 2 + 14) / t, (GW / 2 + 40) / t / cam.aspect)); cam.updateProjectionMatrix(); dirty = true }
  resize(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; ro && ro.observe(el)
  const pick = (e) => { const r = dom.getBoundingClientRect(); group.updateMatrixWorld(true); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam)
    const h = ray.intersectObjects(faces.map((f) => f.mesh))[0]; if (!h) return; const f = faces.find((q) => q.mesh === h.object), x = h.uv.x * 100, y = (1 - h.uv.y) * 220; let best = null, bd = 1.6
    Object.entries(f.Z).forEach(([id, shapes]) => shapes.forEach((q) => { const a = (q.r * Math.PI) / 180, dx = x - q.cx, dy = y - q.cy, v = Math.hypot((dx * Math.cos(a) + dy * Math.sin(a)) / q.rx, (-dx * Math.sin(a) + dy * Math.cos(a)) / q.ry); if (v < bd) { bd = v; best = id } }))
    if (best) selRef.current(best) }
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
    group.rotation.set((s.tilt * Math.PI) / 180, (s.yaw * Math.PI) / 180, 0); rim.intensity = 1.2 + Math.min(2.5, Math.abs(s.vel) / 150); renderer.render(scene, cam); dirty = false }
  raf = requestAnimationFrame(tick)
  return () => { cancelAnimationFrame(raf); ro && ro.disconnect(); dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', cancel)
    faces.forEach((f) => { f.mesh.geometry.dispose(); f.mesh.material.map.dispose(); f.glow.dispose(); f.mesh.material.dispose() }); renderer.dispose(); dom.remove() }
}

// Shows the CSS viewer (Fallback) while the model loads, and permanently if WebGL or the images are unavailable.
export default forwardRef(function BodyModel3D({ levels, onSelect, Fallback }, ref) {
  const box = useRef(null), api = useRef({}), fb = useRef(null), sel = useRef(onSelect), [ready, setReady] = useState(false), lk = JSON.stringify(levels)
  sel.current = onSelect
  useEffect(() => { if (api.current.paint) api.current.paint(levels) }, [lk, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({ front: () => (ready ? api.current.go(0) : fb.current?.front()), back: () => (ready ? api.current.go(180) : fb.current?.back()), flip: () => (ready ? api.current.flip() : fb.current?.flip()) }), [ready])
  useEffect(() => { let dead = false, cleanup = null
    ;(async () => { try { const THREE = await import('three'); const c = await init(THREE, box.current, api, sel); if (dead) return c(); cleanup = c; setReady(true) } catch (e) { /* stay on the CSS viewer */ } })()
    return () => { dead = true; if (cleanup) cleanup() } }, [])
  return (<div className="m3d"><div ref={box} className="m3d-gl" style={{ visibility: ready ? 'visible' : 'hidden' }} />{!ready && <div className="m3d-fb"><Fallback ref={fb} levels={levels} onSelect={onSelect} /></div>}</div>)
})
