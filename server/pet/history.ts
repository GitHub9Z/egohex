import { today } from './rewards'
import { redeemedGifts } from './cdk'
import { getDb } from '@server/db/mongo'
import { readRecord } from './records'
import { cardById } from '@/lib/starBeast'
import { rideById } from '@/lib/jetMounts'
import { bonusStars, roundSparks, type SparkEntry, type StarProgress } from '@/lib/starRewards'
import type { MyStarItem } from '@/types/events'
import type { TaskLedger } from './tasks'

export async function sparkHistory(userId: string, progress: StarProgress, events: MyStarItem[]) {
  const [gifts, pet, log] = await Promise.all([
    getDb().then((db) => redeemedGifts(db, userId)),
    readRecord(userId),
    (await getDb())
      .collection<
        TaskLedger & {
          runDays?: Record<string, number>
          drawTimes?: Record<string, string>
          slotEntries?: SparkEntry[]
        }
      >('star_progress')
      .findOne(
        { _id: userId },
        {
          projection: {
            interestEntries: 1,
            collected: 1,
            flights: 1,
            runDays: 1,
            drawTimes: 1,
            slotEntries: 1,
            treasureEntries: 1,
          },
        },
      ),
  ])
  const rows: SparkEntry[] = [
    ...(progress.mapIncome ?? []),
    ...(log?.interestEntries ?? []),
    ...(log?.treasureEntries ?? []),
    ...Object.values(log?.collected ?? {}),
    ...Object.values(log?.flights ?? {}),
  ]
  for (const g of gifts)
    if (g.sparks) rows.push({ title: 'CDK 兑换', at: g.redeemedAt!.toISOString(), amount: g.sparks })
  // Daily totals include legacy spins. Only summarize amounts not already itemized.
  const daily = { ...log?.runDays }
  for (const item of log?.slotEntries ?? []) {
    rows.push(item)
    const key = today(new Date(item.at)).date
    daily[key] = (daily[key] ?? 0) - item.amount
  }
  for (const [at, amount] of Object.entries(daily))
    if (amount > 0) rows.push({ title: '跑酷抽奖', at: log?.drawTimes?.[at] ?? at, amount })
  const prior = roundSparks(bonusStars(progress) - rows.reduce((s, r) => s + r.amount, 0))
  if (prior > 0) rows.push({ title: '历史奖励汇总', at: '', amount: prior })
  for (const { event } of events)
    rows.push({
      title: '首发 · ' + event.title,
      at: event.createdAt || event.eventDate || '',
      amount: event.firstReportSparks ?? 1,
      href: '/industry/events/' + encodeURIComponent(event.id),
    })
  for (const p of pet?.sales ?? []) rows.push({ title: '卖出 #' + p.setId, at: p.createdAt, amount: p.price })
  function debit(p: { price: number; createdAt: string }, title: string) {
    if (p.price) rows.push({ at: p.createdAt || '', title, amount: -p.price })
  }
  for (const p of pet?.purchases ?? []) debit(p, '买入 #' + p.setId)
  for (const p of pet?.packs ?? []) debit(p, p.items.length === 10 ? '十连开包' : '单次开包')
  for (const p of pet?.sparkRides ?? []) debit(p, '坐骑 · ' + rideById(p.ride)?.name)
  for (const p of pet?.scenes ?? []) debit(p, '背景 · ' + cardById(p.card)?.name)
  for (const p of [...(pet?.draws ?? []), ...(pet?.adoptions ?? []), ...(pet?.wardrobe ?? [])])
    debit(p, '装扮消费')
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}
