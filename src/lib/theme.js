// Reads a design token as a plain color, for places where CSS variables do not reach (WebGL, SVG images).
const cache = {}
export const token = (name) => (cache[name] = cache[name] || getComputedStyle(document.documentElement).getPropertyValue(name).trim())
