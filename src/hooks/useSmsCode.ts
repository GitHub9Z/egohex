'use client'

import { useEffect, useState } from 'react'
import { sendEmailCode, sendSmsCode } from '@/api/auth'

const RESEND_DELAY_MS = 60_000

/** 只在用户点击时发短信；在手机号码与验证码两步之间往返时保留倒计时。 */
export function useSmsCode(phone: string, channel: 'phone' | 'email' = 'phone') {
  const [code, setCode] = useState('')
  const [delivery, setDelivery] = useState<{ phone: string; retryAt: number; mockCode?: string }>()
  const [now, setNow] = useState(Date.now)
  const current = delivery?.phone === phone ? delivery : undefined
  const countdown = current ? Math.max(0, Math.ceil((current.retryAt - now) / 1000)) : 0

  useEffect(() => {
    if (!delivery) return
    const { retryAt } = delivery
    function tick() {
      const time = Date.now()
      setNow(time)
      if (time >= retryAt) window.clearInterval(timer)
    }
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [delivery])

  async function send() {
    if (current && current.retryAt > Date.now()) return
    const { mockCode } = channel === 'email' ? await sendEmailCode(phone) : await sendSmsCode(phone)
    const time = Date.now()
    setNow(time)
    setDelivery({ phone, retryAt: time + RESEND_DELAY_MS, mockCode })
    setCode(mockCode ?? '')
  }

  function clear() {
    setDelivery(undefined)
    setCode('')
  }

  return { code, setCode, send, clear, countdown, mockCode: current?.mockCode }
}
