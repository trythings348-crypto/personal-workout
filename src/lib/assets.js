// Files in public/anatomy. A single-file build can embed them through window.__ASSETS.
export const asset = (name) => (typeof window !== 'undefined' && window.__ASSETS?.[name]) || '/anatomy/' + name
