import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// Lists every built file inside sw.js, so the whole app opens offline after the first visit
const precache = () => { let dir = ''; return {
  name: 'precache', apply: 'build',
  configResolved(c) { dir = resolve(c.root, c.build.outDir) },
  closeBundle() {
    const sw = join(dir, 'sw.js'); if (!existsSync(sw)) return
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)]))
    const files = walk(dir).map((f) => '/' + relative(dir, f).split('\\').join('/')).filter((f) => !/\/(sw\.js|index\.html|manifest\.json)$|\.md$|\.map$/.test(f))
    writeFileSync(sw, `self.__PRECACHE = ${JSON.stringify(files)}\n` + readFileSync(sw, 'utf8'))
  },
} }
export default defineConfig({ plugins: [react(), precache()], build: { chunkSizeWarningLimit: 1000 } })
