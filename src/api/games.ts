import { api } from './http'

export type GameAskResult = { verdict: string; reply: string; solved: boolean; closeness: number; hint?: string }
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

export type GameContestView = {
  entryFee: number
  status: 'open' | 'settled' | 'refunded'
  startsAt: string
  endsAt: string
  pot: number
  players: number
  isOrganizer: boolean
  myEntry: { attempts: number; solved: boolean; rank?: number } | null
  rankings: { userId: string; name: string; attempts: number; solvedAt: string; rank: number }[]
  winner: { userId: string; name: string; attempts: number; amount: number } | null
}

export const fetchGameContest = (postId: string) =>
  api<{ contest: GameContestView | null }>(`/api/games/${encodeURIComponent(postId)}/contest`).then(
    (d) => d.contest,
  )

export const joinGameContest = (postId: string) =>
  api<{ contest: GameContestView | null }>(`/api/games/${encodeURIComponent(postId)}/join`, {
    method: 'POST',
  }).then((d) => d.contest)
