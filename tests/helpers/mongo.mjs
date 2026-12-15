import { randomUUID } from 'node:crypto'
import { MongoClient } from 'mongodb'

// 每个用例独占一个临时库，永远不读取应用的连接字符串或数据库名。
export async function withDatabase(run) {
  const port = Number(process.env.INBOX_TEST_PORT || 27017)
  const client = new MongoClient(`mongodb://127.0.0.1:${port}`, { serverSelectionTimeoutMS: 5000 })
  try {
    await client.connect()
    const db = client.db(`test_egohex_${randomUUID()}`)
    try {
      await run(db)
    } finally {
      await db.dropDatabase()
    }
  } finally {
    await client.close()
  }
}
