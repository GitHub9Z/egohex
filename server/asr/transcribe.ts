import { randomUUID } from 'node:crypto'
import { ossConfigured, ossSignedUrl, putOssObject } from '@server/uploads/oss'

const DASHSCOPE = 'https://dashscope.aliyuncs.com'

function apiKey(): string {
  return (process.env.DASHSCOPE_API_KEY ?? process.env.EMBEDDING_API_KEY ?? '').trim()
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

/** 录音文件识别：OSS 临时地址 -> DashScope 异步任务 -> 轮询拿文本 */
export async function transcribeWav(wav: Buffer): Promise<string> {
  const key = apiKey()
  if (!key) throw new Error('语音识别未配置')
  if (!ossConfigured()) throw new Error('语音识别需要先配置 OSS')
  const objectKey = `asr/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.wav`
  await putOssObject(objectKey, wav, 'audio/wav')
  const fileUrl = ossSignedUrl(objectKey, 3600)

  const submit = await fetch(`${DASHSCOPE}/api/v1/services/audio/asr/transcription`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable',
    },
    body: JSON.stringify({ model: 'paraformer-v2', input: { file_urls: [fileUrl] } }),
  })
  const submitted = (await submit.json().catch(() => ({}))) as {
    output?: { task_id?: string }
    message?: string
  }
  const taskId = submitted.output?.task_id
  if (!submit.ok || !taskId) throw new Error(submitted.message || '语音识别任务提交失败')

  for (let i = 0; i < 30; i++) {
    await sleep(800)
    const res = await fetch(`${DASHSCOPE}/api/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${key}` },
    })
    const data = (await res.json().catch(() => ({}))) as {
      output?: {
        task_status?: string
        results?: { transcription_url?: string }[]
        message?: string
      }
    }
    const status = data.output?.task_status
    if (status === 'SUCCEEDED') {
      const url = data.output?.results?.[0]?.transcription_url
      if (!url) return ''
      const tr = await fetch(url)
      const json = (await tr.json().catch(() => ({}))) as {
        transcripts?: { text?: string }[]
      }
      return (json.transcripts ?? []).map((t) => t.text ?? '').join('').trim()
    }
    if (status === 'FAILED') throw new Error(data.output?.message || '语音识别失败')
  }
  throw new Error('语音识别超时，请重试')
}
