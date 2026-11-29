import * as tencentcloud from 'tencentcloud-sdk-nodejs'

export function tencentSmsConfigured(): boolean {
  return Boolean(
    process.env.TENCENT_SMS_SECRET_ID?.trim() &&
      process.env.TENCENT_SMS_SECRET_KEY?.trim() &&
      process.env.TENCENT_SMS_SDK_APP_ID?.trim() &&
      process.env.TENCENT_SMS_SIGN_NAME?.trim() &&
      process.env.TENCENT_SMS_TEMPLATE_ID?.trim(),
  )
}

export async function sendTencentSms(phone: string, code: string): Promise<void> {
  if (!tencentSmsConfigured()) {
    throw new Error('腾讯云短信未配置完整')
  }

  const SmsClient = tencentcloud.sms.v20210111.Client
  const client = new SmsClient({
    credential: {
      secretId: process.env.TENCENT_SMS_SECRET_ID!,
      secretKey: process.env.TENCENT_SMS_SECRET_KEY!,
    },
    region: process.env.TENCENT_SMS_REGION?.trim() || 'ap-guangzhou',
    profile: { httpProfile: { reqTimeout: 15 } },
  })

  const e164 = phone.startsWith('+') ? phone : `+86${phone}`
  await client.SendSms({
    PhoneNumberSet: [e164],
    SmsSdkAppId: process.env.TENCENT_SMS_SDK_APP_ID!,
    SignName: process.env.TENCENT_SMS_SIGN_NAME!,
    TemplateId: process.env.TENCENT_SMS_TEMPLATE_ID!,
    TemplateParamSet: [code],
  })
}