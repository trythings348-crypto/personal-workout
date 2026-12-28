import { useEffect, useLayoutEffect, useState } from 'react'

// ---------- Preferences stored on this phone ----------
const KEY = 'wos-prefs', DEFAULTS = { wake: true, sound: true, garminAutoSync: true }
export const getPrefs = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULTS } }
export function usePrefs() {
  const [p, setP] = useState(getPrefs)
  return [p, (patch) => { const n = { ...getPrefs(), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* private mode */ } setP(n); window.dispatchEvent(new Event('wos-prefs')) }]
}

// ---------- Rest timer sound. iOS allows audio only after a tap, so ticking a set unlocks it. ----------
let ctx = null
export const unlockAudio = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume() } catch { /* no audio */ } }
export const beep = () => {
  if (!getPrefs().sound || !ctx || ctx.state !== 'running') return
  ;[0, 0.22, 0.44].forEach((d, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + d
    o.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + (i === 2 ? 0.4 : 0.16))
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.45) })
}

// ---------- Keep the screen on during a workout ----------
export function useWakeLock(active) {
  const [on, setOn] = useState(() => getPrefs().wake)
  useEffect(() => { const f = () => setOn(getPrefs().wake); window.addEventListener('wos-prefs', f); return () => window.removeEventListener('wos-prefs', f) }, [])
  useEffect(() => {
    if (!active || !on || !navigator.wakeLock) return undefined
    let lock = null, off = false
    const get = async () => { if (off || document.visibilityState !== 'visible' || (lock && !lock.released)) return; try { const l = await navigator.wakeLock.request('screen'); if (off) l.release(); else lock = l } catch { /* low battery or unsupported */ } }
    get(); document.addEventListener('visibilitychange', get)
    return () => { off = true; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}) }
  }, [active, on])
}

// ---------- Stop the page behind a sheet from scrolling (position: fixed is the only way iOS respects) ----------
let locks = 0, saved = 0
export function useScrollLock() {
  useLayoutEffect(() => {
    if (!locks++) { saved = window.scrollY; Object.assign(document.body.style, { position: 'fixed', top: -saved + 'px', left: '0', right: '0' }) }
    return () => { if (!--locks) { Object.assign(document.body.style, { position: '', top: '', left: '', right: '' }); window.scrollTo(0, saved) } }
  }, [])
}
export const scrollTop = () => { saved = 0; if (locks) document.body.style.top = '0px'; else window.scrollTo(0, 0) }

// ---------- App updates ----------
export function useUpdate() {
  const [reg, setReg] = useState(() => window.__wosUpdate || null)
  useEffect(() => { const f = () => setReg(window.__wosUpdate || null); window.addEventListener('wos-update', f); return () => window.removeEventListener('wos-update', f) }, [])
  return reg && (() => { navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true }); reg.waiting?.postMessage({ type: 'activate' }) })
}

// ---------- iPhone keyboard ----------
const typing = () => { const e = document.activeElement; return e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !['file', 'checkbox', 'radio', 'range'].includes(e.type))) ? e : null }
let dismissed = 0
export const justDismissed = () => Date.now() - dismissed < 500 // the tap that closed the keyboard must not also close the sheet
// Keeps --kb equal to the keyboard height, scrolls the focused field clear of the keyboard, and closes the keyboard on a tap beside the fields
export function useKeyboard() {
  useEffect(() => {
    const v = window.visualViewport, root = document.documentElement; let open = false, t = 0, down = null
    const show = () => { const e = typing(); if (!e || e.type === 'date' || e.type === 'time') return
      // scrollIntoView would center in the whole screen, keyboard included, so the free area is measured here
      const box = e.closest('.sheet-body, .full-body'), dock = !box && document.querySelector('.dock'), r = e.getBoundingClientRect(), top = (v ? v.offsetTop : 0) + 64, floor = (v ? v.offsetTop + v.height : window.innerHeight) - (document.body.classList.contains('stepping') ? 76 : 12) - (dock ? dock.offsetHeight : 0)
      if (r.top >= top && r.bottom <= floor && !(open && e.tagName === 'TEXTAREA')) return
      const by = Math.min(r.top - top, (r.top + r.bottom - top - floor) / 2), calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; if (Math.abs(by) > 8) (box || window).scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' }) }
    const later = () => { clearTimeout(t); t = setTimeout(show, 320) } // after the keyboard animation
    const size = () => { if (v.scale > 1.01) return; const was = open; open = window.innerHeight - v.height > 60 // smaller changes are browser bars
      const kb = open ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0; root.style.setProperty('--kb', kb + 'px'); document.body.classList.toggle('kb', open); if (open && !was) later() }
    const press = (e) => { down = { x: e.clientX, y: e.clientY } }
    const lift = (e) => { const el = typing(), o = down; down = null; if (!el || !o || Math.hypot(e.clientX - o.x, e.clientY - o.y) > 10 || e.target.closest?.('input, textarea, select, button, label, a, [role="toolbar"]')) return; dismissed = Date.now(); el.blur() }
    v?.addEventListener('resize', size); v?.addEventListener('scroll', size); document.addEventListener('focusin', later); document.addEventListener('pointerdown', press, true); document.addEventListener('pointerup', lift, true)
    return () => { clearTimeout(t); v?.removeEventListener('resize', size); v?.removeEventListener('scroll', size); document.removeEventListener('focusin', later); document.removeEventListener('pointerdown', press, true); document.removeEventListener('pointerup', lift, true) }
  }, [])
}
