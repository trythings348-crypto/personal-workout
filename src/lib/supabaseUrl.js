// The only place where Supabase addresses are cleaned and joined.

// "https://abc.supabase.co/rest/v1/" -> "https://abc.supabase.co". Accepts any pasted form of the project URL.
export const normalizeSupabaseUrl = (raw) => {
  const u = String(raw ?? '').trim().replace(/\/+$/, '').replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '')
  return u && !/^https?:\/\//i.test(u) ? 'https://' + u : u
}
export const isValidSupabaseUrl = (u) => { try { return !!new URL(u).hostname && /^https?:$/.test(new URL(u).protocol) } catch { return false } }

// restUrl(base, 'daily_metrics', 'on_conflict=date') -> base/rest/v1/daily_metrics?on_conflict=date
export const restUrl = (base, table, query = '') => `${normalizeSupabaseUrl(base)}/rest/v1/${String(table).replace(/^\/+/, '')}${query ? '?' + query : ''}`

// Last check on every outgoing request: exactly one /rest/v1/ and no double slashes in the path. The query is left alone.
export const cleanRequestUrl = (raw) => {
  const u = new URL(String(raw))
  u.pathname = u.pathname.replace(/\/{2,}/g, '/').replace(/(\/rest\/v1)+(?=\/|$)/gi, '/rest/v1')
  return u.toString()
}
