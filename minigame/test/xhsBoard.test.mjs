import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'

const hooks = loadServerModules()
const { XhsLeaderboard } = await import('../src/xhsBoard.ts')
hooks.deregister()

test('小红书小工具排行榜：提交里程、读取前五与我的名次，缺少接口时降级', async () => {
  const calls = []
  globalThis.xhs = {
    launchOptions: { miniToolEnv: { buildVersion: 9510000 } },
    miniTool: {
      async submitScore(options) {
        calls.push(options)
        return { score: options.score }
      },
      async getRankList(options) {
        calls.push({ list: options })
        return {
          data: [
            { rank: 1, score: 500, nickname: '飞行员甲' },
            { rank: 2, score: 300, nickname: null },
          ],
        }
      },
      async getMyRank(options) {
        calls.push({ mine: options })
        return { status: 'EXACT', rank: 3, score: 420 }
      },
    },
  }
  try {
    const board = new XhsLeaderboard()
    assert.equal(board.available(), true)
    await board.submit(2, 1234.6)
    assert.deepEqual(calls[0], { board: 3, score: 1235 })
    const data = await board.load(2)
    assert.deepEqual(calls[1], { list: { board: 3, period: 'all' } })
    assert.deepEqual(calls[2], { mine: { board: 3, period: 'all' } })
    assert.deepEqual(data.rows, [
      { rank: 1, score: 500, nickname: '飞行员甲' },
      { rank: 2, score: 300, nickname: null },
    ])
    assert.deepEqual(data.my, { status: 'EXACT', rank: 3, score: 420 })
    globalThis.xhs.launchOptions.miniToolEnv.buildVersion = 9500000
    assert.equal(board.available(), false)
    await assert.rejects(() => board.load(0), /暂不支持排行榜/)
    globalThis.xhs.launchOptions.miniToolEnv.buildVersion = 9510000
    globalThis.xhs.miniTool.getRankList = async () => {
      throw { errCode: 1005, errMsg: 'leaderboard unauthorized' }
    }
    await assert.rejects(() => board.load(0), /排行榜未开启/)
  } finally {
    delete globalThis.xhs
  }
})
