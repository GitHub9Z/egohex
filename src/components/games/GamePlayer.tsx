'use client'

import { useEffect, useRef, useState } from 'react'
import { Lightbulb, Loader2, RotateCcw, Send, Sparkles, Trophy } from 'lucide-react'
import { askGame, guessGame, revealGame, type GameGuessResult, type GameTurn } from '@/api/games'
import type { GamePublic } from '@/types/post'
import './GamePlayer.css'

const LABELS: Record<GamePublic['type'], string> = {
  turtle_soup: '海龟汤',
  semantic_word: '语义猜词',
  twenty_questions: '二十问',
}

const MAX_TURNS = 12

type Props = { postId: string; game: GamePublic }

export function GamePlayer({ postId, game }: Props) {
  const [history, setHistory] = useState<GameTurn[]>([])
  const [question, setQuestion] = useState('')
  const [guess, setGuess] = useState('')
  const [attempts, setAttempts] = useState<(GameGuessResult & { guess: string })[]>([])
  const [busy, setBusy] = useState(false)
  const [solved, setSolved] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const [revealing, setRevealing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chatEnd = useRef<HTMLDivElement>(null)

  const isWord = game.type === 'semantic_word'
  const turns = history.filter((t) => t.role === 'user').length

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
    setError(null)
  }

  const showAnswer = async () => {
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

  const ask = async () => {
    const q = question.trim()
    if (!q || busy || solved) return
    if (turns >= MAX_TURNS) return
    setBusy(true)
    setError(null)
    const next = [...history, { role: 'user' as const, text: q }]
    setHistory(next)
    setQuestion('')
    try {
      const res = await askGame(postId, q, history)
      setHistory([...next, { role: 'host', text: res.reply }])
      if (res.hint) setHintOpen(true)
      if (res.solved) {
        setSolved(true)
        void showAnswer()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '主持人走神了，再试一次')
    } finally {
      setBusy(false)
    }
  }

  const doGuess = async () => {
    const value = guess.trim()
    if (!value || busy || solved) return
    setBusy(true)
    setError(null)
    try {
      const res = await guessGame(postId, value)
      setAttempts((list) => [{ ...res, guess: value }, ...list].slice(0, 12))
      setGuess('')
      if (res.matched) {
        setSolved(true)
        void showAnswer()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '猜词失败，再试一次')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="game-player" aria-label={`${LABELS[game.type]}小游戏`}>
      <header className="game-player__head">
        <div>
          <span className="game-player__eyebrow">
            <Sparkles size={13} aria-hidden /> {LABELS[game.type]}
          </span>
          <h2>{game.title}</h2>
        </div>
        <button type="button" className="game-player__reset" onClick={reset} disabled={busy}>
          <RotateCcw size={14} aria-hidden /> 重开
        </button>
      </header>

      <p className="game-player__prompt">{game.prompt}</p>
      {game.category ? <p className="game-player__category">范围：{game.category}</p> : null}

      {hintOpen && game.hint ? (
        <p className="game-player__hint">
          <Lightbulb size={14} aria-hidden /> {game.hint}
        </p>
      ) : null}

      {solved ? (
        <div className="game-player__win">
          <Trophy size={20} aria-hidden />
          <strong>答对了</strong>
          <span>{isWord ? '这个词就是答案。' : '你解开了这道题。'}</span>
        </div>
      ) : null}

      {isWord ? (
        <>
          <div className="game-player__attempts">
            {attempts.length === 0 ? (
              <p className="game-player__empty">输入一个词，看看它离答案有多近。</p>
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
              placeholder="输入你猜的词…"
              disabled={busy || solved}
            />
            <button type="submit" className="s-btn s-btn--primary" disabled={busy || solved || !guess.trim()}>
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
              disabled={busy || solved || turns >= MAX_TURNS}
            />
            <button
              type="submit"
              className="s-btn s-btn--primary"
              disabled={busy || solved || turns >= MAX_TURNS || !question.trim()}
              aria-label="发送问题"
            >
              {busy ? <Loader2 size={16} className="feed-pull__spin" /> : <Send size={16} />}
            </button>
          </form>
        </>
      )}

      {error ? <p className="s-error" role="alert">{error}</p> : null}

      {answer ? (
        <p className="game-player__answer"><strong>答案：</strong>{answer}</p>
      ) : (
        <div className="game-player__actions">
          {game.hint && !hintOpen ? (
            <button type="button" className="game-player__link" onClick={() => setHintOpen(true)}>
              <Lightbulb size={14} aria-hidden /> 看提示
            </button>
          ) : null}
          <button type="button" className="game-player__link" onClick={() => void showAnswer()} disabled={revealing}>
            {revealing ? '读取中…' : '放弃并看答案'}
          </button>
        </div>
      )}
    </section>
  )
}
