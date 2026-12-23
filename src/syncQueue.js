// Outbox for cloud writes. Each write is stored on the phone first and removed only after Supabase confirms it.
// A newer write with the same key replaces the older one (for example two edits of one template).
const LS = 'wos-queue'
const read = () => { try { return JSON.parse(localStorage.getItem(LS)) || [] } catch { return [] } }
const write = (l) => { try { localStorage.setItem(LS, JSON.stringify(l)) } catch { /* storage full: the write is still attempted now */ } }
const subs = new Set()
let senders = {}, running = null, lastError = ''

export const isNetworkError = (e) => (typeof navigator !== 'undefined' && navigator.onLine === false) || (!e?.code && /fetch|load failed|network|abort|timed? ?out/i.test(String(e?.message || e)))
export const setSenders = (s) => { senders = s }
export const queueInfo = () => ({ items: read(), busy: !!running, error: lastError })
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
