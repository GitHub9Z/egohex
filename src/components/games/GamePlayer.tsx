'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Coins, Crown, Lightbulb, Loader2, RotateCcw, Send, Trophy, Users } from 'lucide-react'
import { GamepadIcon } from '@/components/GamepadIcon'
import {
  askGame,
  fetchGameContest,
  guessGame,
  joinGameContest,
  revealGame,
  type GameContestView,
  type GameGuessResult,
  type GameTurn,
} from '@/api/games'
import { EhcAmount } from '@/components/EhcAmount'
import { useAuth } from '@/context/AuthContext'
import type { GamePublic } from '@/types/post'
import './GamePlayer.css'

const LABELS: Record<GamePublic['type'], string> = {
  turtle_soup: '海龟汤',
  semantic_word: '语义猜词',
  twenty_questions: '二十问',
}

const MAX_TURNS = 12

const QUICK_QUESTIONS: Record<GamePublic['type'], string[]> = {
  turtle_soup: ['和地点有关吗？', '和某个人有关吗？', '事情发生在夜里吗？', '他是主动离开的吗？'],
  semantic_word: [],
  twenty_questions: ['是人吗？', '还活着吗？', '在中国吗？', '和科技有关吗？'],
}

type Props = { postId: string; game: GamePublic }

function countdown(endsAt: string) {
  const ms = Math.max(0, Date.parse(endsAt) - Date.now())
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h > 0 ? `${h} 小时 ${m} 分` : `${m} 分钟`
}

