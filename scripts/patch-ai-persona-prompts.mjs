#!/usr/bin/env node
/** 仅更新库中 AI 人设的 aiPersonaPrompt（不重灌全库） */
import dotenv from 'dotenv'
import { MongoClient } from 'mongodb'
import { AI_PERSONA_SEEDS } from './ai-personas-seed.mjs'
import { buildAiPersonaPrompt } from './ai-persona-prompts.mjs'

dotenv.config({ path: '.env.local' })
dotenv.config()

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/egohex'

const nameToPrompt = new Map(AI_PERSONA_SEEDS.map((p) => [p.displayName, buildAiPersonaPrompt(p)]))

const client = new MongoClient(uri)
await client.connect()
const db = client.db()
let n = 0
const cursor = db.collection('user_cards').find({ isAiPersona: true })
while (await cursor.hasNext()) {
  const card = await cursor.next()
  const prompt = nameToPrompt.get(card.displayName)
  if (!prompt) continue
  await db.collection('user_cards').updateOne({ userId: card.userId }, { $set: { aiPersonaPrompt: prompt } })
  n++
}
await client.close()
console.log(`已更新 ${n} 个 AI 人设性格提示词`)