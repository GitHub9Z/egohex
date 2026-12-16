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
  private socket: tls.TLSSocket | null = null
  private buffer = ''
  private lines: string[] = []
  private queue: SmtpResponse[] = []
  private waiters: Array<(res: SmtpResponse) => void> = []
  private failure: Error | null = null

  async connect(c: SmtpConfig): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const socket = tls.connect({ host: c.host, port: c.port, servername: c.host }, () => resolve())
      this.socket = socket
      socket.setTimeout(20_000)
      socket.on('data', (chunk) => this.onData(chunk.toString('utf8')))
      socket.on('error', (err) => this.fail(err))
      socket.on('timeout', () => this.fail(new Error('SMTP 连接超时')))
      socket.once('error', reject)
    })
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
    while (this.waiters.length) this.waiters.shift()!( { code: 0, lines: [err.message] } )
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
  try {
    await conn.connect(c)
    requireCode(await conn.wait(), [220], '连接')
    requireCode(await conn.command('EHLO egohex.com'), [250], 'EHLO')
    requireCode(await conn.command('AUTH LOGIN'), [334], '认证')
    requireCode(await conn.command(Buffer.from(c.user).toString('base64')), [334], '用户名')
    requireCode(await conn.command(Buffer.from(c.pass).toString('base64')), [235], '密码')
    requireCode(await conn.command(`MAIL FROM:<${c.from}>`), [250], '发件人')
    requireCode(await conn.command(`RCPT TO:<${to}>`), [250, 251], '收件人')
    requireCode(await conn.command('DATA'), [354], 'DATA')
    const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`
    const body = [
      `From: EgoHex <${c.from}>`,
      `To: <${to}>`,
      `Subject: ${encodedSubject}`,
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