export function GamePlayer({ postId, game }: Props) {
  const { user } = useAuth()
  const [history, setHistory] = useState<GameTurn[]>([])
  const [question, setQuestion] = useState('')
  const [guess, setGuess] = useState('')
  const [attempts, setAttempts] = useState<(GameGuessResult & { guess: string })[]>([])
  const [busy, setBusy] = useState(false)
  const [joining, setJoining] = useState(false)
  const [solved, setSolved] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const [heat, setHeat] = useState(0)
  const [answer, setAnswer] = useState<string | null>(null)
  const [revealing, setRevealing] = useState(false)
  const [contest, setContest] = useState<GameContestView | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const chatEnd = useRef<HTMLDivElement>(null)

  const isWord = game.type === 'semantic_word'
  const turns = history.filter((t) => t.role === 'user').length
  const active = contest?.status === 'open'
  const closed = Boolean(contest && !active)
  const needsEntry = Boolean(active && contest && !contest.myEntry && !contest.isOrganizer)
  const locked = contest === undefined || Boolean(needsEntry) || Boolean(contest?.isOrganizer)
  const canReveal = !contest || !active

  const loadContest = useCallback(async () => {
    try {
      setContest(await fetchGameContest(postId))
    } catch {
      setContest(null)
    }
  }, [postId])

  useEffect(() => {
    void loadContest()
  }, [loadContest])

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: 'nearest' })
  }, [history])

  const reset = () => {
    setHistory([])
    setAttempts([])
    setSolved(false)
    setQuestion('')
    setGuess('')
    setAnswer(null)
    setHeat(0)
    setError(null)
  }

  const showAnswer = async () => {
    if (!canReveal) return
    setRevealing(true)
    setError(null)
    try {
      const res = await revealGame(postId)
      setAnswer(res.answer)
    } catch (e) {
      setError(e instanceof Error ? e.message : '答案获取失败')
    } finally {
      setRevealing(false)
    }
  }

  const join = async () => {
    if (!user) {
      window.location.assign('/?auth=1')
      return
    }
    setJoining(true)
    setError(null)
    try {
      setContest(await joinGameContest(postId))
    } catch (e) {
      setError(e instanceof Error ? e.message : '参赛失败')
    } finally {
      setJoining(false)
    }
  }

  const afterSolve = async () => {
    setSolved(true)
    await loadContest()
    if (!active) void showAnswer()
  }

  const ask = async (raw?: string) => {
    const q = (raw ?? question).trim()
    if (!q || busy || solved || locked || closed) return
    if (turns >= MAX_TURNS) return
    setBusy(true)
    setError(null)
    const next = [...history, { role: 'user' as const, text: q }]
    setHistory(next)
    setQuestion('')
    try {
      const res = await askGame(postId, q, history)
      setHeat(res.closeness ?? 0)
      setHistory([...next, { role: 'host', text: `${res.verdict} · ${res.reply}` }])
      if (res.hint && turns >= 3) setHintOpen(true)
      if (res.solved) await afterSolve()
      else await loadContest()
    } catch (e) {
      setError(e instanceof Error ? e.message : '主持人走神了，再试一次')
    } finally {
      setBusy(false)
    }
  }

  const doGuess = async () => {
    const value = guess.trim()
    if (!value || busy || solved || locked || closed) return
    setBusy(true)
    setError(null)
    try {
      const res = await guessGame(postId, value)
      setAttempts((list) => [{ ...res, guess: value }, ...list].slice(0, 50))
      setHeat(res.score)
      setGuess('')
      if (res.matched) await afterSolve()
      else await loadContest()
    } catch (e) {
      setError(e instanceof Error ? e.message : '猜词失败，再试一次')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`game-player game-player--${game.type}`} aria-label={`${LABELS[game.type]}小游戏`}>
      <header className="game-player__head">
        <div>
          <span className="game-player__eyebrow">
            <GamepadIcon size={14} /> {LABELS[game.type]}
          </span>
          <h2>{game.title}</h2>
        </div>
        {!active ? (
          <button type="button" className="game-player__reset" onClick={reset} disabled={busy}>
            <RotateCcw size={14} aria-hidden /> 重开
          </button>
        ) : null}
      </header>

      {contest ? (
        <div className="game-contest">
          <div className="game-contest__main">
            <span className="game-contest__pot">
              <Coins size={16} aria-hidden /> 奖池 <EhcAmount value={contest.pot} />
            </span>
            <span><Users size={14} aria-hidden /> {contest.players} 人参赛</span>
            {active ? <span>门票 {contest.entryFee ? <EhcAmount value={contest.entryFee} /> : '免费'} · 剩 {countdown(contest.endsAt)}</span> : null}
          </div>
          {active && needsEntry ? (
            <button type="button" className="game-contest__join" onClick={() => void join()} disabled={joining}>
              {joining ? <Loader2 size={15} className="feed-pull__spin" /> : <Coins size={15} />}
              {contest.entryFee ? <>支付 <EhcAmount value={contest.entryFee} /> 参赛</> : '免费参赛'}
            </button>
          ) : null}
          {contest.isOrganizer ? <span className="game-contest__mine">你是组织者，不能参加自己的奖池；结算后获得 10% 服务费。</span> : null}
          {contest.myEntry ? (
            <span className="game-contest__mine">
              已参赛 · 已猜/问 {contest.myEntry.attempts} 次
              {contest.myEntry.rank ? ` · 第 ${contest.myEntry.rank} 名` : ''}
              {contest.myEntry.solved ? ' · 已解出' : ''}
            </span>
          ) : null}
          {closed ? (
            <p className="game-contest__closed">
              {contest.status === 'settled' && contest.winner
                ? <>冠军：{contest.winner.name} · {contest.winner.attempts} 次 · 获得 <EhcAmount value={contest.winner.amount} /></>
                : '本局无人解出，门票已退回。'}
            </p>
          ) : null}
          {active && contest.rankings.length ? (
            <ol className="game-contest__rank">
              {contest.rankings.slice(0, 5).map((r) => (
                <li key={r.userId} className={r.userId === user?.id ? 'is-me' : ''}>
                  <span>{r.rank === 1 ? <Crown size={13} aria-hidden /> : `#${r.rank}`}</span>
                  <b>{r.name}</b>
                  <em>{r.attempts} 次</em>
                </li>
              ))}
            </ol>
          ) : active ? (
            <p className="game-contest__empty">还没有人解出，榜首虚位以待。</p>
          ) : null}
          {active ? <p className="game-contest__rule">24 小时结算：冠军 90%，组织者 10% 服务费。</p> : null}
        </div>
      ) : null}

      <p className="game-player__prompt">{game.prompt}</p>
      {!isWord && game.category ? <p className="game-player__category">范围：{game.category}</p> : null}
      <p className="game-player__guide">
        {isWord
          ? '纯猜模式：没有提示、不限次数。每次输入都会给出语义接近度，次数越少排名越高。'
          : game.type === 'turtle_soup'
            ? '只能问“是 / 否”问题。线索温度越高，越接近汤底；先问人、地点、时间，再问动机。'
            : '你最多可以问 12 个是非题。先确认类别，再逐步收窄范围。'}
      </p>
      <div className="game-player__heat" aria-label={`线索温度 ${heat}%`}>
        <span>线索温度</span>
        <i aria-hidden><b style={{ width: `${Math.max(0, Math.min(100, heat))}%` }} /></i>
        <em>{Math.round(heat)}%</em>
      </div>

      {!isWord && hintOpen && game.hint ? (
        <p className="game-player__hint">
          <Lightbulb size={14} aria-hidden /> {game.hint}
        </p>
      ) : null}

      {solved ? (
        <div className="game-player__win">
          <Trophy size={20} aria-hidden />
          <strong>答对了</strong>
          <span>{active ? '等待 24 小时结算，排名按解出所用次数计算。' : isWord ? '这个词就是答案。' : '你解开了这道题。'}</span>
        </div>
      ) : null}

      {isWord ? (
        <>
          <div className="game-player__attempts">
            {attempts.length === 0 ? (
              <p className="game-player__empty">
                {locked ? '购买门票后开始挑战。没有提示，不限次数。' : '纯猜模式：输入一个词，只告诉你语义接近程度。'}
              </p>
            ) : (
              attempts.map((a, i) => (
                <div key={`${a.guess}-${i}`} className="game-player__attempt">
                  <span className="game-player__attempt-word">{a.guess}</span>
                  <span className="game-player__bar" aria-hidden>
                    <span style={{ width: `${a.score}%` }} />
                  </span>
                  <span className="game-player__score">{a.score}</span>
                  <small>{a.hint}</small>
                </div>
              ))
            )}
          </div>
          <form
            className="game-player__input-row"
            onSubmit={(e) => {
              e.preventDefault()
              void doGuess()
            }}
          >
            <input
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              maxLength={20}
              placeholder={locked ? '先参赛再猜' : '输入你猜的词…'}
              disabled={busy || solved || locked || closed}
            />
            <button type="submit" className="s-btn s-btn--primary" disabled={busy || solved || locked || closed || !guess.trim()}>
              {busy ? <Loader2 size={16} className="feed-pull__spin" /> : '猜'}
            </button>
          </form>
        </>
      ) : (
        <>
          <div className="game-player__chat" role="log" aria-live="polite">
            {history.length === 0 ? (
              <p className="game-player__empty">问一个只能用“是 / 否”回答的问题，逐步逼近真相。</p>
            ) : (
              history.map((t, i) => (
                <div key={i} className={`game-player__bubble game-player__bubble--${t.role}`}>
                  {t.text}
                </div>
              ))
            )}
            <div ref={chatEnd} />
          </div>
          <div className="game-player__turns">{turns} / {MAX_TURNS} 问</div>
          <form
            className="game-player__input-row"
            onSubmit={(e) => {
              e.preventDefault()
              void ask()
            }}
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={200}
              placeholder={turns >= MAX_TURNS ? '问题用完了，可以看提示或答案' : '问一个“是/否”问题…'}
              disabled={busy || solved || locked || closed || turns >= MAX_TURNS}
            />
            <button
              type="submit"
              className="s-btn s-btn--primary"
              disabled={busy || solved || locked || closed || turns >= MAX_TURNS || !question.trim()}
              aria-label="发送问题"
            >
              {busy ? <Loader2 size={16} className="feed-pull__spin" /> : <Send size={16} />}
            </button>
          </form>
        </>
      )}

      {!isWord && !solved && !locked && !closed ? (
        <div className="game-player__quick" aria-label="快捷问题">
          {QUICK_QUESTIONS[game.type].map((q) => (
            <button key={q} type="button" onClick={() => void ask(q)} disabled={busy || turns >= MAX_TURNS}>
              {q}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="s-error" role="alert">{error}</p> : null}

      {answer ? (
        <p className="game-player__answer"><strong>答案：</strong>{answer}</p>
      ) : canReveal && !solved ? (
        <div className="game-player__actions">
          {!isWord && game.hint && !hintOpen ? (
            <button type="button" className="game-player__link" onClick={() => setHintOpen(true)}>
              <Lightbulb size={14} aria-hidden /> 看提示
            </button>
          ) : null}
          <button type="button" className="game-player__link" onClick={() => void showAnswer()} disabled={revealing}>
            {revealing ? '读取中…' : '放弃并看答案'}
          </button>
        </div>
      ) : null}
    </section>
  )
}
