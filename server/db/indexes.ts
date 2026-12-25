import { ensureMentorIndexes } from '../minigame/mentors'
import { ensureIncomeRevision, ensureRetunedDefaults } from '../minigame/balance'
import { ensureLandIndex } from '../minigame/ports'
import { backfillWechatLogs } from '../minigame/runLog'
import { TRACKS } from '@/lib/jetRun'
import { ensureInfluenceLedger } from '../influence/ledger'
import { ensureCourseIndexes } from '../courses/indexes'
import { ensureOfficialCourses } from '../courses/official'
import { ensureMessageStore } from './messageStore'
import type { Db } from 'mongodb'

const STAR_OWNER_MIGRATION = 'star-owner-fields-v1'
const RETIRE_AI_PERSONA_MIGRATION = 'retire-ai-persona-v1'

/** 取消 AI 人设概念：清名片标记、停用人设日报任务、删专用索引 */
async function retireAiPersonaConcept(db: Db): Promise<void> {
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (await migrations.findOne({ _id: RETIRE_AI_PERSONA_MIGRATION })) {
    await db.collection('user_cards').dropIndex('isAiPersona_1').catch(() => {})
    return
  }
  await db.collection('user_cards').updateMany(
    { $or: [{ isAiPersona: { $exists: true } }, { aiPersonaPrompt: { $exists: true } }] },
    { $unset: { isAiPersona: '', aiPersonaPrompt: '' } },
  )
  await db.collection('automation_tasks').updateMany(
    { kind: 'persona', enabled: true },
    { $set: { enabled: false, updatedAt: new Date().toISOString() } },
  )
  await db.collection('user_cards').dropIndex('isAiPersona_1').catch(() => {})
  await migrations.updateOne(
    { _id: RETIRE_AI_PERSONA_MIGRATION },
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  )
}

/** 把历史 firstWitness* 字段迁到 starOwner*；可重试，避免环依赖不放在 events.ts */
async function ensureStarOwnerFields(db: Db): Promise<void> {
  const events = db.collection('industry_events')
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')
  if (!(await migrations.findOne({ _id: STAR_OWNER_MIGRATION }))) {
    await events.updateMany(
      { firstWitnessId: { $exists: true }, starOwnerId: { $exists: false } },
      {
        $rename: {
          firstWitness: 'starOwner',
          firstWitnessId: 'starOwnerId',
          firstWitnessName: 'starOwnerName',
          firstWitnessImage: 'starOwnerImage',
        },
      },
    )
    await events.updateMany(
      { firstWitnessId: { $exists: true } },
      { $unset: { firstWitness: '', firstWitnessId: '', firstWitnessName: '', firstWitnessImage: '' } },
    )
    await events.dropIndex('firstWitnessId_1').catch(() => {})
    await migrations.updateOne(
      { _id: STAR_OWNER_MIGRATION },
      { $setOnInsert: { completedAt: new Date() } },
      { upsert: true },
    )
  }
  await events.createIndex({ starOwnerId: 1 })
}

