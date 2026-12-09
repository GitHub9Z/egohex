import { createHmac, randomUUID } from 'node:crypto'

/** 阿里云号码认证 SendSmsVerifyCode；只用于发送，验证码校验仍走本地 OTP */
function cfg() {
  return {
    keyId: (process.env.ALIYUN_SMS_ACCESS_KEY_ID ?? '').trim(),
    keySecret: (process.env.ALIYUN_SMS_ACCESS_KEY_SECRET ?? '').trim(),
    signName: (process.env.ALIYUN_SMS_SIGN_NAME ?? '').trim(),
    templateCode: (process.env.ALIYUN_SMS_TEMPLATE_CODE ?? '').trim(),
  }
}

export function aliyunSmsConfigured(): boolean {
  const c = cfg()
  return Boolean(c.keyId && c.keySecret && c.signName && c.templateCode)
}

function percentEncode(input: string): string {
  return encodeURIComponent(input)
    .replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '%20')
}

function sign(params: Record<string, string>, secret: string): string {
  const canonical = Object.keys(params)
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(params[k] ?? '')}`)
    .join('&')
  const stringToSign = `POST&%2F&${percentEncode(canonical)}`
  return createHmac('sha1', `${secret}&`).update(stringToSign).digest('base64')
}

/** 用我们自己生成的 6 位数字验证码，走号码认证的赠送签名 + 赠送模板 */
export async function sendAliyunSms(phone: string, code: string): Promise<void> {
  const c = cfg()
  if (!c.keyId || !c.keySecret || !c.signName || !c.templateCode) {
    throw new Error('阿里云短信未配置')
  }
  const params: Record<string, string> = {
    Action: 'SendSmsVerifyCode',
    Version: '2017-05-25',
    Format: 'JSON',
    RegionId: 'cn-hangzhou',
    AccessKeyId: c.keyId,
    SignatureMethod: 'HMAC-SHA1',
    SignatureVersion: '1.0',
    SignatureNonce: randomUUID(),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    PhoneNumber: phone,
    SignName: c.signName,
    TemplateCode: c.templateCode,
    TemplateParam: JSON.stringify({ code, min: '5' }),
    CodeLength: '6',
    ValidTime: '300',
    CodeType: '1',
    DuplicatePolicy: '1',
    Interval: '60',
    ReturnVerifyCode: 'false',
  }
  params.Signature = sign(params, c.keySecret)

  const res = await fetch('https://dypnsapi.aliyuncs.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as {
    Code?: string
    Success?: boolean
    Message?: string
  }
  if (!res.ok || body.Code !== 'OK' || body.Success === false) {
    throw new Error(body.Message || `阿里云短信发送失败（HTTP ${res.status}）`)
  }
}
