import { randomInt } from 'node:crypto'
import { chatJsonCompletion } from '@server/llm/chatJson'
import type { GameDoc, GameType } from '@/types/post'

type Seed = Omit<GameDoc, 'type'>

const TURTLE_SEEDS: Seed[] = [
  {
    title: '雨夜的红伞',
    prompt: '雨夜，一个女人把伞借给陌生人，自己却站在雨里笑了。为什么？',
    answer: '那人是她失散多年的妹妹，她确认对方过得很好，高兴得忘了躲雨。',
    hint: '她们认识，而且关系很近。',
  },
  {
    title: '没有点亮的生日蜡烛',
    prompt: '生日会上，蛋糕端上来后，所有人突然安静地离开了。为什么？',
    answer: '这是为一位已经去世的朋友留的生日位，大家安静离开是不想打扰告别。',
    hint: '这场生日会并不完全是庆祝。',
  },
  {
    title: '最后一班地铁',
    prompt: '他每天坐最后一班地铁，却从不回家。为什么？',
    answer: '他是地铁检修员，收车后还要检查轨道。',
    hint: '他的工作和地铁有关。',
  },
]

const WORD_SEEDS: Seed[] = [
  { title: '猜一个词：今天吃什么', prompt: '答案是一个和聚餐有关的词。', answer: '火锅', hint: '一群人围着一个锅。', category: '饮食' },
  { title: '猜一个词：抬头就能看见', prompt: '答案是一个自然事物。', answer: '月亮', hint: '它会在夜里出现。', category: '自然' },
  { title: '猜一个词：续命神器', prompt: '答案是一个日常物品。', answer: '充电宝', hint: '手机没电时会想到它。', category: '数码' },
  { title: '猜一个词：成年人的默契', prompt: '答案是一个网络热词。', answer: '内卷', hint: '大家都很累，却没人敢先停。', category: '社会' },
  { title: '猜一个词：出门必备', prompt: '答案是一个和天气有关的物品。', answer: '雨伞', hint: '下雨时你会打开它。', category: '生活' },
]

const PEOPLE_SEEDS: Seed[] = [
  { title: '猜一个人：相对论的提出者', prompt: '我想了一位科学家，你可以问我 12 个是非题。', answer: '爱因斯坦', hint: '他提出过相对论。', category: '人物' },
  { title: '猜一个地方：红墙与宫门', prompt: '我想了一个中国地标，你可以问我 12 个是非题。', answer: '故宫', hint: '它在北京。', category: '地点' },
  { title: '猜一个动物：黑白配色', prompt: '我想了一种动物，你可以问我 12 个是非题。', answer: '熊猫', hint: '它主要吃竹子。', category: '动物' },
  { title: '猜一个物品：能装下整片海', prompt: '我想了一个物品，你可以问我 12 个是非题。', answer: '潜水艇', hint: '它可以在水下航行。', category: '物品' },
]

function pick<T>(list: T[]): T {
  return list[randomInt(list.length)]!
}

function clean(v: unknown, max: number): string {
  return String(v ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function fallback(type: GameType): GameDoc {
  const seed = type === 'turtle_soup' ? pick(TURTLE_SEEDS) : type === 'semantic_word' ? pick(WORD_SEEDS) : pick(PEOPLE_SEEDS)
  return { type, ...seed }
}

function normalize(type: GameType, raw: Partial<Record<keyof Seed, unknown>>): GameDoc | null {
  const title = clean(raw.title, 60)
  const prompt = clean(raw.prompt, 600)
  const answer = clean(raw.answer, 80)
  const hint = clean(raw.hint, 80)
  const category = clean(raw.category, 20)
  if (!title || !prompt || !answer) return null
  // 题目/提示里绝不能提前出现答案
  if (prompt.includes(answer) || (hint && hint.includes(answer))) return null
  return {
    type,
    title,
    prompt,
    answer,
    ...(hint ? { hint } : {}),
    ...(category ? { category } : {}),
  }
}

/** 生成一道可发布的小游戏；LLM 不可用时使用内置题库，保证发布不失败 */
export async function generateGame(type: GameType, topicRaw?: string): Promise<GameDoc> {
  const topic = clean(topicRaw, 80)
  const system =
    type === 'turtle_soup'
      ? '你是海龟汤出题人。创作一个适合社交平台、答案出人意料但逻辑自洽的微型海龟汤。只输出 JSON：{"title":"短标题","prompt":"给玩家的谜面，不能包含答案","answer":"完整汤底","hint":"一句提示，不能包含答案"}。'
      : type === 'semantic_word'
        ? '你是猜词游戏出题人。选择一个常见、具体、适合中文语义猜测的词语作为答案。只输出 JSON：{"title":"短标题","prompt":"一句不泄题的背景","answer":"词语本身","category":"分类","hint":"一句不直接包含答案的提示"}。'
        : '你是“二十问”游戏主持人。想一个著名人物、地点、动物或物品作为答案。只输出 JSON：{"title":"短标题","prompt":"告诉玩家你想到的是人物/地点/动物/物品中的哪一类，但不能泄题","answer":"具体答案","category":"分类","hint":"一句不直接包含答案的提示"}。'
  const raw = await chatJsonCompletion<Partial<Record<keyof Seed, unknown>>>(
    system,
    `主题/偏好：${topic || '随机，尽量有趣且大众可玩'}`,
    { temperature: 0.9, maxTokens: 700, purpose: 'game_generate' },
  )
  const generated = raw ? normalize(type, raw) : null
  return generated ?? fallback(type)
}
