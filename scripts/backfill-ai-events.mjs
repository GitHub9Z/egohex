/**
 * 通过线上 cron 回填原 AI / 行业自动化账号未进时间轴的博客事件。
 *
 * 用法：
 *   BASE_URL=https://www.egohex.com CRON_SECRET=xxx node scripts/backfill-ai-events.mjs
 *   BASE_URL=... CRON_SECRET=... node scripts/backfill-ai-events.mjs --limit=40
 *
 * 部署后也会在首次连库时自动异步回填；本脚本用于手动催跑或补跑。
 */
import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
config({ path: path.join(root, '.env') })
config({ path: path.join(root, '.env.local') })

const base = (process.env.BASE_URL || 'https://www.egohex.com').replace(/\/$/, '')
const secret = process.env.CRON_SECRET?.trim()
const limitArg = process.argv.find((a) => a.startsWith('--limit='))
const limit = Number(limitArg?.slice('--limit='.length) || process.env.BACKFILL_LIMIT || 80)

if (!secret) {
  console.error('需要 CRON_SECRET（与线上一致）')
  process.exit(1)
}

let rounds = 0
const total = { scanned: 0, recorded: 0, skipped: 0, failed: 0 }
while (rounds < 50) {
  rounds += 1
  const res = await fetch(`${base}/api/cron/backfill-events?limit=${limit}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}` },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('请求失败', res.status, body)
    process.exit(1)
  }
  console.log(`round ${rounds}`, body)
  total.scanned += Number(body.scanned) || 0
  total.recorded += Number(body.recorded) || 0
  total.skipped += Number(body.skipped) || 0
  total.failed += Number(body.failed) || 0
  if (!body.scanned || !body.remaining) break
}
console.log('done', total)
