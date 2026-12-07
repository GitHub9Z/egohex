/**
 * 防止 package-lock.json 里出现公司内网 / 私有 registry 地址：
 * ECS 的 docker build 解析不到这类域名，会让部署在 npm ci 阶段直接失败。
 */
import { readFileSync } from 'node:fs'

const ALLOWED = new Set(['registry.npmmirror.com', 'registry.npmjs.org'])
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'))
const bad = []

for (const [name, pkg] of Object.entries(lock.packages ?? {})) {
  const resolved = pkg?.resolved
  if (!resolved) continue
  try {
    const host = new URL(resolved).hostname
    if (!ALLOWED.has(host)) bad.push(`${name || '(root)'} -> ${host}`)
  } catch {
    bad.push(`${name || '(root)'} -> ${resolved}`)
  }
}

if (bad.length) {
  console.error('package-lock.json 存在非公共 registry 地址，ECS 构建会失败：')
  for (const line of bad.slice(0, 20)) console.error('  ' + line)
  if (bad.length > 20) console.error(`  …共 ${bad.length} 条`)
  process.exit(1)
}
console.log('lockfile registry OK')
