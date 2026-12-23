import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { localFont } from './host.mjs'
import { createCanvas } from '@napi-rs/canvas'

export function friendHost(profile, friends) {
  const canvas = createCanvas(1120, 392)
  const ctx = canvas.getContext('2d'),
    print = ctx.fillText.bind(ctx)
  const labels = []
  ctx.fillText = (t, ...args) => {
    labels.push(t)
    print(t, ...args)
  }
  let message
  const calls = [],
    writes = []
  const postMessage = (m) => {
    labels.length = 0
    message(structuredClone(m))
  }
  runInNewContext(readFileSync(new URL('../dist/wechat/friends/index.js', import.meta.url), 'utf8'), {
    wx: {
      loadFont: (path) => localFont('wechat', path),
      getSharedCanvas: () => canvas,
      createCanvas: () => createCanvas(1, 1),
      getFriendCloudStorage(o) {
        calls.push('read')
        o.success({ data: structuredClone(friends) })
      },
      onMessage(cb) {
        message = cb
      },
    },
  })
  return {
    calls,
    writes,
    labels,
    wx: {
      login({ success }) {
        success({ code: 'test' })
      },
      request({ data, success }) {
        calls.push(data.op)
        success({
          statusCode: 200,
          data: {
            now: 1000,
            pilot: 'DEMO',
            token: 'demo',
            version: 0,
            profile: structuredClone(profile),
            leaders: [],
          },
        })
      },
      getOpenDataContext() {
        return { canvas, postMessage }
      },
      setUserCloudStorage({ KVDataList, success }) {
        calls.push('write')
        writes.push(structuredClone(KVDataList))
        success()
      },
      removeUserCloudStorage({ success }) {
        calls.push('delete')
        success()
      },
    },
  }
}
export function friend(nickname, meters, parts, ride, scene) {
  const [head, body, back] = parts.split('/')
  const value = JSON.stringify({ best: [meters, 0, 0, 0], look: { head, body, back, scene }, ride })
  return { nickname, openid: nickname, KVDataList: [{ key: 'jetShowcase1', value }] }
}
