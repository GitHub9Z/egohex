import { ArrowUp, Loader2, Mic, Paperclip, X } from 'lucide-react'
import { deleteSearchHistory, fetchSearchHistory } from '@/api/social'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Attachment } from '@/components/ui/motif/attachment'
import { useToast } from '@/components/Toast'
import { uiSession } from '@/lib/uiSession'
import { api } from '@/api/http'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { cn } from '@/lib/utils'
import type { SearchContext } from '@/types/person'

type ComposerAttachment = {
  id: string
  name: string
  src?: string
}

type AgentInputProps = {
  onSubmit: (query: string, context: SearchContext) => Promise<boolean>
  onRequireAuth?: () => void
  statusMessage?: string | null
  busy?: boolean
}

export function AgentInput({ onSubmit, onRequireAuth, statusMessage, busy = false }: AgentInputProps) {
  const { user } = useAuth()
  const { m } = useLocale()
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const objectUrls = useRef<Set<string>>(new Set())
  const [value, setValue] = useState('')
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const { toast } = useToast()
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const voiceTimer = useRef<number | null>(null)

  const thinking = busy
  const recorderSession = useRef(0)
  useEffect(() => {
    const session = recorderSession
    return () => {
      session.current++
      if (voiceTimer.current !== null) window.clearTimeout(voiceTimer.current)
      recorderRef.current?.cancel()
      recorderRef.current = null
    }
  }, [])

  // 登录后、以及每次检索完成后刷新「最近搜索」
  useEffect(() => {
    if (!user || busy) return
    let active = true
    void fetchSearchHistory()
      .then((list) => {
        if (active) setRecent(list ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user, busy])

  useEffect(() => {
    const urls = objectUrls.current
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u))
      urls.clear()
    }
  }, [])

  const removeAttachment = useCallback((id: string) => {
    setAttachments((list) => {
      const item = list.find((a) => a.id === id)
      if (item?.src?.startsWith('blob:')) {
        URL.revokeObjectURL(item.src)
        objectUrls.current.delete(item.src)
      }
      return list.filter((a) => a.id !== id)
    })
  }, [])

  const onFilesSelected = (files: FileList | null) => {
    if (!files?.length || thinking) return
    Array.from(files).forEach((file) => {
      const id = crypto.randomUUID()
      const isImage = file.type.startsWith('image/')
      let src: string | undefined
      if (isImage) {
        src = URL.createObjectURL(file)
        objectUrls.current.add(src)
      }
      setAttachments((list) => [...list, { id, name: file.name, src }])
    })
    if (fileRef.current) fileRef.current.value = ''
  }

  const submitQuery = async (raw: string) => {
    const q = raw.trim()
    if (!q || thinking || voice !== 'idle') return
    if (!user) {
      onRequireAuth?.()
      return
    }
    const attachmentNames = attachments.map((a) => a.name)
    if (!(await onSubmit(q, { attachmentNames }))) return
    setValue('')
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
    objectUrls.current.clear()
    setAttachments([])
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await submitQuery(value)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void submitQuery(value)
    }
  }

  const stopVoice = useCallback(async () => {
    if (voiceTimer.current) {
      window.clearTimeout(voiceTimer.current)
      voiceTimer.current = null
    }
    const recorder = recorderRef.current
    recorderRef.current = null
    if (!recorder) return
    setVoice('transcribing')
    try {
      const blob = await recorder.stop()
      const form = new FormData()
      form.append('file', blob, 'voice.wav')
      const res = await api<{ text: string }>('/api/asr/transcribe', { form })
      const text = res.text.trim()
      if (text) setValue((prev) => (prev ? `${prev} ${text}` : text))
    } catch (e) {
      toast(e instanceof Error ? e.message : m.agentInput.voiceFailed)
    } finally {
      setVoice('idle')
    }
  }, [m.agentInput.voiceFailed, toast])

  const startVoice = useCallback(async () => {
    if (voice !== 'idle' || thinking) return
    try {
      const session = ++recorderSession.current
      const recorder = await startVoiceRecording()
      if (session !== recorderSession.current) {
        recorder.cancel()
        return
      }
      recorderRef.current = recorder
      setVoice('recording')
      voiceTimer.current = window.setTimeout(() => void stopVoice(), 30_000)
    } catch {
      toast(m.agentInput.voiceFailed)
    }
  }, [m.agentInput.voiceFailed, stopVoice, thinking, toast, voice])

  useEffect(() => {
    const onVoice = () => void startVoice()
    const onTabText = (e: Event) => {
      const text = (e as CustomEvent<string>).detail
      if (!text) return
      // 长按底部语音只把识别结果填进输入框，由用户确认后再搜索
      setValue((prev) => (prev ? `${prev} ${text}` : text))
      window.requestAnimationFrame(() => textareaRef.current?.focus())
    }
    window.addEventListener('egohex:voice-search', onVoice)
    window.addEventListener('egohex:voice-submit', onTabText)
    const url = new URL(window.location.href)
    if (url.searchParams.get('voice') === '1') {
      url.searchParams.delete('voice')
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
      window.setTimeout(onVoice, 250)
    }
    const pending = uiSession.getItem('egohex:voice-query')
    if (pending) {
      uiSession.removeItem('egohex:voice-query')
      window.setTimeout(() => {
        setValue((prev) => (prev ? `${prev} ${pending}` : pending))
        textareaRef.current?.focus()
      }, 300)
    }
    return () => {
      window.removeEventListener('egohex:voice-search', onVoice)
      window.removeEventListener('egohex:voice-submit', onTabText)
    }
  }, [startVoice])

  const canSend = Boolean(value.trim()) && !thinking && voice === 'idle'

  return (
    <footer className="agent-input w-full shrink-0">
      <form className="agent-input__form mx-auto w-full" onSubmit={handleSubmit}>
        <div
          className={cn(
            'agent-input__card overflow-hidden rounded-[var(--eh-radius-lg)] border border-neutral-200/90 bg-white',
            'shadow-[var(--eh-shadow-sm)]',
            'transition-[box-shadow,border-color] duration-200',
            'focus-within:border-neutral-300 focus-within:shadow-[var(--eh-shadow-md)]',
            thinking && 'border-neutral-200 bg-neutral-50/80',
          )}
        >
          {attachments.length > 0 && (
            <div
              className="agent-input__attachments flex flex-wrap gap-2 border-b border-neutral-100 px-3.5 pt-3.5 pb-2.5"
              role="list"
              aria-label={m.agentInput.attach}
            >
              <span className="agent-input__file-hint">{m.agentInput.fileHint}</span>
              {attachments.map((file) => (
                <Attachment
                  key={file.id}
                  className="rounded-2xl"
                  name={file.name}
                  src={file.src}
                  status="ready"
                  onRemove={() => removeAttachment(file.id)}
                />
              ))}
            </div>
          )}

          <div className="agent-input__field px-4 pt-3 pb-1.5">
            <textarea
              ref={textareaRef}
              rows={1}
              className={cn(
                'block h-[clamp(2.75rem,7.5dvh,4.25rem)] w-full resize-none overflow-y-auto overflow-x-hidden border-0 bg-transparent p-0',
                'text-[length:var(--eh-text-base)] leading-[1.65] text-[color:var(--text-primary)] placeholder:text-[length:var(--eh-text-sm)] placeholder:leading-[1.5] placeholder:text-[color:var(--text-muted)]',
                'outline-none focus-visible:ring-0',
                '[scrollbar-width:thin] [scrollbar-color:rgb(212_212_212)_transparent]',
                thinking && 'opacity-70',
              )}
              placeholder={m.agentInput.placeholder}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={(e) => focusInputSmooth(e.currentTarget)}
              onKeyDown={onKeyDown}
              disabled={thinking}
              aria-label={m.agentInput.search}
            />
          </div>

          <div className="agent-input__toolbar flex items-center justify-between gap-2 border-t border-neutral-100 px-2.5 py-2">
            <div className="flex items-center gap-0.5">
              <input
                ref={fileRef}
                id={inputId}
                type="file"
                className="sr-only"
                multiple
                accept="image/*,.pdf,.doc,.docx,.txt,.md"
                onChange={(e) => onFilesSelected(e.target.files)}
                disabled={thinking}
                tabIndex={-1}
              />
              <button
                type="button"
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-full',
                  'text-[color:var(--text-secondary)] transition-colors hover:bg-neutral-100 hover:text-[color:var(--text-primary)]',
                  'disabled:pointer-events-none disabled:opacity-40',
                )}
                disabled={thinking}
                aria-label={m.agentInput.addAttachment}
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip className="size-[17px]" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-full transition-colors',
                  voice === 'recording'
                    ? 'bg-red-500 text-white'
                    : 'text-[color:var(--text-secondary)] hover:bg-neutral-100 hover:text-[color:var(--text-primary)]',
                  'disabled:pointer-events-none disabled:opacity-40',
                )}
                disabled={thinking || voice === 'transcribing'}
                aria-label={voice === 'recording' ? m.agentInput.voiceListening : m.agentInput.voice}
                aria-pressed={voice === 'recording'}
                onClick={() => void (voice === 'recording' ? stopVoice() : startVoice())}
              >
                {voice === 'transcribing' ? (
                  <Loader2 className="size-[17px] animate-spin" strokeWidth={1.75} />
                ) : (
                  <Mic className={cn('size-[17px]', voice === 'recording' && 'animate-pulse')} strokeWidth={1.75} />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              {/* 触屏设备没有物理回车，提示只在有精确指针时显示 */}
              <span className="hidden text-[length:var(--eh-text-xs)] text-[color:var(--text-muted)] [@media(hover:hover)_and_(pointer:fine)]:inline">
                {m.agentInput.sendHint}
              </span>
              <button
                type="submit"
                disabled={!canSend}
                className={cn(
                  'inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-all',
                  'bg-[color:var(--eh-brand)] text-white shadow-sm',
                  'hover:bg-[color:var(--eh-brand-hover)] active:scale-95',
                  'disabled:bg-neutral-200 disabled:text-neutral-500 disabled:shadow-none',
                )}
                aria-label={thinking ? m.agentInput.sending : m.agentInput.send}
              >
                {thinking ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={2} />
                ) : (
                  <ArrowUp className="size-[18px]" strokeWidth={2.25} />
                )}
              </button>
            </div>
          </div>
        </div>

        {user && !value && !thinking && !statusMessage && recent.length ? (
          <div className="agent-input__recent" aria-label={m.social.search.recent}>
            <span className="agent-input__recent-label">{m.social.search.recent}</span>
            {recent.map((q) => (
              <span key={q} className="agent-input__recent-chip">
                <button type="button" className="agent-input__recent-text" onClick={() => { setValue(q); textareaRef.current?.focus() }} title={q}>
                  {q}
                </button>
                <button
                  type="button"
                  className="agent-input__recent-x"
                  aria-label={m.social.search.removeRecent}
                  onClick={() => {
                    setRecent((list) => list.filter((x) => x !== q))
                    void deleteSearchHistory(q).catch(() => {
                      setRecent((list) => list.includes(q) ? list : [q, ...list])
                      toast(m.social.common.loadFailed)
                    })
                  }}
                >
                  <X size={11} aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {statusMessage && !thinking ? (
          <p
            role="status"
            className="mt-2 line-clamp-2 text-center text-[length:var(--eh-text-sm)] leading-snug text-[color:var(--text-secondary)]"
          >
            {statusMessage}
          </p>
        ) : null}
      </form>
    </footer>
  )
}