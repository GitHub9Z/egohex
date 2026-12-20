import { MongoClient } from 'mongodb'

// 维护脚本共享一个连接，跳过应用启动时无关的历史迁移。
const uri = process.env.MONGODB_URI?.trim()
export const mongoEnabled = () => Boolean(uri)
let client
export async function getDb() {
  if (!client) {
    client = new MongoClient(uri)
    await client.connect()
  }
  return client.db(process.env.MONGODB_DB?.trim() || 'egohex')
}

export async function closeDb() {
  await client?.close()
}
