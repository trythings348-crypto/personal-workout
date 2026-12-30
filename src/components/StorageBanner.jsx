import { useEffect, useState } from 'react'
import { onStorage, storageState } from '../lib/storage.js'

// Shown on every screen while something could not be written to this phone
export default function StorageBanner({ cloud, unsaved, busy, onRetry, onExport }) {
  const [s, setS] = useState(storageState)
  useEffect(() => { setS(storageState()); return onStorage(setS) }, [])
  if (!s.failing) return null
  const why = s.full ? 'Phone storage full' : 'This phone cannot save data'
  return <div className="storage" role="alert"><b>{why} — {cloud ? 'keep app open to sync or export backup' : 'keep app open and export a backup'}</b>
    <small>{cloud ? (unsaved ? `${unsaved} change${unsaved === 1 ? ' is' : 's are'} only in memory and will be lost if the app closes before syncing.` : 'Nothing is waiting to sync, but new data is not kept on this phone.') : 'New changes are only in memory and will be lost if the app closes.'}</small>
    <div><button className="slim" disabled={busy} onClick={onRetry}>{busy ? 'Syncing...' : cloud ? 'Sync now' : 'Try again'}</button><button className="slim" onClick={onExport}>Export backup</button></div></div>
}
