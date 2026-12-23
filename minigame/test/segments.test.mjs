import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerModules } from '../../scripts/load-server-modules.mjs'

const hooks = loadServerModules()
const { OnlineGame } = await import('../src/online.ts')
const { SEGMENT_TICKS, fresh } = await import('../../src/lib/miniGame.ts')
hooks.deregister()

function session() {
  const requests = [],
    storage = new Map()
  let version = 1
  const api = new OnlineGame({
    request: (o) => requests.push(o),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: (key) => storage.delete(key),
  })
  api.pilot = 'TEST'
  api.begin('ticket')
  const ack = () => {
    const { data, success } = requests.shift()
    const receipt =
      data.segment.mode === 'save' ? undefined : { units: 180, record: false, bonus: 0, extracted: true }
    success({
      statusCode: 200,
      data: { pilot: 'TEST', profile: fresh(), version: ++version, now: 500, receipt },
    })
  }
  return { api, requests, storage, ack }
}
test('恰好第 2700 帧进门只提交终局，没有空分段', async () => {
  const { api, requests, storage, ack } = session()
  api.record({ tick: SEGMENT_TICKS - 1, pressed: false }, true)
  api.finish(SEGMENT_TICKS, true)
  const done = api.flush()
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].data.segment, {
    id: 'ticket',
    from: 0,
    ticks: SEGMENT_TICKS,
    edges: [SEGMENT_TICKS - 1],
    actions: [],
    mode: 'extract',
  })
  ack()
  assert.ok((await done).receipt)
  assert.equal(storage.size, 0)
})
test('分段还在同步时结束，先确认上一段，后发终局，断线只剩未确认的一段', async () => {
  const { api, requests, storage, ack } = session()
  api.record({ tick: 4, pressed: false }, true)
  api.record({ tick: SEGMENT_TICKS, pressed: true }, false, [SEGMENT_TICKS, 'skill'])
  assert.equal(requests[0].data.segment.mode, 'save')
  assert.deepEqual(requests[0].data.segment.edges, [4])
  api.finish(SEGMENT_TICKS + 3, true)
  const done = api.flush()
  assert.equal(requests.length, 1)
  assert.equal([...storage.values()][0].length, 2)
  ack()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(requests.length, 1)
  const final = requests.shift()
  assert.equal(final.data.segment.from, SEGMENT_TICKS)
  assert.deepEqual(final.data.segment.edges, [SEGMENT_TICKS])
  assert.deepEqual(final.data.segment.actions, [[SEGMENT_TICKS, 'skill']])
  final.fail()
  await assert.rejects(done)
  assert.equal(requests.length, 0)
  assert.deepEqual([...storage.values()][0], [final.data.segment])
  const retry = api.flush()
  assert.deepEqual(requests[0].data, final.data)
  ack()
  assert.ok((await retry).receipt)
  assert.equal(storage.size, 0)
})
