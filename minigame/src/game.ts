import { advance, flightUnits, HZ, newRun, startPower, type Starter } from '@/lib/jetRun'
import { canExtract, cargoFor } from '@/lib/jetLoot'
import { createJetInput } from '@/lib/jetInput'
import type { Command } from '@/lib/jetSkills'
import { RIDES } from '@/lib/jetMounts'
import { deposit, type VaultAction } from '@/lib/treasures'
import { type DrawCount } from '@/lib/starBeast'
import { type JetSet, combinationKey, compareSets } from '@/lib/jetSets'
import { localLots, position, positions, type LandChange, type PortView, type Landmark } from '@/lib/miniPort'
import { albumSet, availablePacks, shopPage, tradeRates } from '@/lib/miniAlbum'
import {
  changeInventory,
  normalizeProfile,
  flightLoadout,
  creditProgress,
  type Loadout,
  type Result,
  chestBonus,
  UNIT,
  type GameReply,
  type Profile,
  type Purchase,
  type Rank,
} from '@/lib/miniGame'
import { NetworkError, type WeChatGame } from './online'

export type Screen =
  | 'login'
  | 'privacy'
  | 'leaders'
  | 'friends'
  | 'port'
  | 'shop'
  | 'sync'
  | 'home'
  | 'help'
  | 'packs'
  | 'album'
  | 'scenes'
  | 'parts'
  | 'reveal'
  | 'closet'
  | 'dragons'
  | 'vault'
  | 'flight'
  | 'gate'
  | 'paused'
  | 'fall'
  | 'result'
export type Sound = 'tap' | 'launch' | 'coin' | 'find' | 'crash' | 'charge' | 'clear'
export interface Effects {
  save: (data: Profile) => boolean
  play: (name: Sound) => void
  now: () => number
  random: () => number
}

