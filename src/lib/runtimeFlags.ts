/** 构建期：是否期望服务端配置了 Mongo（生产 .env） */
export function mongoEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_MONGODB_ENABLED === 'true'
}