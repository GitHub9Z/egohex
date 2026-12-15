import { useEffect, useRef, useState, type RefObject } from 'react'
import { Loader2, Mic, SendHorizontal } from 'lucide-react'
import { api } from '@/api/http'
import { useLocale } from '@/context/LocaleContext'
import { focusInputSmooth } from '@/lib/focusInputSmooth'
import { startVoiceRecording, type VoiceRecorder } from '@/lib/voiceRecorder'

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
  setInput: (v: string) => void
  onSend: () => void
  sendDisabled?: boolean
  placeholder: string
  sendAria: string
  inputRef: RefObject<HTMLTextAreaElement | null>
  h5Stack?: boolean
  onInputFocus?: () => void
}) {
  const { m } = useLocale()
  const [voice, setVoice] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const recorderRef = useRef<VoiceRecorder | null>(null)

  useEffect(() => () => {
    recorderRef.current?.cancel()
    recorderRef.current = null
  }, [])

  const toggleVoice = async () => {
    if (voice === 'transcribing') return
    if (voice === 'recording') {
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
        if (text) setInput(input ? `${input} ${text}` : text)
        window.setTimeout(() => inputRef.current?.focus(), 80)
      } catch {
        /* 没听清或录音取消时静默 */
      } finally {
        setVoice('idle')
      }
      return
    }
    try {
      recorderRef.current = await startVoiceRecording()
      setVoice('recording')
    } catch {
      setVoice('idle')
    }
  }

  return (
    <div className="dm-composer">
      <ComposerInput
        inputRef={inputRef}
        input={input}
        setInput={setInput}
        placeholder={placeholder}
        onSend={onSend}
        h5Stack={h5Stack}
        onInputFocus={onInputFocus}
      />
      <button
        type="button"
        className={`dm-composer__voice${voice === 'recording' ? ' is-recording' : ''}`}
        disabled={sendDisabled || voice === 'transcribing'}
        aria-label={voice === 'recording' ? '结束语音输入' : '语音输入'}
        title={voice === 'recording' ? '结束语音输入' : '语音输入'}
        onClick={() => void toggleVoice()}
      >
        {voice === 'transcribing' ? <Loader2 size={16} className="feed-pull__spin" /> : <Mic size={17} />}
      </button>
      <button
        type="button"
        className="dm-composer__send"
        disabled={!input.trim() || sendDisabled}
        aria-label={sendAria}
        title={m.messages.send}
        onClick={onSend}
      >
        <SendHorizontal size={18} strokeWidth={2.25} aria-hidden />
      </button>
    </div>
  )
}

function ComposerInput({
  inputRef,
  input,
  setInput,
  placeholder,
  onSend,
  h5Stack = false,
  onInputFocus,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>
  input: string
  setInput: (v: string) => void
  placeholder: string
  onSend: () => void
  h5Stack?: boolean
  onInputFocus?: () => void
}) {
  return (
    <textarea
      ref={inputRef}
      className="dm-composer__input"
      rows={1}
      value={input}
      onChange={(e) => setInput(e.target.value)}
      onFocus={(e) => {
        if (h5Stack) {
          onInputFocus?.()
        } else {
          focusInputSmooth(e.currentTarget)
        }
      }}
      placeholder={placeholder}
      maxLength={2000}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onSend()
        }
      }}
    />
  )
}
