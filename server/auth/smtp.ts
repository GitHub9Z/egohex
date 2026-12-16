import { randomUUID } from 'node:crypto'
import net from 'node:net'
import tls from 'node:tls'

type SmtpConfig = { host: string; port: number; user: string; pass: string; from: string }

function smtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST ?? '').trim()
  const port = Number(process.env.SMTP_PORT ?? 465)
  const user = (process.env.SMTP_USER ?? '').trim()
  const pass = process.env.SMTP_PASS ?? ''
  const from = (process.env.SMTP_FROM ?? user).trim()
  if (!host || !port || !user || !pass || !from) return null
  return { host, port, user, pass, from }
}

export function smtpConfigured(): boolean {
  return smtpConfig() !== null
}

type SmtpResponse = { code: number; lines: string[] }

class SmtpConnection {
  private socket: net.Socket | null = null
  private buffer = ''
  private lines: string[] = []
  private queue: SmtpResponse[] = []
  private waiters: Array<(res: SmtpResponse) => void> = []
  private failure: Error | null = null

  /** 465 端口直接 TLS；其他端口（通常 587/25）先明文握手再 STARTTLS 升级 */
  async connect(c: SmtpConfig): Promise<void> {
    const implicitTls = c.port === 465
    await new Promise<void>((resolve, reject) => {
      const socket = implicitTls
        ? tls.connect({ host: c.host, port: c.port, servername: c.host }, () => resolve())
        : net.connect({ host: c.host, port: c.port }, () => resolve())
      socket.once('error', reject)
      this.attach(socket)
    })
  }

  async upgrade(host: string): Promise<void> {
    const plain = this.socket
    if (!plain) throw new Error('SMTP 连接已关闭')
    plain.removeAllListeners('data')
    await new Promise<void>((resolve, reject) => {
      const secure = tls.connect({ socket: plain, servername: host }, () => resolve())
      secure.once('error', reject)
      this.attach(secure)
    })
  }

  private attach(socket: net.Socket) {
    this.socket = socket
    socket.setTimeout(20_000)
    socket.on('data', (chunk) => this.onData(chunk.toString('utf8')))
    socket.on('error', (err) => this.fail(err))
    socket.on('timeout', () => this.fail(new Error('SMTP 连接超时')))
  }

  private onData(data: string) {
    this.buffer += data
    let idx = this.buffer.indexOf('\r\n')
    while (idx >= 0) {
      const line = this.buffer.slice(0, idx)
      this.buffer = this.buffer.slice(idx + 2)
      this.lines.push(line)
      if (/^\d{3} /.test(line)) {
        const res = { code: Number(line.slice(0, 3)), lines: [...this.lines] }
        this.lines = []
        const waiter = this.waiters.shift()
        if (waiter) waiter(res)
        else this.queue.push(res)
      }
      idx = this.buffer.indexOf('\r\n')
    }
  }

  private fail(err: Error) {
    this.failure = err
    while (this.waiters.length) this.waiters.shift()!({ code: 0, lines: [err.message] })
  }

  wait(): Promise<SmtpResponse> {
    const queued = this.queue.shift()
    if (queued) return Promise.resolve(queued)
    if (this.failure) return Promise.resolve({ code: 0, lines: [this.failure.message] })
    return new Promise((resolve) => this.waiters.push(resolve))
  }

  async command(line: string): Promise<SmtpResponse> {
    const pending = this.wait()
    this.socket?.write(`${line}\r\n`)
    return pending
  }

  close() {
    try { this.socket?.end() } catch { /* ignore */ }
    this.socket = null
  }
}

export async function sendSmtpMail(to: string, subject: string, text: string): Promise<void> {
  const c = smtpConfig()
  if (!c) throw new Error('SMTP 未配置')
  const conn = new SmtpConnection()
  const requireCode = (res: SmtpResponse, expected: number[], step: string) => {
    if (res.code === 0 || !expected.includes(res.code)) {
      throw new Error(`SMTP ${step} 失败: ${res.lines.slice(-1)[0] ?? res.code}`)
    }
  }
  const domain = c.from.split('@')[1] || 'egohex.com'
  try {
    await conn.connect(c)
    requireCode(await conn.wait(), [220], '连接')
    requireCode(await conn.command(`EHLO ${domain}`), [250], 'EHLO')
    if (c.port !== 465) {
      requireCode(await conn.command('STARTTLS'), [220], 'STARTTLS')
      await conn.upgrade(c.host)
      requireCode(await conn.command(`EHLO ${domain}`), [250], 'EHLO')
    }
    requireCode(await conn.command('AUTH LOGIN'), [334], '认证')
    requireCode(await conn.command(Buffer.from(c.user).toString('base64')), [334], '用户名')
    requireCode(await conn.command(Buffer.from(c.pass).toString('base64')), [235], '密码')
    requireCode(await conn.command(`MAIL FROM:<${c.from}>`), [250], '发件人')
    requireCode(await conn.command(`RCPT TO:<${to}>`), [250, 251], '收件人')
    requireCode(await conn.command('DATA'), [354], 'DATA')
    const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`
    // 缺少 Date / Message-ID 的邮件容易被 QQ、Gmail 判为垃圾邮件
    const body = [
      `From: EgoHex <${c.from}>`,
      `To: <${to}>`,
      `Subject: ${encodedSubject}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${randomUUID()}@${domain}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
    ].join('\r\n')
    const result = await conn.command(`${body}\r\n.`)
    requireCode(result, [250], '发送')
    await conn.command('QUIT').catch(() => {})
  } finally {
    conn.close()
  }
}
