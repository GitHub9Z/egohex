import 'dotenv/config'
import { createServer } from 'node:http'
import { findPeople } from './findPeople'
import {
  handleLogout,
  handleMe,
  handleSendSms,
  handleVerifySms,
} from './auth/handlers'

const PORT = Number(process.env.PORT) || 8787

function applyCors(res: import('node:http').ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

const server = createServer(async (req, res) => {
  applyCors(res)

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const url = req.url?.split('?')[0] ?? ''

  if (req.method === 'POST' && url === '/api/auth/sms/send') {
    await handleSendSms(req, res)
    return
  }

  if (req.method === 'POST' && url === '/api/auth/sms/verify') {
    await handleVerifySms(req, res)
    return
  }

  if (req.method === 'GET' && url === '/api/auth/me') {
    await handleMe(req, res)
    return
  }

  if (req.method === 'POST' && url === '/api/auth/logout') {
    await handleLogout(req, res)
    return
  }

  if (req.method === 'POST' && url === '/api/find-people') {
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const body = JSON.parse(Buffer.concat(chunks).toString() || '{}') as {
        query?: string
        attachmentNames?: string[]
      }
      const result = await findPeople(body.query ?? '', body.attachmentNames ?? [])
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(result))
    } catch (err) {
      const message = err instanceof Error ? err.message : '检索失败'
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: message }))
    }
    return
  }

  if (req.method === 'GET' && url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: true }))
    return
  }

  res.writeHead(404)
  res.end('Not found')
})

server.listen(PORT, () => {
  console.log(`[egohex api] http://localhost:${PORT}`)
})