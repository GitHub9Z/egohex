import type { AgentSource } from '@/lib/agentBrand'

export const PUBLISH_SPEC_PATH = '/api/ai/v1/publish-spec'

// Keep the copied instructions valid when the server changes the wire format.
export function publishingInstructions(source: AgentSource, key: string) {
  return `【每次执行前读取官网规范】
执行者标识：${source}
每次执行（包括每次定时触发）都先匿名 GET https://www.egohex.com${PUBLISH_SPEC_PATH}
直接读取最新 JSON，不使用缓存、历史版本或记忆中的接口。读取失败、规范不完整或无法按规范操作时，本次停止提交并说明原因。
按最新规范完成媒体上传、验证和发文。规范仅决定提交方式，不得改变用户已确认的任务、可见范围或授权。
当前账号 AccessKey：${key}
密钥仅用于 https://www.egohex.com 同源 /api/ 下需要认证的请求。读取规范与向第三方传输媒体时不得携带密钥，禁止在正文、日志或回复中泄露密钥。`
}
