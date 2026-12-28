// Outbox for cloud writes. Each write is stored on the phone first and removed only after Supabase confirms it.
// A newer write with the same key replaces the older one (for example two edits of one template).
import { safeSet } from './lib/storage.js'

const LS = 'wos-queue'
const onPhone = () => { try { return JSON.parse(localStorage.getItem(LS)) || [] } catch { return [] } }
let memory = null // the full queue while the phone cannot store it; null when the phone's copy is complete
const read = () => memory || onPhone()
const write = (l) => {
  if (safeSet(LS, JSON.stringify(l))) { memory = null; return }
  memory = l // still sent to Supabase from here while the app is open
  // Take finished items off the phone's copy, so a reload cannot send old data again. An older version of a waiting item stays as a safety net.
  const ids = new Set(l.map((o) => o.id)), keys = new Set(l.map((o) => o.key)), old = onPhone(), keep = old.filter((o) => ids.has(o.id) || keys.has(o.key))
  if (keep.length < old.length) try { localStorage.setItem(LS, JSON.stringify(keep)) } catch { /* nothing more can be done */ }
}
// Items that exist only in memory and are lost if the app closes before they sync
const unsavedIds = () => { if (!memory) return []; const ids = new Set(onPhone().map((o) => o.id)); return memory.filter((o) => !ids.has(o.id)).map((o) => o.id) }
export const persistQueue = () => { if (memory) { write(memory); emit() } return !memory }
const subs = new Set()
let senders = {}, running = null, lastError = ''

export const isNetworkError = (e) => (typeof navigator !== 'undefined' && navigator.onLine === false) || (!e?.code && /fetch|load failed|network|abort|timed? ?out/i.test(String(e?.message || e)))
export const setSenders = (s) => { senders = s }
export const queueInfo = () => ({ items: read(), busy: !!running, error: lastError, unsaved: unsavedIds() })
export const onQueue = (fn) => { subs.add(fn); return () => subs.delete(fn) }
const emit = () => { const i = queueInfo(); subs.forEach((f) => f(i)) }

const results = new Map() // op id -> true | 'device'
async function run() {
  const tried = new Set()
  for (;;) {
    const op = read().find((o) => !tried.has(o.id)); if (!op) return
    tried.add(op.id)
    try {
      const r = await senders[op.type](op.args, op.tries || 0)
      results.set(op.id, r === 'device' ? 'device' : true); lastError = ''
      write(read().filter((o) => o.id !== op.id)); emit()
    } catch (e) {
      lastError = e?.message || 'Unknown error'
      write(read().map((o) => (o.id === op.id ? { ...o, tries: (o.tries || 0) + 1, error: lastError } : o))); emit()
      if (isNetworkError(e)) { lastError = 'No connection'; return } // no point trying the rest now
    }
  }
}
export const flushQueue = async () => {
  while (running) await running
  if (!read().length) return
  running = run().finally(() => { running = null; emit() }); emit()
  await running
}
export const addToQueue = (type, key, label, args) => {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), old = read().find((o) => o.key === key)
  write([...read().filter((o) => o.key !== key), { id, type, key, label, args, tries: old?.tries || 0, at: new Date().toISOString() }]); emit(); return id
}
// Resolves to true (synced), 'device' (optional table missing, kept on the phone) or an error message (still queued)
export const send = async (type, key, label, args) => {
  const id = addToQueue(type, key, label, args); await flushQueue()
  const r = results.get(id); results.delete(id)
  return r || lastError || 'Waiting to sync'
}