export async function ensureDbIndexes(db: Db) {
  // 一个手机号可绑定多个账号：先移除历史唯一索引（存在才删），再建普通索引
await db.collection('users').dropIndex('phone_1').catch(() => {})
await db.collection('users').createIndex({ phone: 1 })
  await db.collection('users').createIndex({ id: 1 })
  await db.collection('minigame_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('minigame_players').createIndex({ pilot: 1 }, { unique: true })
  await ensureLandIndex(db)
  await ensureMentorIndexes(db)
  await ensureIncomeRevision(db)
  await ensureRetunedDefaults(db)
  await db.collection('minigame_players').createIndex({ retired: 1 }, { sparse: true })
  await db.collection('minigame_players').createIndex({ activeAt: -1, pilot: 1 })
  for (const i of TRACKS.keys()) {
    const key = 'scores.t' + i
    await db.collection('minigame_players').createIndex(
      { [key]: -1, pilot: 1 },
      { partialFilterExpression: { [key]: { $gt: 0 } } },
    )
  }
  await db.collection('star_progress').createIndex({ 'recordShares.holder': 1 }, { sparse: true })
  for (const i of TRACKS.keys()) {
    const key = 'mapBests.t' + i
    await db.collection('star_progress').createIndex(
      { [key + '.meters']: -1, [key + '.at']: 1, _id: 1 },
      { partialFilterExpression: { [key + '.meters']: { $gt: 0 } } },
    )
  }
  await db.collection('users').createIndex({ createdAt: -1, id: 1 })
  await db.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true })
  await db.collection('sessions').createIndex({ token: 1 }, { unique: true })
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('otp_codes').createIndex({ phone: 1 }, { unique: true })
  await db.collection('otp_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('user_cards').createIndex({ userId: 1 }, { unique: true })
  await db.collection('user_pets').createIndex({ userId: 1 }, { unique: true })
  // Immutable mint receipts keep the combination reserved after every resale.
  await db.collection('user_pets').createIndex({ 'packs.items.parts': 1 }, { unique: true, sparse: true })
  await db.collection('user_pets').createIndex({ 'sets.id': 1 }, { unique: true, partialFilterExpression: { 'sets.id': { $type: 'string' } } })
  await db.collection('user_pets').createIndex({ 'sets.listing.id': 1 }, { sparse: true })
  await db.collection('user_pets').createIndex({ 'sales.setId': 1 }, { sparse: true })
  await db.collection('user_cards').createIndex({ isPublicAccount: 1 })
  await retireAiPersonaConcept(db)
  await db.collection('searches').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('invites').createIndex({ token: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1, userHigh: 1 }, { unique: true })
  await db.collection('connections').createIndex({ userLow: 1 })
  await db.collection('connections').createIndex({ userHigh: 1 })
  await db.collection('dm_reads').createIndex({ userId: 1, peerId: 1 }, { unique: true })
  await db.collection('dm_requests').createIndex({ userLow: 1, userHigh: 1 }, { unique: true })
  await db.collection('dm_requests').createIndex({ toId: 1, status: 1, updatedAt: -1 })
  await db.collection('synthetic_persona_cache').createIndex({ searcherId: 1, fingerprint: 1, createdAt: -1 })
  await db.collection('push_subscriptions').createIndex({ userId: 1, endpoint: 1 }, { unique: true })
  await db.collection('push_subscriptions').createIndex({ userId: 1 })
  await db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('user_blocks').createIndex({ blockerId: 1, blockedId: 1 }, { unique: true })
  await db.collection('user_blocks').createIndex({ blockedId: 1 })
  await db.collection('follows').createIndex({ followerId: 1, followeeId: 1 }, { unique: true })
  await db.collection('follows').createIndex({ followeeId: 1, createdAt: -1 })
  await ensureMessageStore(db)
  await db.collection('uploads').createIndex({ id: 1 }, { unique: true })
  await db.collection('uploads').createIndex({ ownerId: 1, createdAt: -1 })
  await db.collection('posts').createIndex({ id: 1 }, { unique: true })
  await db.collection('industry_events').createIndex({ id: 1 })
  await db.collection('industry_events').createIndex({ industryId: 1, eventDate: -1 })
  await db.collection('industry_events').createIndex({ industryIds: 1, eventDate: -1, createdAt: -1, id: -1 })
  await db.collection('industry_events').createIndex({ eventDate: 1, eventType: 1 })
  await db.collection('industry_events').createIndex({ sourcePostId: 1 }, { unique: true, sparse: true })
  await db.collection('user_cards').createIndex({ industryId: 1, userId: 1 })
  await db.collection('posts').createIndex({ 'industryWork.next': 1 }, { sparse: true })
  await db.collection('posts').createIndex({ eventIndustryIds: 1, visibility: 1, createdAt: -1, id: -1 })
  await db.collection('post_views').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('industry_feed_pages').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('posts').createIndex({ industryIds: 1, visibility: 1, createdAt: -1, id: -1 })
  await ensureStarOwnerFields(db)
  // 动态导入，避免 indexes ↔ events 静态环依赖
  await import('../industry/events')
    .then(async (m) => {
      await m.clampOversizedEventImpacts(db)
      await m.mergeDuplicateIndustryEvents(db)
    })
    .catch((e) => console.error('[events] industry repair failed', e))
  await db.collection('llm_call_logs').createIndex({ createdAt: -1, _id: -1 })
  await db.collection('llm_call_logs').createIndex({ purpose: 1, createdAt: -1 })
  await db.collection('llm_call_logs').createIndex({ status: 1, createdAt: -1 })
  // 日志按 expiresAt 保留约 45 天
  await db.collection('llm_call_logs').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('industry_events').createIndex({ dedupeKey: 1 }, { unique: true, sparse: true })
  await db.collection('event_evidence').createIndex({ authorId: 1, createdAt: 1 })
  await db.collection('event_evidence').createIndex({ eventId: 1, postId: 1 }, { unique: true })
  await db.collection('event_views').createIndex({ key: 1 }, { unique: true })
  await db.collection('posts').createIndex({ authorId: 1, createdAt: -1 })
  await db.collection('posts').createIndex({ visibility: 1, createdAt: -1, id: -1 })
  await db.collection('posts').createIndex({ type: 1, 'service.status': 1, createdAt: -1 })
  await db.collection('posts').createIndex({ authorId: 1, 'tagClaim.status': 1 })
  await db.collection('post_likes').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('post_comments').createIndex({ authorId: 1, createdAt: -1 })
  await db.collection('post_likes').createIndex({ postId: 1, userId: 1 }, { unique: true })
  await db.collection('post_comments').createIndex({ postId: 1, createdAt: 1 })
  await db.collection('post_endorsements').createIndex({ postId: 1, userId: 1 }, { unique: true })
  await db.collection('post_views').createIndex({ postId: 1, viewerKey: 1 }, { unique: true })
  await db.collection('post_views').createIndex({ postId: 1, userId: 1 })
  await db.collection('agent_configs').createIndex({ userId: 1 }, { unique: true })
  await db.collection('agent_pauses').createIndex({ userId: 1, peerId: 1 }, { unique: true })
  // 历史日报缓存（已停用人设日报；索引保留以免旧数据写入冲突）
  await db.collection('daily_digest_cache').createIndex({ personaId: 1, dateKey: 1 }, { unique: true })
  await db.collection('jobs').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  // 用户自动化任务：一人最多几个；同一任务同一天只发一篇
  await db.collection('automation_tasks').createIndex({ userId: 1, createdAt: 1 })
  await db.collection('automation_tasks').createIndex({ enabled: 1 })
  await db.collection('automation_tasks').createIndex({ kind: 1, enabled: 1 })
  await db.collection('settings').createIndex({ at: -1 })
  await db.collection('automation_runs').createIndex({ taskId: 1, dateKey: 1 }, { unique: true })
  // 全链路埋点：按用户/类型/时间查
  await db.collection('analytics_events').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('analytics_events').createIndex({ type: 1, createdAt: -1 })
  await db.collection('analytics_events').createIndex({ createdAt: -1 })
  // --- 架构审计补充：鉴权、审核、引荐、去重 ---
  await db.collection('api_keys').createIndex({ hash: 1 }, { unique: true })
  await db.collection('api_keys').createIndex({ userId: 1, revokedAt: 1 })
  await db.collection('auth_tickets').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('reports').createIndex({ status: 1, createdAt: -1 })
  await db.collection('posts').createIndex({ authorId: 1, contentHash: 1, createdAt: -1 })
  await db.collection('push_devices').createIndex({ token: 1 }, { unique: true })
  await db.collection('push_devices').createIndex({ userId: 1, updatedAt: -1 })
  await db.collection('game_contests').createIndex({ postId: 1 }, { unique: true })
  await db.collection('game_contests').createIndex({ status: 1, endsAt: 1 })
  await db.collection('game_run_logs').createIndex({ startedAt: -1, _id: -1 })
  await db.collection('game_run_logs').createIndex({ userId: 1, startedAt: -1, _id: -1 })
  await db.collection('game_run_logs').createIndex({ startedAt: 1 }, { expireAfterSeconds: 90 * 86400 })
  await db.collection('game_run_logs').createIndex({ source: 1, startedAt: -1, _id: -1 })
  await backfillWechatLogs(db).catch(() => console.warn('[run-log] WeChat backfill pending'))
  await db.collection('game_entries').createIndex({ contestId: 1, userId: 1 }, { unique: true })
  await db.collection('game_entries').createIndex({ contestId: 1, attempts: 1, solvedAt: 1 })
  await db.collection('post_embeddings').createIndex({ postId: 1 }, { unique: true })
  await db.collection('find_match_events').createIndex({ postId: 1, userId: 1 }, { unique: true })
  await db.collection('career_events').createIndex({ userId: 1, type: 1, postId: 1, dayKey: 1 }, { unique: true })
  await db.collection('career_events').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('career_scores').createIndex({ userId: 1 }, { unique: true })
  await db.collection('career_scores').createIndex({ industryId: 1, score: -1 })
  await db.collection('career_scores').createIndex({ industryId: 1, authority: -1 })
  await db.collection('industry_embeddings').createIndex({ industryId: 1 }, { unique: true })
  await db.collection('reward_codes').createIndex({ redeemedBy: 1, redeemedAt: -1 }, { sparse: true })
  await db.collection('reward_codes').createIndex({ createdAt: -1 })
  await db.collection('career_task_claims').createIndex({ userId: 1, dateKey: 1, taskId: 1 }, { unique: true })
  await db.collection('career_task_claims').createIndex({ userId: 1, createdAt: -1 })
  await db.collection('posts').createIndex({ kind: 1, visibility: 1, createdAt: -1 })
  await db.collection('event_evidence').createIndex({ postId: 1 })
  await ensureInfluenceLedger(db)
  await ensureCourseIndexes(db)
  await ensureOfficialCourses(db)
}
