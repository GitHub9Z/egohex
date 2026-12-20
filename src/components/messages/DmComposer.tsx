import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ArrowUp, Loader2, Mic, Square } from 'lucide-react'
import { api } from '@/api/http'
import { useToast } from '@/components/Toast'
import { useLocale } from '@/context/LocaleContext'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'

const MAX_LENGTH = 2000

export function DmComposer({
  input,
  setInput,
  onSend,
  sendDisabled = false,
  placeholder,
  sendAria,
  inputRef,
  h5Stack = false,
  onInputFocus,
}: {
  input: string
  setInput: (value: string | ((old: string) => string)) => void
  onSend: () => void
  sendDisabled?: boolean
  placeholder: string
  sendAria: string
  inputRef: RefObject<HTMLTextAreaElement | null>
  h5Stack?: boolean
  onInputFocus?: () => void
}) {
  const { m } = useLocale()
  const { toast } = useToast()
  const [voice, setVoice] = useState<'idle' | 'starting' | 'recording' | 'transcribing'>('idle')
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const session = useRef(0)
  const recording = voice === 'recording'
  const canSend = !sendDisabled && voice === 'idle' && Boolean(input.trim())

  useEffect(() => () => {
    session.current++
    recorderRef.current?.cancel()
    recorderRef.current = null
  }, [])

  // 旧版 WebView 没有 field-sizing，按内容高度自适应，行数上限交给 CSS。
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el || CSS.supports('field-sizing', 'content')) return
    function fit() {
      if (!el) return
      el.style.height = 'auto'
      el.style.height = el.scrollHeight + 'px'
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [input, inputRef, voice])

  const toggleVoice = async () => {
    if (voice === 'idle') {
      const id = ++session.current
      setVoice('starting')
      try {
        const recorder = await startVoiceRecording()
        if (id !== session.current) return recorder.cancel()
        recorderRef.current = recorder
        setVoice('recording')
      } catch {
        if (id !== session.current) return
        setVoice('idle')
        toast(m.messages.voiceUnavailable)
      }
      return
    }

    const recorder = recorderRef.current
    if (!recorder) return
    const id = session.current
    recorderRef.current = null
    setVoice('transcribing')
    try {
      const blob = await recorder.stop()
      if (id !== session.current) return
      const form = new FormData()
      form.append('file', blob, 'voice.wav')
      const res = await api<{ text: string }>('/api/asr/transcribe', { form })
      if (id !== session.current) return
      const text = res.text.trim()
      if (text) setInput(prev => (prev ? prev + ' ' + text : text).slice(0, MAX_LENGTH))
      else toast(m.agentInput.voiceFailed)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch {
      if (id === session.current) toast(m.agentInput.voiceFailed)
    } finally {
      if (id === session.current) setVoice('idle')
    }
  }

  const voiceLabel = recording ? m.messages.voiceStop : m.messages.voiceInput
  return (
    <div className="dm-composer">
      <div className="dm-composer__bar">
        <button
          type="button"
          className="dm-composer__voice"
          disabled={!recording && (sendDisabled || voice !== 'idle')}
          aria-label={voiceLabel}
          title={voiceLabel}
          aria-pressed={recording}
          onClick={() => void toggleVoice()}
        >
          {recording ? <Square size={15} fill="currentColor" aria-hidden /> :
            voice === 'idle' ? <Mic size={21} strokeWidth={1.85} aria-hidden /> :
              <Loader2 size={20} className="animate-spin" aria-hidden />}
        </button>
        {voice === 'idle' ? (
          <label className="dm-composer__field">
            <textarea
              ref={inputRef}
              className="dm-composer__input"
              rows={1}
              value={input}
              aria-label={placeholder}
              placeholder={placeholder}
              maxLength={MAX_LENGTH}
              enterKeyHint="send"
              onChange={e => setInput(e.target.value)}
              onFocus={e => h5Stack ? onInputFocus?.() : focusInputSmooth(e.currentTarget)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
                e.preventDefault()
                if (canSend) onSend()
              }}
            />
          </label>
        ) : (
          <span className="dm-composer__status" role="status">
            {recording ? m.agentInput.voiceListening :
              voice === 'starting' ? m.messages.voiceInput : m.agentInput.voiceTranscribing}
          </span>
        )}
        <button
          type="button"
          className="dm-composer__send"
          disabled={!canSend}
          aria-label={sendAria}
          title={m.messages.send}
          onMouseDown={e => e.preventDefault()}
          onClick={onSend}
        >
          <ArrowUp size={21} strokeWidth={2.4} aria-hidden />
        </button>
      </div>
    </div>
  )
}
