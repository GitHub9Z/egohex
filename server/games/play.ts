import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { embedTexts } from '@server/search/embedding'
import { getPost } from '@server/social/posts'
import { getContestDoc, markSolved, recordAttempt } from './contest'
import { guessHint, scoreGuess } from './score'
import type { ClientPost, GameDoc, PostDoc } from '@/types/post'

export type GameTurn = { role: 'user' | 'host'; text: string }

export async function loadGame(postId: string, viewerId: string | null): Promise<{ post: ClientPost; game: GameDoc }> {
  const post = await getPost(postId, viewerId)
  if (post.kind !== 'game') fail(404, '这不是一个游戏')
  const db = await getDb()
  const doc = await db.collection<PostDoc>('posts').findOne({ id: postId, deletedAt: { $exists: false } })
  if (!doc?.game) fail(404, '游戏不存在')
  return { post, game: doc.game }
}

function cleanQuestion(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
}

function scrub(text: string, answer: string): string {
  if (!answer) return text
  return text.split(answer).join('（答案暂不公开）').slice(0, 240)
}

async function answerWithLlm(game: GameDoc, question: string, history: GameTurn[], postTitle: string) {
  const recent = history
    .slice(-8)
    .map((t) => `${t.role === 'user' ? '玩家' : '主持人'}：${t.text}`)
    .join('\n')
  const system =
    game.type === 'turtle_soup'
      ? `你是海龟汤主持人。汤底是：${game.answer}。玩家只能问是非题；你要判断问题并给出简短回应，绝不能直接说出汤底。只输出 JSON：{"verdict":"是|否|无关|接近|正确","reply":"一句简短回应","solved":false}。`
       : `你是“二十问”主持人。你心里想的是：${game.answer}。玩家最多问 12 个是非题；只回答与这个答案相关的是非判断，不能直接说出答案。只输出 JSON：{"verdict":"是|否|无关|接近|正确","reply":"一句简短回应","solved":false,"closeness":0}。closeness 是玩家当前问题距离答案的接近度 0-100。`
  const data = await chatJsonCompletion<{ verdict?: string; reply?: string; solved?: boolean; closeness?: number }>(
    system,
    `游戏标题：${postTitle}\n${recent ? `之前的对话：\n${recent}\n` : ''}玩家新问题：${question}`,
    { temperature: 0.2, maxTokens: 280, purpose: 'game_play' },
  )
  if (!data?.reply) return null
  const verdict = ['是', '否', '无关', '接近', '正确'].includes(String(data.verdict)) ? String(data.verdict) : '无关'
  const solved = Boolean(data.solved) || verdict === '正确'
  const closeness = Math.max(0, Math.min(100, Math.round(Number(data.closeness ?? 0))))
  return { verdict, reply: scrub(String(data.reply), game.answer), solved, closeness }
}

export async function askGame(
  postId: string,
  viewerId: string | null,
  questionRaw: unknown,
  historyRaw: unknown,
): Promise<{ verdict: string; reply: string; solved: boolean; closeness: number; hint?: string }> {
  const question = cleanQuestion(questionRaw)
  if (!question) fail(400, '先写一个问题')
  const { post, game } = await loadGame(postId, viewerId)
  if (game.type === 'semantic_word') fail(400, '这个游戏请直接猜词')
  const history: GameTurn[] = Array.isArray(historyRaw)
    ? historyRaw
        .filter((x): x is GameTurn => Boolean(x) && typeof (x as GameTurn).text === 'string')
        .map((x) => ({ role: x.role === 'host' ? 'host' : 'user', text: String(x.text).slice(0, 200) }))
    : []
  await recordAttempt(postId, viewerId)
  const llm = await answerWithLlm(game, question, history, post.title ?? game.title)
  if (llm) {
    if (llm.solved) await markSolved(postId, viewerId)
    return { ...llm, ...(game.hint ? { hint: game.hint } : {}) }
  }

  const target = game.answer.replace(/\s/g, '')
  const q = question.replace(/\s/g, '')
  const solved = Boolean(target && q.includes(target))
  if (solved) await markSolved(postId, viewerId)
  return {
    verdict: solved ? '正确' : '无关',
    reply: solved ? '猜中了！' : 'AI 主持人暂时离线，先看看提示，稍后再试。',
    solved,
    closeness: solved ? 100 : 0,
    ...(game.hint ? { hint: game.hint } : {}),
  }
}

export { cosine, scoreGuess, guessHint } from './score'

export async function guessWord(postId: string, viewerId: string | null, guessRaw: unknown) {
  const guess = String(guessRaw ?? '').replace(/\s+/g, '').trim().slice(0, 20)
  if (!guess) fail(400, '先输入一个词')
  const { game } = await loadGame(postId, viewerId)
  if (game.type !== 'semantic_word') fail(400, '这个游戏不支持猜词')
  await recordAttempt(postId, viewerId)
  const vectors = await embedTexts([game.answer, guess], {
    purpose: 'game_semantic_embed',
    meta: { postId, userId: viewerId },
  })
  const pair = vectors?.[0] && vectors[1] ? ([vectors[0], vectors[1]] as [number[], number[]]) : undefined
  const score = scoreGuess(game.answer, guess, pair)
  if (score >= 95) await markSolved(postId, viewerId)
  return {
    score,
    matched: score >= 95,
    hint: guessHint(score),
    category: game.category,
    answerLength: [...game.answer].length,
  }
}

export async function revealGame(postId: string, viewerId: string | null) {
  const contest = await getContestDoc(postId)
  if (contest?.status === 'open') fail(403, '比赛进行中不能看答案')
  const { game } = await loadGame(postId, viewerId)
  return { answer: game.answer, hint: game.hint, title: game.title }
}
