import { friendKey, showcase, type BoardMessage } from './showcase'
import type { Profile } from '@/lib/miniGame'

type Callbacks = { success(): void; fail(): void }
interface Context {
  canvas: HTMLCanvasElement
  postMessage(m: BoardMessage): void
}
export interface FriendHost {
  getOpenDataContext?(): Context
  setUserCloudStorage?(options: Callbacks & { KVDataList: { key: string; value: string }[] }): void
  removeUserCloudStorage?(options: Callbacks & { keyList: string[] }): void
}

// Consent lasts for the active login. Serialize writes so an old in-flight
// publication can never undo a later request to leave.
export class FriendBoard {
  private context?: Context
  private active = false
  private last = ''
  private writes = Promise.resolve()
  private session = 0
  constructor(private host: FriendHost) {}
  get joined() {
    return this.active
  }
  get canvas() {
    return this.context?.canvas
  }
  get supported() {
    return !!(
      this.host.getOpenDataContext &&
      this.host.setUserCloudStorage &&
      this.host.removeUserCloudStorage
    )
  }
  private store(value?: string) {
    const write = this.writes.then(
      () =>
        new Promise<void>((resolve, reject) => {
          const cb = { success: () => resolve(), fail: () => reject(new Error('微信同步失败')) }
          if (value === undefined) this.host.removeUserCloudStorage!({ ...cb, keyList: [friendKey] })
          else this.host.setUserCloudStorage!({ ...cb, KVDataList: [{ key: friendKey, value }] })
        }),
    )
    this.writes = write.catch(() => {})
    return write
  }
  async show(p: Profile, track: number) {
    if (!this.supported) throw new Error('请更新微信')
    this.context ??= this.host.getOpenDataContext!()
    const { canvas } = this.context
    canvas.width = 1120
    canvas.height = 392
    const mine = showcase(p)
    const value = JSON.stringify(mine)
    await this.store(value)
    this.last = value
    this.active = true
    this.context.postMessage({ op: 'load', track })
  }
  move(op: 'select' | 'page', index: number) {
    this.context?.postMessage({ op, index })
  }
  close() {
    this.context?.postMessage({ op: 'close' })
  }
  reset() {
    this.active = false
    this.last = ''
    this.session++
    this.close()
  }
  async leave() {
    this.reset()
    await this.store()
  }
  update(p: Profile, fail: () => void) {
    if (!this.active) return
    const value = JSON.stringify(showcase(p))
    if (value === this.last) return
    this.last = value
    const session = this.session
    void this.store(value).catch(() => {
      if (session === this.session && this.last === value) {
        this.last = ''
        fail()
      }
    })
  }
}
