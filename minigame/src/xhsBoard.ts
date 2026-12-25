// Xiaohongshu minitool leaderboard adapter. The H5 sandbox only exposes
// window.xhs.miniTool; the methods are an inner-test capability and may be
// unavailable on older clients or accounts without apiCloudStore access.

export type XhsRankRow = { rank: number; score: number; nickname: string | null }
export type XhsMyRank = { status: string; rank: number | null; score: number | null }

type XhsMiniTool = {
  submitScore?: (options: { board?: number; score: number }) => Promise<{ score?: number }>
  getRankList?: (options: { board?: number; period?: 'all' | 'month' | 'week' | 'day' }) => Promise<{
    data?: XhsRankRow[] | { data?: XhsRankRow[] }
  }>
  getMyRank?: (options: { board?: number; period?: 'all' | 'month' | 'week' | 'day' }) => Promise<
    XhsMyRank | { data?: XhsMyRank }
  >
}

type XhsHost = {
  miniTool?: XhsMiniTool
  launchOptions?: { miniToolEnv?: { buildVersion?: number | string } }
}

function xhs(): XhsHost | undefined {
  if (typeof globalThis === 'undefined') return undefined
  return (globalThis as unknown as { xhs?: XhsHost }).xhs
}

function boardOf(track: number) {
  return Math.max(1, Math.min(5, Math.round(track) + 1))
}

function errorMessage(error: unknown) {
  const item = (error ?? {}) as { errCode?: unknown; errMsg?: unknown; message?: unknown }
  const code = Number(item.errCode)
  if (code === 1005 || code === 1006)
    return '排行榜未开启，请先在发布配置开启排行榜并授权用户头像昵称'
  if (code === 10003) return '排行榜能力未开通，请联系平台'
  if (code === 2002) return '排行榜暂未就绪，请稍后重试'
  if (code === 2008) return '排行榜授权服务暂不可用，请稍后重试'
  if (code === 2009) return '排行榜请求过于频繁，请稍后重试'
  if (code === 2001) return '排行榜读取失败，请稍后重试'
  const text = typeof item.errMsg === 'string' ? item.errMsg : typeof item.message === 'string' ? item.message : ''
  return text || '排行榜暂不可用'
}

function versionSupported(host: XhsHost) {
  const raw = Number(host.launchOptions?.miniToolEnv?.buildVersion)
  if (!Number.isFinite(raw) || raw <= 0) return true
  return Math.floor(raw / 1000) >= 9510
}

function normalizeRows(result: unknown): XhsRankRow[] {
  const payload = result as { data?: unknown } | undefined
  const raw = payload?.data && !Array.isArray(payload.data) && typeof payload.data === 'object'
    ? (payload.data as { data?: unknown }).data
    : payload?.data
  if (!Array.isArray(raw)) return []
  return raw
    .map((row) => {
      const item = row as Partial<XhsRankRow>
      return {
        rank: Number(item.rank) || 0,
        score: Number(item.score) || 0,
        nickname: typeof item.nickname === 'string' && item.nickname.trim() ? item.nickname.trim() : null,
      }
    })
    .filter((row) => row.rank > 0)
}

function normalizeMy(result: unknown): XhsMyRank | null {
  const payload = result as { data?: XhsMyRank } | XhsMyRank | undefined
  const raw = payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<XhsMyRank>
  return {
    status: typeof item.status === 'string' ? item.status : 'UNKNOWN',
    rank: typeof item.rank === 'number' ? item.rank : null,
    score: typeof item.score === 'number' ? item.score : null,
  }
}

export class XhsLeaderboard {
  available() {
    const host = xhs()
    const tool = host?.miniTool
    if (!host || !tool || !versionSupported(host)) return false
    return (
      typeof tool.submitScore === 'function' &&
      typeof tool.getRankList === 'function' &&
      typeof tool.getMyRank === 'function'
    )
  }

  async submit(track: number, score: number) {
    const tool = xhs()?.miniTool
    if (!tool?.submitScore || !this.available()) return
    const value = Math.max(-1_000_000, Math.min(1_000_000, Math.round(score)))
    try {
      await tool.submitScore({ board: boardOf(track), score: value })
    } catch {
      // A leaderboard outage must never block local settlement.
    }
  }

  async load(track: number) {
    const tool = xhs()?.miniTool
    if (!tool || !this.available()) throw new Error('当前环境暂不支持排行榜')
    const board = boardOf(track)
    try {
      const [list, mine] = await Promise.all([
        tool.getRankList!({ board, period: 'all' }),
        tool.getMyRank!({ board, period: 'all' }),
      ])
      return { rows: normalizeRows(list), my: normalizeMy(mine) }
    } catch (error) {
      throw new Error(errorMessage(error))
    }
  }
}
