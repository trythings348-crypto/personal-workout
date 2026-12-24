import { useEffect, useLayoutEffect, useState } from 'react'

// ---------- Preferences stored on this phone ----------
const KEY = 'wos-prefs', DEFAULTS = { wake: true, sound: true }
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
