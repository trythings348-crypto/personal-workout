import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/app.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { VERSION } from './version.js'

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>)

// Offline support and controlled updates (production builds only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const versionOf = (sw) => new Promise((res) => { const c = new MessageChannel(); c.port1.onmessage = (e) => res(e.data); sw.postMessage({ type: 'version' }, [c.port2]); setTimeout(() => res(null), 1500) })
  const waiting = async (reg) => {
    if (!reg.waiting || !navigator.serviceWorker.controller) return
    // The page may already be the new version (pages load from the network first): then switch quietly
    if (await versionOf(reg.waiting) === VERSION) return reg.waiting?.postMessage({ type: 'activate' })
    window.__wosUpdate = reg; window.dispatchEvent(new Event('wos-update'))
  }
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js'); if (!reg) return; waiting(reg)
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') waiting(reg) }) })
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
    } catch { /* the app works without it */ }
  })
}
