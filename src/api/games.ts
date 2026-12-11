import { api } from './http'

export type GameAskResult = { verdict: string; reply: string; solved: boolean; hint?: string }
export type GameGuessResult = {
  score: number
  matched: boolean
  hint: string
  category?: string
  answerLength: number
}
export type GameTurn = { role: 'user' | 'host'; text: string }

export const askGame = (postId: string, question: string, history: GameTurn[]) =>
  api<GameAskResult>(`/api/games/${encodeURIComponent(postId)}/ask`, {
    body: { question, history },
  })

export const guessGame = (postId: string, guess: string) =>
  api<GameGuessResult>(`/api/games/${encodeURIComponent(postId)}/guess`, { body: { guess } })

export const revealGame = (postId: string) =>
  api<{ answer: string; hint?: string; title: string }>(
    `/api/games/${encodeURIComponent(postId)}/reveal`,
    { method: 'POST' },
  )
