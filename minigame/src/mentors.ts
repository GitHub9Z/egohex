import { rule } from '@/lib/miniBalance'
import { APPRENTICES, MENTOR_DAYS, type PilotCard } from '@/lib/miniMentor'
import { sparks } from '@/lib/miniGame'
import { type Portraits, shortName } from './avatar'
import type { Game } from './game'
import { blue, cyan, gold, ink, lavender, paper, rose, type Paint } from './paint'

const accents = [cyan, '#81baff', '#c49cff', '#ff9bbe', gold]

export function mentorView(p: Paint, g: Game, portraits: Portraits) {
  const board = g.board!
  const { master, pupils, pending, ancestors, inbox } = board
  const { width, left, right } = p.port
  const w = Math.min(width - left - right - 34, 676),
    x = (width + left - right - w) / 2,
    r = x + w,
    c = x + w / 2
  const info = (m: PilotCard, u: number, y: number, limit: number) => {
    portraits.draw(p, m.avatarUrl, u + 16, y, 32)
    p.text(shortName(m.name), u + 43, y - 8, 14, paper, 'left', limit - 46)
    p.text('#' + m.pilot, u + 43, y + 10, 11, lavender, 'left', limit - 46)
  }
  const dismiss = () => g.panel('board')
  const back = () => p.button(x + 14, 70, 46, 31, { icon: 'back' }, dismiss)
  const panel = g.mentorPanel
  if (g.masterSuccess && master) {
    p.hits.length = 0
    p.fill(0, 0, width, 360, '#070a25bc')
    p.panel(c - 162, 70, 324, 220, '#1a204a', gold)
    for (let i = 0; i < 12; i++) {
      const t = i * 2.4
      p.star(
        c + Math.sign(Math.cos(t)) * (98 + Math.abs(Math.cos(t)) * 34),
        146 + Math.sin(t) * 58,
        3 + Math.sin(g.elapsed / 230 + t) * 1.5,
        i % 2 ? cyan : gold,
      )
    }
    p.icon('trophy', c, 106, 40)
    p.title('拜师成功', c, 144, 23, gold)
    info(master, c - 80, 188, 181)
    p.button(c - 84, 230, 168, 40, '知道了', () => (g.masterSuccess = false), cyan, 17)
    return
  }
  if (panel === 'board') {
    const split = x + w * 0.49
    p.panel(x, 61, split - x - 5, 80)
    p.text('我在第 ' + (ancestors.length + 1) + ' 代', x + 14, 80, 14, gold, 'left')
    p.button(split - 79, 69, 62, 26, '师承', () => g.panel('chain'), blue, 13)
    if (master) {
      info({ ...master, name: '师傅 · ' + master.name }, x + 12, 115, split - x - 79)
      p.button(
        split - 76,
        103,
        59,
        26,
        master.unlockAt > g.now ? '详情' : '解除',
        () => (g.leaving = master),
        blue,
        12,
      )
    } else {
      p.text('暂无师傅', x + 14, 116, 13, lavender, 'left')
      p.button(split - 109, 101, 92, 29, '输入邀请码', () => g.panel('join'), cyan, 13)
    }
    p.panel(split + 5, 61, r - split - 5, 80, '#292047', '#946445')
    p.icon('spark', split + 30, 86, 31)
    p.score(sparks(pending), split + 51, 86, 21, 'spark', r - split - 146)
    p.button(
      r - 86,
      71,
      74,
      31,
      pending ? '领取' : '刷新',
      () => g.mentors(pending ? { action: 'claim', version: g.online!.version } : { action: 'view' }),
      pending ? gold : blue,
    )
    p.text(
      '直属实跑 +' + rule('mentorPct') + '%  ·  累计 ' + sparks(board.total),
      split + 19,
      121,
      13,
      gold,
      'left',
      r - split - 33,
    )
    const cell = (w + 8) / APPRENTICES
    for (let i = 0; i < APPRENTICES; i++) {
      const m = pupils.find((v) => v.slot === i)
      const l = x + i * cell,
        mid = l + (cell - 8) / 2,
        color = accents[i]
      p.panel(l, 155, cell - 8, 116, m ? '#17234b' : '#111937', m ? color : blue)
      p.text('0' + (i + 1), l + 9, 169, 10, m ? color : lavender, 'left')
      if (m) {
        p.star(mid + 26, 174, 3, color)
        portraits.draw(p, m.avatarUrl, mid, 190, 39)
        p.text(
          m.name === '未授权玩家' ? '#' + m.pilot.slice(-6) : shortName(m.name, 6),
          mid,
          224,
          14,
          paper,
          'center',
          cell - 18,
        )
        p.box(l + 6, 238, cell - 20, 24, ink)
        p.icon('spark', l + 19, 250, 18)
        p.score(sparks(m.earned), l + 31, 250, 13, 'spark', cell - 48)
        p.zone(l, 155, cell - 8, 116, () => (g.leaving = m))
      } else {
        p.box(mid - 20, 181, 40, 39, blue, 6)
        p.fill(mid - 9, 198, 18, 4, cyan)
        p.fill(mid - 2, 191, 4, 18, cyan)
        p.text('收徒', mid, 244, 14, lavender)
        p.zone(l, 155, cell - 8, 116, () => g.mentors({ action: 'code' }))
      }
    }
    const bw = (w - 30) / 4
    p.button(x, 288, bw, 37, '徒弟 ' + pupils.length + '/' + APPRENTICES, () => g.mentors())
    p.button(
      x + bw + 10,
      288,
      bw,
      37,
      '来信' + (inbox.length ? ' ' + inbox.length : ''),
      () => g.mentors({ action: 'view' }, 'inbox'),
      inbox.length ? gold : blue,
    )
    p.button(x + 2 * bw + 20, 288, bw, 37, '邀请好友', () => g.panel('invite'))
    p.button(x + 3 * bw + 30, 288, bw, 37, '邀请码', () => g.mentors({ action: 'code' }), cyan, 16)
  } else {
    p.panel(x, 60, w, 265)
    back()
    if (panel === 'chain' || panel === 'inbox') {
      const chain = panel === 'chain'
      const line = [{ pilot: g.pilot, name: g.name, avatarUrl: g.identity?.avatarUrl }, ...ancestors]
      const list = chain ? line : inbox
      const page = g.mentorPage,
        pages = Math.ceil(list.length / 4)
      p.title(chain ? '师承 · 我在第 ' + line.length + ' 代' : '收徒邀请', c, 86, 18)
      if (!list.length) p.text('暂无邀请', c, 204, 16, lavender)
      list.slice(page * 4, page * 4 + 4).forEach((m, i) => {
        const n = i + page * 4,
          y = 134 + i * 50
        p.box(x + 14, y - 22, w - 28, 44, ink)
        if (chain) {
          p.text('第 ' + (line.length - n) + ' 代', x + 64, y, 14, gold)
          info(m, x + 116, y, w - 245)
          p.text(
            n === 0
              ? '我'
              : n === 1
                ? '师傅'
                : n === 2
                  ? '师祖'
                  : n === line.length - 1
                    ? '开山师祖'
                    : '上代师祖',
            r - 36,
            y,
            14,
            cyan,
            'right',
          )
        } else {
          info(m, x + 30, y, w - 158)
          p.button(r - 121, y - 15, 92, 30, '查看邀请', () => (g.offer = inbox[n]), cyan)
        }
      })
      if (pages > 1) {
        p.button(r - 133, 71, 34, 29, { icon: 'back' }, () => (g.mentorPage = (page + pages - 1) % pages))
        p.text(page + 1 + '/' + pages, r - 74, 86, 12, lavender)
        p.button(r - 48, 71, 34, 29, { icon: 'next' }, () => (g.mentorPage = (page + 1) % pages))
      }
    } else if (panel === 'code') {
      p.title('收徒邀请码', c, 91, 20)
      p.box(c - 155, 120, 310, 68, ink, 7)
      for (const [i, digit] of Array.from(board.code ?? '').entries()) {
        const u = c + (i - 3.5) * 36
        p.score(digit, u, 155, 32, 'distance', 32, 'center')
      }
      p.text('拜师满 ' + MENTOR_DAYS + ' 天可解除', c, 210, 14, paper)
      const days = Math.ceil(((board.expiresAt ?? g.now) - g.now) / 86400000)
      p.text((days > 0 ? '剩余 ' + days + ' 天' : '已过期') + ' · 同平台使用', c, 235, 13, lavender)
      p.button(c - 90, 263, 180, 40, '分享邀请卡', () => g.shareMentor(), gold, 17)
    } else {
      const join = panel === 'join',
        len = join ? 8 : 10
      const chars = join ? '1234567890' : '0123456789ABCDEF',
        cols = chars.length / 2
      p.title(join ? '输入收徒邀请码' : '邀请好友 · 输入游戏 ID', c, 86, 17)
      p.text(g.mentorInput.padEnd(len, '_').split('').join(' '), c, 125, 21, cyan)
      const key = Math.min((w - 36) / cols, 64)
      Array.from(chars).forEach((v, i) => {
        p.button(
          c + ((i % cols) - cols / 2) * key + 3,
          149 + 49 * Math.floor(i / cols),
          key - 6,
          39,
          v,
          () => {
            if (g.mentorInput.length < len) g.mentorInput += v
          },
          blue,
          18,
        )
      })
      p.button(c - 146, 262, 94, 38, '退格', () => (g.mentorInput = g.mentorInput.slice(0, -1)))
      p.button(
        c - 37,
        262,
        184,
        38,
        join ? '查看师傅' : '发送邀请',
        () => {
          if (g.mentorInput.length !== len)
            return g.message('请输入 ' + len + ' 位' + (join ? '邀请码' : '游戏 ID'))
          g.mentors(
            join ? { action: 'preview', code: g.mentorInput } : { action: 'invite', pilot: g.mentorInput },
          )
        },
        g.mentorInput.length === len ? cyan : blue,
        16,
      )
    }
  }
  const offer = g.offer,
    leaving = g.leaving
  const person = offer ?? leaving
  if (!person) return
  p.hits.length = 0
  p.fill(0, 0, width, 360, '#070a25bc')
  p.panel(c - 182, 65, 364, 233)
  const remaining = leaving ? Math.max(0, Math.ceil((leaving.unlockAt - g.now) / 86400000)) : 0
  p.title(
    offer ? '确认拜师' : leaving === master ? '我的师傅' : '我的徒弟',
    c,
    95,
    19,
    offer || remaining ? gold : rose,
  )
  info(person, c - 87, 142, 193)
  if (remaining) {
    p.text('还需 ' + remaining + ' 天可解除', c, 197, 15, lavender)
    p.button(c - 76, 234, 152, 39, '返回', () => (g.leaving = undefined), cyan, 16)
    return
  }
  p.text(
    offer ? '师傅额外获得你实跑火花的 ' + rule('mentorPct') + '%' : '解除后停止累计，已得奖励保留',
    c,
    188,
    14,
    paper,
  )
  p.text(
    offer ? '你的火花不减少 · 满 ' + MENTOR_DAYS + ' 天可解除' : '仅影响你们两人的关系',
    c,
    211,
    13,
    lavender,
  )
  p.button(c - 152, 238, 141, 38, offer ? '拒绝' : '返回', () => {
    if (offer && 'invitation' in offer) g.mentors({ action: 'decline', invitation: offer.invitation })
    else g.offer = g.leaving = undefined
  })
  p.button(
    c + 11,
    238,
    141,
    38,
    offer ? '接受拜师' : '确认解除',
    () => {
      if (offer)
        g.mentors(
          'code' in offer
            ? { action: 'join', code: offer.code, pilot: offer.pilot }
            : { action: 'accept', invitation: offer.invitation },
        )
      else if (leaving) g.mentors({ action: 'leave', link: leaving.link })
    },
    offer ? gold : blue,
    16,
  )
}
