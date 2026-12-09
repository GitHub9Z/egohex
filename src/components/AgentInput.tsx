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
import { Attachment, type AttachmentStatus } from '@/components/ui/motif/attachment'
import { useToast } from '@/components/Toast'
import { api } from '@/api/http'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { cn } from '@/lib/utils'
import type { SearchContext, SearchFlowPhase } from '@/types/person'

type ComposerAttachment = {
  id: string
  name: string
  src?: string
  progress?: number
  status?: AttachmentStatus
}

type AgentInputProps = {
  onSubmit?: (query: string, context: SearchContext) => void | Promise<void>
  onRequireAuth?: () => void
  statusMessage?: string | null
  busy?: boolean
  flowPhase?: SearchFlowPhase
}

function mockUpload(
  id: string,
  onProgress: (id: string, progress: number) => void,
  onDone: (id: string) => void,
) {
  let p = 0
  const tick = () => {
    p += 8 + Math.random() * 14
    if (p >= 100) {
      onProgress(id, 100)
      onDone(id)
      return
    }
    onProgress(id, Math.round(p))
    window.setTimeout(tick, 120)
  }
  window.setTimeout(tick, 80)
}

export function AgentInput({ onSubmit, onRequireAuth, statusMessage, busy = false }: AgentInputProps) {
  const { user } = useAuth()
  const { m } = useLocale()
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const objectUrls = useRef<Set<string>>(new Set())
  const [value, setValue] = useState('')
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const { toast } = useToast()
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const voiceTimer = useRef<number | null>(null)
  const tabRecorderRef = useRef<VoiceRecorder | null>(null)
  const [tabListening, setTabListening] = useState(false)
  const thinking = busy

  // 登录后、以及每次检索完成后刷新「最近搜索」
  useEffect(() => {
    if (!user || busy) return
    let active = true
    void fetchSearchHistory()
      .then((list) => {
        if (active) setRecent(list)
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
      setAttachments((list) => [
        ...list,
        { id, name: file.name, src, progress: 0, status: 'uploading' },
      ])
      mockUpload(
        id,
        (aid, progress) => {
          setAttachments((list) =>
            list.map((a) => (a.id === aid ? { ...a, progress, status: 'uploading' as const } : a)),
          )
        },
        (aid) => {
          setAttachments((list) =>
            list.map((a) =>
              a.id === aid ? { ...a, progress: 100, status: 'ready' as const } : a,
            ),
          )
        },
      )
    })
    if (fileRef.current) fileRef.current.value = ''
  }

  const submitQuery = async (raw: string) => {
    const q = raw.trim()
    if (!q || thinking) return
    if (!user) {
      onRequireAuth?.()
      return
    }
    const attachmentNames = attachments
      .filter((a) => a.status !== 'uploading' && a.status !== 'error')
      .map((a) => a.name)
    await onSubmit?.(q, { attachmentNames })
    setValue('')
  }

  const submit = async () => {
    if (attachments.some((a) => a.status === 'uploading')) return
    await submitQuery(value)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await submit()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void submit()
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
      const recorder = await startVoiceRecording()
      recorderRef.current = recorder
      setVoice('recording')
      voiceTimer.current = window.setTimeout(() => void stopVoice(), 30_000)
    } catch {
      toast(m.agentInput.voiceFailed)
    }
  }, [m.agentInput.voiceFailed, stopVoice, thinking, voice])

  useEffect(() => {
    const onVoice = () => void startVoice()
    const startHold = async () => {
      if (tabRecorderRef.current) return
      try {
        tabRecorderRef.current = await startVoiceRecording()
        setTabListening(true)
      } catch {
        setTabListening(false)
      }
    }
    const endHold = async () => {
      const recorder = tabRecorderRef.current
      tabRecorderRef.current = null
      setTabListening(false)
      if (!recorder) return
      try {
        const blob = await recorder.stop()
        const form = new FormData()
        form.append('file', blob, 'voice.wav')
        const res = await api<{ text: string }>('/api/asr/transcribe', { form })
        const text = res.text.trim()
        // 没识别到内容时静默结束，不弹错误
        if (text) await submitQuery(text)
      } catch {
        // 长按语音失败也不打断用户，静默收起
      }
    }
    const cancelHold = () => {
      tabRecorderRef.current?.cancel()
      tabRecorderRef.current = null
      setTabListening(false)
    }
    window.addEventListener('egohex:voice-search', onVoice)
    window.addEventListener('egohex:voice-hold-start', startHold)
    window.addEventListener('egohex:voice-hold-end', endHold)
    window.addEventListener('egohex:voice-hold-cancel', cancelHold)
    const url = new URL(window.location.href)
    if (url.searchParams.get('voice') === '1') {
      url.searchParams.delete('voice')
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
      window.setTimeout(onVoice, 250)
    }
    return () => {
      window.removeEventListener('egohex:voice-search', onVoice)
      window.removeEventListener('egohex:voice-hold-start', startHold)
      window.removeEventListener('egohex:voice-hold-end', endHold)
      window.removeEventListener('egohex:voice-hold-cancel', cancelHold)
    }
  }, [startVoice, submitQuery])

  const canSend = Boolean(value.trim()) && !thinking && !attachments.some((a) => a.status === 'uploading')

  return (
    <footer className="agent-input w-full shrink-0">
      {tabListening ? <div className="voice-hold-hint" role="status">正在聆听，松开发送</div> : null}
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
              className="flex flex-wrap gap-2 border-b border-neutral-100 px-3.5 pt-3.5 pb-2.5"
              role="list"
              aria-label={m.agentInput.attach}
            >
              {attachments.map((file) => (
                <Attachment
                  key={file.id}
                  className="rounded-2xl"
                  name={file.name}
                  progress={file.progress}
                  src={file.src}
                  status={file.status}
                  onRemove={() => removeAttachment(file.id)}
                />
              ))}
            </div>
          )}

          <div className="agent-input__field px-4 pt-3 pb-1.5">
            <textarea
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
                <button type="button" className="agent-input__recent-text" onClick={() => setValue(q)} title={q}>
                  {q}
                </button>
                <button
                  type="button"
                  className="agent-input__recent-x"
                  aria-label={m.social.search.removeRecent}
                  onClick={() => {
                    setRecent((list) => list.filter((x) => x !== q))
                    void deleteSearchHistory(q).catch(() => {})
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