const frame = 1000 / HZ
export class Game {
  screen: Screen = 'home'
  run = newRun(1)
  track = 0
  starter: Starter = 'rush'
  outfit = 0
  selection = 0
  opened: JetSet[] = []
  bonusRides: string[] = []
  revealAt = 0
  lastPacks = 0
  resultAt = 0
  private fanfare = false
  private catalog?: { keys: string[]; sold: string[]; length: number; items: JetSet[] }
  shopItems: JetSet[] = []
  shopTotal = 0
  shopIndex = 0
  confirmOrder?: { item: JetSet; kind: 'buy' | 'sell' }
  loadout?: Loadout
  passedAt = -100
  passed?: Landmark
  land: PortView = { buildings: [], stats: {} }
  landPage = 0
  building?: { id: number; level: number; target: number; sell: boolean }
  get pilot() {
    return this.connected ? this.online!.pilot : '本机'
  }
  get offlineLots() {
    return localLots(this.profile.lots, this.track, this.pilot)
  }
  visitLand(track = this.track, refresh = false) {
    const open = (data: PortView) => {
      this.show('port')
      this.track = track
      this.land = data
      const mine = data.buildings.find((b) => b.owner === this.pilot)
      if (!refresh) this.landPage = mine ? Math.floor((mine.id % positions.length) / 3) : 0
    }
    const api = this.online
    if (!api || !this.connected)
      return open({ buildings: localLots(this.profile.lots, track, this.pilot), stats: {} })
    void this.work('读取航站', async () => {
      const data = await api.send({ op: 'port', track })
      this.accept(data)
      if (!data.port) throw new NetworkError('航站暂未开放')
      open(data.port)
    })
  }
  collect() {
    const before = this.profile.units
    this.change({ kind: 'collect', track: this.track }, 'clear', () =>
      this.message('航站 +' + (this.profile.units - before) / UNIT + ' 火花'),
    )
  }
  shopFilter = ''
  visitShop(page = 0, filter = '') {
    const part = filter && filter !== 'mine' ? filter : undefined
    const accept = (data: ReturnType<typeof shopPage>) => {
      this.shopFilter = filter
      this.shopItems = data.keys.map(albumSet)
      this.shopTotal = data.total
      this.shopIndex = data.page
      this.show('shop')
    }
    const api = this.online
    if (filter === 'mine' || !api || !this.connected)
      return accept(shopPage(this.profile.album.sold, page, part))
    void this.work('加载中', async () => {
      const data = await api.send({ op: 'shop', page, part })
      this.accept(data)
      if (!data.shop) throw new NetworkError('商店暂未开放')
      accept(data.shop)
    })
  }
  order() {
    const order = this.confirmOrder
    if (!order) return
    this.confirmOrder = undefined
    const { kind, item } = order
    const key = combinationKey(item.parts)
    this.change({ kind, key }, 'clear', () => {
      if (kind === 'buy') {
        this.viewSet(albumSet(key))
        this.message('已收入套装')
      } else {
        this.selection = Math.max(0, Math.min(this.collection.length - 1, this.selection))
        this.message('已回收  +' + tradeRates[item.tier].sell + ' 火花')
      }
    })
  }
  construct(order: LandChange) {
    if (!this.building) return
    this.building = undefined
    this.change(order, 'clear', () => {
      if (!this.connected) this.land.buildings = this.offlineLots
      this.message(
        order.kind === 'sellLand'
          ? '地块已售出  +' + order.quote / UNIT + ' 火花'
          : order.level
            ? '航站已升级'
            : '已建成 · 航线已点亮',
      )
    })
  }
  get collection() {
    const { keys, sold } = this.profile.album
    if (this.catalog?.keys !== keys || this.catalog.sold !== sold || this.catalog.length !== keys.length) {
      const removed = new Set(sold)
      this.catalog = {
        keys,
        sold,
        length: keys.length,
        items: keys.flatMap((k) => (removed.has(k) ? [] : [albumSet(k)])).sort(compareSets),
      }
    }
    return this.catalog.items
  }
  get packs() {
    return availablePacks(this.profile.album)
  }
  get revealAge() {
    return this.elapsed - this.revealAt
  }
  get golden() {
    return this.opened[0]?.tier === 'SSR'
  }
  get revealDuration() {
    return this.golden ? 1750 : 1330
  }
  skip() {
    this.revealAt = this.elapsed - this.revealDuration
  }
  viewSet(item: JetSet) {
    this.show('album')
    this.selection = Math.max(
      0,
      this.collection.findIndex((s) => s.id === item.id),
    )
  }
  wear(item: JetSet) {
    this.change({ kind: 'wear', key: combinationKey(item.parts) }, 'find', () => {
      this.show('home')
      this.message('#' + item.id + ' 已穿戴')
    })
  }
  scene(index: number) {
    this.change({ kind: 'scene', index }, 'find', () => {
      this.show('home')
      this.message('背景已更换')
    })
  }
  open(count: DrawCount) {
    if (this.busy || (this.screen !== 'packs' && this.screen !== 'reveal')) return
    if (this.screen === 'reveal' && this.revealAge < this.revealDuration) return
    if (count > this.packs) return this.message('可开卡包不足')
    const start = this.profile.album.keys.length,
      rides = this.profile.rides.length
    this.change({ kind: 'open', count }, 'charge', () => {
      const keys = this.profile.album.keys
      if (keys.length !== start + count) return this.message('请在套装中查看')
      this.opened = keys.slice(start).map(albumSet).sort(compareSets)
      this.bonusRides = this.profile.rides.slice(rides)
      this.revealAt = this.elapsed
      this.fanfare = false
      this.show('reveal')
    })
  }
  dragon = 0
  relic = 0
  readonly input = createJetInput()
  elapsed = 0
  fall = 0
  notice = ''
  noticeUntil = 0
  receipt: Result = { extracted: false, units: 0, bonus: 0, record: false }
  busy = ''
  problem = ''
  connected = false
  hidden = false
  leaders: Rank[] = []
  profile: Profile
  private recovering = false
  private settled = false
  private remainder = 0
  private tap = { key: '', at: 0 }
  private ignoreUntil = 0
  constructor(
    private guest: Profile,
    private effects: Effects,
    readonly online?: WeChatGame,
  ) {
    this.profile = guest
    this.outfit = guest.equipped
    if (online) this.screen = 'login'
  }
  get now() {
    return this.effects.now() + (this.connected ? this.online!.clockOffset : 0)
  }
  private accept(data: GameReply) {
    if (data.port) this.land = data.port
    this.profile = normalizeProfile({ ...data.profile, sound: this.guest.sound })
    this.online?.friends.update(this.profile, () => this.message('好友榜同步失败，请刷新'))
  }
  private async work(label: string, action: () => Promise<void>) {
    if (this.busy) return
    this.busy = label
    this.problem = ''
    try {
      await action()
    } catch (error) {
      const code = error instanceof NetworkError ? error.status : 0
      const message = error instanceof NetworkError ? error.message : '连接失败，请重试'
      if (code === 401 || code === 409 || code === 410 || (code === 400 && this.online?.pending)) {
        if (code !== 401) await this.online?.abandon()
        this.local('login')
      }
      if (['login', 'sync', 'fall'].includes(this.screen)) this.problem = message
      else this.message(message)
    } finally {
      this.busy = ''
    }
  }
  login() {
    const api = this.online
    if (!api) return
    void this.work('连接中', async () => {
      this.accept(await api.connect())
      this.connected = true
      this.outfit = this.profile.equipped
      if (api.pending) {
        this.recovering = true
        this.show('sync')
        await this.confirm()
      } else this.show('home')
    })
  }
  local(screen: 'login' | 'home' = 'home') {
    this.online?.friends.reset()
    this.profile = this.guest
    this.outfit = this.profile.equipped
    this.connected = false
    this.problem = ''
    this.show(screen)
  }
  friendsVisible = false
  openFriends() {
    this.friendsVisible = false
    this.show('friends')
    if (this.online?.friends.joined) this.syncFriends()
  }
  syncFriends(leave = false) {
    const board = this.online?.friends
    if (!this.connected || !board) return
    void this.work('同步中', async () => {
      try {
        if (leave) {
          await board.leave()
          this.friendsVisible = false
          this.show('leaders')
          this.message('已清除好友榜展示')
        } else {
          await board.show(this.profile, this.track)
          this.friendsVisible = true
        }
      } catch {
        this.friendsVisible = false
        this.message(leave ? '清除失败，请重试' : '好友榜暂不可用，请重试')
      }
    })
  }
  ranking() {
    const api = this.online
    if (!api || !this.connected) return
    void this.work('加载中', async () => {
      const data = await api.send({ op: 'leaderboard', track: this.track })
      this.accept(data)
      this.leaders = data.leaders ?? []
      this.show('leaders')
    })
  }
  get alpha() {
    return this.screen === 'flight' ? this.remainder / frame : 1
  }
  get income() {
    const s = this.run
    return flightUnits(s.meters, s.coins, s.track, s.perks)
  }
  get accepting() {
    return !this.busy && this.elapsed >= this.ignoreUntil
  }
  sound(name: Sound) {
    if (this.profile.sound) this.effects.play(name)
  }
  message(text: string) {
    this.notice = text
    this.noticeUntil = this.elapsed + 1700
  }
  private save() {
    if (!this.effects.save(this.guest)) this.message('未能保存进度')
  }
  toggleSound() {
    this.guest.sound = this.profile.sound = !this.profile.sound
    this.save()
    this.sound('tap')
  }
  show(screen: Screen) {
    this.input.clear()
    this.tap.key = ''
    this.remainder = 0
    this.notice = ''
    if (this.screen === 'friends') this.online?.friends.close()
    this.confirmOrder = undefined
    this.building = undefined
    this.screen = screen
    this.selection = 0
    if (screen !== 'reveal') this.opened = []
    if (screen === 'result') this.resultAt = this.elapsed
    if (screen === 'gate' || screen === 'result') this.ignoreUntil = this.elapsed + 260
  }
  start() {
    const api = this.online
    if (!this.connected || !api)
      return this.launch(
        1 + Math.floor(this.effects.random() * 0x7ffffffe),
        flightLoadout(this.profile, this.offlineLots),
      )
    void this.work('准备起飞', async () => {
      const data = await api.send({
        op: 'start',
        rules: 'gear',
        track: this.track,
        starter: this.starter,
        version: api.version,
      })
      if (!data.ticket?.precision) throw new NetworkError('云端需要升级，请先本机试玩')
      this.accept(data)
      api.begin(data.ticket.id)
      this.launch(data.ticket.seed, data.ticket.loadout)
    })
  }
  private launch(seed: number, loadout?: Loadout) {
    this.passedAt = -100
    this.passed = undefined
    this.loadout = loadout
    this.recovering = this.settled = false
    this.run = newRun(seed, undefined, this.track, true, true, loadout?.perks)
    startPower(this.run, this.starter)
    this.fall = 0
    this.show(this.hidden ? 'paused' : 'flight')
    if (!this.hidden) this.sound('launch')
  }
  pause() {
    if (this.screen === 'flight') this.show('paused')
  }
  abandon() {
    if (!this.connected) return this.show('home')
    void this.work('同步中', async () => {
      await this.online!.abandon()
      this.show('home')
    })
  }
  discard(command: Command) {
    const key = command.join('/')
    if (key === this.tap.key && this.elapsed - this.tap.at < 340) {
      this.input.enqueue(command, this.run.tick)
      this.tap.key = ''
    } else this.tap = { key, at: this.elapsed }
  }
  // One transition owns the entire settlement. A second touch or a resume cannot pay twice.
  private settle(extract: boolean) {
    const s = this.run
    if (extract ? this.screen !== 'gate' || !canExtract(s) : this.screen !== 'flight' || !s.ended) return
    if (this.connected) {
      this.online!.finish(s.tick, extract)
      this.show(extract ? 'sync' : 'fall')
      this.sound(extract ? 'clear' : 'crash')
      this.sync()
      return
    }
    const p = this.profile
    const cargo = cargoFor(s, extract)
    const bonus = s.slotAt > 0 ? chestBonus(s.meters) : 0
    const previous = this.packs
    creditProgress(p, s.meters, this.loadout)
    this.lastPacks = this.packs - previous
    this.receipt = {
      extracted: extract,
      units: this.income,
      bonus,
      record: s.meters > p.best[s.track],
    }
    p.best[s.track] = Math.max(p.best[s.track], s.meters)
    p.flights++
    p.units += this.income + bonus * UNIT
    if (cargo?.extracted) p.vault = deposit(p.vault, cargo.items)
    this.show(extract ? 'result' : 'fall')
    this.save()
    this.sound(extract ? 'clear' : 'crash')
  }
  extract() {
    this.settle(true)
  }
  sync() {
    void this.work('结算中', () => this.confirm())
  }
  private async confirm() {
    const data = await this.online!.flush()
    if (!data?.receipt) throw new NetworkError('结算未确认')
    const previous = this.packs
    this.accept(data)
    this.lastPacks = Math.max(0, this.packs - previous)
    this.receipt = data.receipt
    this.settled = true
    if (this.recovering) {
      this.show('home')
      this.message('上一局已结算')
    } else if (this.screen !== 'fall') this.show('result')
  }
  private change(change: Purchase, sound: Sound, success?: () => void) {
    const api = this.online
    if (!api || !this.connected) {
      const error = changeInventory(this.profile, change, this.now, (max) =>
        Math.floor(max * this.effects.random()),
      )
      if (error) return this.message(error)
      this.sound(sound)
      this.save()
      success?.()
      return
    }
    void this.work('同步中', async () => {
      try {
        this.accept(await api.send({ op: 'change', change, version: api.version }))
        this.sound(sound)
        success?.()
      } catch (error) {
        // A lost purchase response can mean the payment already succeeded. Read, never resubmit.
        if (error instanceof NetworkError && (error.status === 0 || error.status >= 500)) {
          this.accept(
            await api.send(this.screen === 'port' ? { op: 'port', track: this.track } : { op: 'profile' }),
          )
          this.message(change.kind === 'open' ? '已同步，请在套装中核对' : '已同步，请核对存档')
        } else if (error instanceof NetworkError && error.status === 400 && this.screen === 'port') {
          // Refresh the quote after a competing purchase or a new pass. Never resubmit an order.
          this.accept(await api.send({ op: 'port', track: this.track }))
          this.message(error.message.replace('请刷新', '已刷新'))
        } else throw error
      }
    })
  }
  updateVault(command: VaultAction) {
    this.change(
      { kind: 'vault', command },
      command.action === 'claim' || command.action === 'sell' ? 'clear' : 'find',
    )
  }
  equip() {
    this.change({ kind: 'outfit', index: this.outfit }, 'find')
  }
  unlock() {
    const ride = RIDES[this.dragon]
    if (ride.price && !this.profile.rides.includes(ride.id))
      this.change({ kind: 'skin', id: ride.id }, 'clear')
  }
  advanceTime(dt: number) {
    const delta = Math.min(Math.max(dt, 0), 120)
    this.elapsed += delta
    if (this.screen === 'reveal' && !this.fanfare && this.revealAge > this.revealDuration * 0.68) {
      this.fanfare = true
      this.sound(this.golden ? 'clear' : 'find')
    }
    if (this.screen === 'fall') {
      this.fall += delta / frame
      if (this.fall >= 72) this.show(this.connected && !this.settled ? 'sync' : 'result')
      return
    }
    if (this.screen !== 'flight') return
    const s = this.run
    this.remainder += delta
    while (this.remainder + 1e-7 >= frame) {
      this.remainder -= frame
      const held = this.input.sample(s.pressed)
      const action = this.input.act(s)
      if (this.connected) this.online!.record(s, held, action)
      const before = s.meters
      advance(s, held)
      if (before !== s.meters && this.loadout) {
        const passed = this.loadout.buildings.find(
          (b) => position(b.id)[0] > before && position(b.id)[0] <= s.meters,
        )
        if (passed) {
          this.passed = passed
          this.passedAt = s.tick
        }
      }
      if (s.ended) return this.settle(false)
      if (s.hunt?.entered === s.tick) {
        this.show('gate')
        this.sound('find')
        return
      }
      if (s.cast === s.tick - 1 || s.boarded === s.tick || s.dealt === s.tick) this.sound('charge')
      else if (s.hunt?.found === s.tick || s.powered === s.tick || s.slotAt === s.tick) this.sound('find')
      else if (s.coinAt === s.tick) this.sound('coin')
    }
  }
}
