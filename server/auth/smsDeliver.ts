import { sendTencentSms, tencentSmsConfigured } from './tencentSms'
import { aliyunSmsConfigured, sendAliyunSms } from './aliyunSms'

const SMS_PROVIDER = (process.env.SMS_PROVIDER || 'log').toLowerCase()

export async function deliverSmsCode(phone: string, code: string): Promise<void> {
  if (SMS_PROVIDER === 'aliyun' || (SMS_PROVIDER !== 'log' && SMS_PROVIDER !== 'tencent' && aliyunSmsConfigured())) {
    await sendAliyunSms(phone, code)
    return
  }
  if (SMS_PROVIDER === 'tencent' || (SMS_PROVIDER !== 'log' && tencentSmsConfigured())) {
    await sendTencentSms(phone, code)
    return
  }

  if (process.env.NODE_ENV === 'production' && !process.env.AUTH_SHOW_SMS_CODE) {
    console.warn('[auth][sms] SMS_PROVIDER=log in production — configure Tencent / Aliyun SMS')
  }
  console.log(`[auth][sms] ${phone} → ${code}`)
}