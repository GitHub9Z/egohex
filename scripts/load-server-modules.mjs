import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)

/** Resolve app TypeScript paths in Node scripts and isolated tests, without booting Next. */
export function loadServerModules(overrides = new Map()) {
  return registerHooks({
    resolve(id, context, next) {
      if (overrides.has(id)) return { shortCircuit: true, url: overrides.get(id) }
      const local = id.startsWith('@server/') ? new URL(id.slice(1), root)
        : id.startsWith('@/') ? new URL('src/' + id.slice(2), root)
        : id.startsWith('.') && context.parentURL?.startsWith(root.href) ? new URL(id, context.parentURL) : null
      if (local && !local.pathname.includes('/node_modules/')) {
        for (const suffix of ['.ts', '/index.ts']) {
          const url = local.href + suffix
          if (existsSync(fileURLToPath(url))) return { shortCircuit: true, url }
        }
      }
      return next(id, context)
    },
    load(url, context, next) {
      if (!url.startsWith(root.href) || !url.endsWith('.ts') || url.includes('/node_modules/')) return next(url, context)
      const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' })
      return { shortCircuit: true, format: 'module', source }
    },
  })
}
