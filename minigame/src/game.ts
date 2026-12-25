import {
  invitePattern,
  type MentorBoard,
  type MentorAction,
  type MentorOffer,
  type Connection,
} from '@/lib/miniMentor'
import { setClientBalance, currentBalance } from '@/lib/miniBalance'
import { advance, HZ, newRun, START_HOVER, ultimateReady } from '@/lib/jetRun'
import { canExtract, cargoFor } from '@/lib/jetLoot'
import { createJetInput } from '@/lib/jetInput'
import { applyAction, type Action, type Command } from '@/lib/jetSkills'
import { RIDES, type Chassis } from '@/lib/jetMounts'
import { deposit, type TreasureId } from '@/lib/treasures'
import type { Exhibit } from '@/lib/miniVault'
import { canLaunch, returnGear, spendKit, type KitChange, type Supply } from '@/lib/miniKit'
import { tipsAt, type TipKind } from './tips'
import { type DrawCount } from '@/lib/starBeast'
import { type JetSet, combinationKey, compareSets } from '@/lib/jetSets'
import {
  localLots,
  position,
  pageOf,
  pilotName,
  byDistance,
  collectOffline,
  offlineDay,
  type LandChange,
  type PortView,
  type Landmark,
} from '@/lib/miniPort'
import { albumSet, availablePacks, totalPacks, shopPage, tradeRates } from '@/lib/miniAlbum'
import { DEFAULT_PACK, isPackId, packById, packPrice, type PackId } from '@/lib/miniPacks'
import {
  activeRide,
  payout,
  preparedRun,
  changeInventory,
  normalizeProfile,
  flightLoadout,
  creditProgress,
  type Loadout,
  type Result,
  chestBonus,
  UNIT,
  type PilotIdentity,
  type IdentityProof,
  type GameReply,
  type Profile,
  type Purchase,
  type Rank,
} from '@/lib/miniGame'
import { NetworkError, type OnlineGame } from './online'
import { XhsLeaderboard, type XhsMyRank, type XhsRankRow } from './xhsBoard'

declare const MINI_WECHAT: boolean
declare const MINI_WEB: boolean

export type Screen =
  | 'login'
  | 'privacy'
  | 'identity'
  | 'leaders'
  | 'friends'
  | 'xhsRank'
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
  | 'dragons'
  | 'vault'
  | 'mentors'
  | 'supplies'
  | 'flight'
  | 'card'
  | 'tip'
  | 'gate'
  | 'paused'
  | 'fall'
  | 'result'
export type Sound = 'tap' | 'launch' | 'coin' | 'find' | 'crash' | 'charge' | 'clear'
export interface Effects {
  save: (data: Profile) => boolean
  play: (name: Sound, count?: number) => void
  now: () => number
  random: () => number
}

type ProfileReader = () => Promise<IdentityProof | string>
const frame = 1000 / HZ
export class Game {
  screen: Screen = 'home'
  run = newRun(1)
  track = 0
  supply: Supply = 'boost'
  tip?: TipKind
  // Gear brought home by the last offline extraction.
  returned: string[] = []
  ultPressAt = -1000
  private pick?: [number, string]
  shelfPage = 0
  expandQuote?: number
  recycle?: TreasureId
  selection = 0
  opened: JetSet[] = []
  flipped: boolean[] = []
  openedPack: PackId = DEFAULT_PACK
  pack: PackId = DEFAULT_PACK
  bonusRides: string[] = []
  revealAt = 0
  tear = 0
  lastPacks = 0
  resultAt = 0
  private fanfare = false
  private catalog?: { keys: string[]; sold: string[]; length: number; items: JetSet[] }
  shopItems: JetSet[] = []
  shopTotal = 0
  shopIndex = 0
  confirmOrder?: { item: JetSet; kind: 'buy' | 'sell' }
  loadout?: Loadout
  private nextStation = 0
  passedAt = -100
  passed?: Landmark
  land: PortView = { buildings: [], stats: {} }
  landPage = 0
  rename?: number
  identity?: PilotIdentity
  get name() {
    return this.identity?.name || pilotName(this.pilot, this.profile.callsign)
  }
  saveName(choice: number) {
    this.change({ kind: 'callsign', choice }, 'find', () => {
      this.rename = undefined
      const mine = this.land.buildings.find((b) => b.owner === this.pilot)
      if (mine) mine.name = this.name
    })
  }
  building?: { id: number; level: number; target: number; sell: boolean }
  get pilot() {
    return this.connected ? this.online!.pilot : '本机'
  }
  get offlineLots() {
    return localLots(this.profile.lots, this.track, this.pilot, this.profile.callsign)
  }
  visitLand(track = this.track, refresh = false) {
    const open = (data: PortView) => {
      this.show('port')
      this.track = track
      this.land = data
      const mine = data.buildings.find((b) => b.owner === this.pilot)
      if (!refresh) this.landPage = mine ? pageOf(mine.id) : 0
    }
    const api = this.online
    if (!api || !this.connected)
      return open({
        buildings: localLots(this.profile.lots, track, this.pilot, this.profile.callsign),
        stats: {},
      })
    void this.work('读取航站', async () => {
      const data = await api.send({ op: 'port', track })
      this.accept(data)
      if (!data.port) throw new NetworkError('航站暂未开放')
      open(data.port)
    })
  }
  collect() {
    if (!this.connected) {
      const amount = collectOffline(this.profile.lots, this.track, this.now)
      if (!amount) return this.message('今天暂无可领收益')
      this.profile.units += amount
      this.save()
      this.message('航站 +' + amount / UNIT + ' 火花')
      return
    }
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
      if (!this.connected) {
        const lot = this.profile.lots.find((l) => l.id === order.id)
        if (lot && order.kind === 'build' && !order.level) lot.claimed = -offlineDay(this.now) - 1
        this.land.buildings = this.offlineLots
      }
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
    return availablePacks(this.profile.album, this.pack)
  }
  get totalPacks() {
    return totalPacks(this.profile.album)
  }
  selectPack(id: PackId) {
    if (isPackId(id)) this.pack = id
  }
  buyPack(id: PackId) {
    if (!isPackId(id) || packById(id).free) return
    this.change({ kind: 'pack', id }, 'charge', () => {
      this.message(packById(id).name + '已入库 · ' + packPrice(id) + ' 火花')
    })
  }
  get revealComplete() {
    return this.opened.length > 0 && this.flipped.length === this.opened.length && this.flipped.every(Boolean)
  }
  get golden() {
    return this.opened.some((item) => item.tier === 'SSR')
  }
  flip(index = 0) {
    if (this.screen !== 'reveal' || !this.opened[index] || this.flipped[index]) return
    this.flipped = this.flipped.map((value, i) => (i === index ? true : value))
    this.sound(this.opened[index].tier === 'SSR' ? 'clear' : 'find')
  }
  flipAll() {
    if (this.screen !== 'reveal' || this.revealComplete) return
    this.flipped = this.opened.map(() => true)
    this.sound(this.golden ? 'clear' : 'find')
  }
  skip() {
    this.flipAll()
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
  open(count: DrawCount, tear = 0) {
    if (this.busy || (this.screen !== 'packs' && this.screen !== 'reveal')) return
    if (this.screen === 'reveal' && !this.revealComplete) return
    if (count > this.packs) return this.message('可开卡包不足')
    const pack = this.pack
    const start = this.profile.album.keys.length,
      rides = this.profile.rides.length
    this.change({ kind: 'open', count, pack }, 'charge', () => {
      const keys = this.profile.album.keys
      if (keys.length !== start + count) return this.message('请在套装中查看')
      this.opened = keys.slice(start).map(albumSet).sort(compareSets)
      this.flipped = this.opened.map(() => false)
      this.openedPack = pack
      this.bonusRides = this.profile.rides.slice(rides)
      this.tear = tear
      this.revealAt = this.elapsed
      this.fanfare = false
      this.show('reveal')
    })
  }
  dragon = RIDES.findIndex((ride) => ride.model === 'drake' && !ride.price)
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
  readonly xhs?: XhsLeaderboard
  xhsRows: XhsRankRow[] = []
  xhsMy: XhsMyRank | null = null
  xhsLoading = false
  xhsError = ''
  profile: Profile
  private recovering = false
  private settled = false
  private remainder = 0
  private tap = { key: '', at: 0 }
  private ignoreUntil = 0
  constructor(
    private guest: Profile,
    private effects: Effects,
    readonly online?: OnlineGame,
  ) {
    this.profile = guest
    if (MINI_WEB) this.xhs = new XhsLeaderboard()
    if (online) this.screen = 'login'
  }
  openXhsRanking() {
    if (!this.xhs?.available()) return this.message('当前环境暂不支持排行榜')
    this.show('xhsRank')
    void this.refreshXhsRanking()
  }
  async refreshXhsRanking() {
    if (!this.xhs) return
    this.xhsLoading = true
    this.xhsError = ''
    try {
      const data = await this.xhs.load(this.track)
      if (this.screen !== 'xhsRank') return
      this.xhsRows = data.rows
      this.xhsMy = data.my
    } catch (error) {
      if (this.screen === 'xhsRank')
        this.xhsError = error instanceof Error ? error.message : '排行榜暂不可用'
    } finally {
      this.xhsLoading = false
    }
  }
  get now() {
    return this.effects.now() + (this.connected ? this.online!.clockOffset : 0)
  }
  loginPrompt?: { step: 'choice' } | { step: 'code'; code: string }
  get loginCode() {
    return this.loginPrompt?.step === 'code' ? this.loginPrompt.code || undefined : undefined
  }
  masterSuccess = false
  apprenticeCode?: string
  private lastInvite?: string
  invited = false
  board?: MentorBoard
  mentorPanel: 'board' | 'chain' | 'code' | 'join' | 'invite' | 'inbox' = 'board'
  mentorPage = 0
  mentorInput = ''
  offer?: MentorOffer
  leaving?: Connection
  receiveInvitation(code?: string) {
    if (typeof code !== 'string' || !invitePattern.test(code) || code === this.lastInvite) return
    this.apprenticeCode = this.lastInvite = code
  }
  reviewInvitation() {
    const code = this.apprenticeCode
    this.apprenticeCode = undefined
    if (code) this.mentors({ action: 'preview', code })
  }
  panel(panel: Game['mentorPanel'], input = '') {
    this.mentorPanel = panel
    this.mentorInput = input
    this.mentorPage = 0
    this.masterSuccess = false
    this.leaving = this.offer = undefined
  }
  private displayBoard(board: MentorBoard) {
    this.show('mentors')
    this.board = board
    this.invited = !!board.inbox.length
    this.panel('board')
    this.offer = board.offer
  }
  mentors(command: MentorAction = { action: 'view' }, open?: Game['mentorPanel'], input = '') {
    const api = this.online
    if (!api || !this.connected) return
    void this.work('同步中', async () => {
      const before = this.profile.units
      const data = await api.send({ op: 'mentors', command })
      if (!data.mentors) throw new NetworkError('请稍后重试')
      this.accept(data)
      this.displayBoard(data.mentors)
      const action = command.action
      if (open) this.panel(open, input)
      if (action === 'code') this.panel('code')
      if (action === 'invite') this.message('已发出邀请')
      if (action === 'leave') this.message('已解除师徒关系')
      if (action === 'accept' || action === 'join') this.bound()
      if (action === 'decline' && this.invited) this.panel('inbox')
      if (action === 'claim') {
        this.sound('clear')
        this.message('师徒奖励  +' + (this.profile.units - before) / UNIT + ' 火花')
      }
    })
  }
  private bound() {
    this.masterSuccess = true
    this.sound('clear')
  }
  shareMentor() {
    const code = this.board?.code,
      host = this.online?.host
    const fail = () => this.message('可直接告诉好友邀请码')
    if ((this.board?.expiresAt ?? 0) <= this.now) return this.mentors({ action: 'code' })
    if (!code || !host?.shareAppMessage) return fail()
    try {
      host.shareAppMessage({ title: '小喷友 · 邀你一起飞，拜我为师', query: 'apprentice=' + code, fail })
    } catch {
      fail()
    }
  }
  private accept(data: GameReply) {
    this.invited = !!data.invited
    if (data.balance) setClientBalance(data.balance)
    this.identity = data.identity
    if (data.port) this.land = data.port
    this.profile = normalizeProfile({ ...data.profile, sound: this.guest.sound, music: this.guest.music })
    if (MINI_WECHAT) this.online?.friends?.update(this.profile, () => this.message('好友榜同步失败，请刷新'))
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
      if (code === 412 && this.connected && this.online) {
        // Reload the quote once. Never replay a purchase or a launch on the player's behalf.
        try {
          this.accept(
            await this.online.send(
              this.screen === 'port' ? { op: 'port', track: this.track } : { op: 'profile' },
            ),
          )
          this.show(this.screen === 'reveal' ? 'packs' : this.screen)
          this.message('数值已刷新，请重新确认')
        } catch {
          this.local('login')
          this.problem = '配置变化，请重新登录'
        }
        return
      }
      if (
        code === 401 ||
        (code === 403 && this.screen === 'identity') ||
        code === 409 ||
        code === 410 ||
        (code === 400 && this.online?.pending)
      ) {
        if (code !== 401) await this.online?.abandon()
        this.local('login')
      }
      if (this.screen === 'login') this.loginPrompt = undefined
      if (['login', 'sync', 'fall'].includes(this.screen)) this.problem = message
      else this.message(message)
    } finally {
      this.busy = ''
    }
  }
  login(read?: ProfileReader, note = '', invitation?: string) {
    const api = this.online
    if (!api) return
    void this.work('连接中', async () => {
      const session = await api.connect(invitation)
      this.apprenticeCode = undefined
      this.accept(session)
      this.connected = true
      if (api.pending) {
        this.recovering = true
        this.show('sync')
        await this.confirm()
      } else this.show('home')
      if (read && !session.identityRemoved && !this.hidden) {
        // Optional profile sync must never undo a valid login or a recovered settlement.
        try {
          const proof = await read()
          if (typeof proof === 'string') note = proof
          else if (!this.hidden) await this.updateIdentity(proof, true)
        } catch (error) {
          note =
            error instanceof NetworkError && error.status === 422 ? error.message : '头像未同步，可在大厅重试'
        }
      }
      if (session.mentors && this.screen === 'home') this.displayBoard(session.mentors)
      if (session.mentorBound && session.mentors?.master) this.bound()
      else if (session.mentorNotice || note) this.message(session.mentorNotice || note)
    })
  }
  local(screen: 'login' | 'home' = 'home') {
    this.online?.friends?.reset()
    this.apprenticeCode = this.board = undefined
    this.panel('board')
    this.invited = false
    setClientBalance()
    this.identity = undefined
    this.leaders = []
    this.land = { buildings: [], stats: {} }
    this.profile = this.guest
    this.connected = false
    this.problem = ''
    this.show(screen)
  }
  private async updateIdentity(proof: IdentityProof | null, atLogin = false) {
    const data = await this.online!.send({ op: 'identity', proof, ...(atLogin && { atLogin: true }) })
    if (!!data.identity !== !!proof) throw new NetworkError('同步失败，请重试')
    this.accept(data)
    this.leaders = []
    this.land = { buildings: [], stats: {} }
  }
  syncIdentity(input: IdentityProof | ProfileReader | null) {
    if (!this.online || !this.connected || this.screen !== 'identity') return
    void this.work('同步中', async () => {
      const proof = typeof input === 'function' ? await input() : input
      if (typeof proof === 'string') return this.message(proof)
      if (proof && this.hidden) return
      await this.updateIdentity(proof)
      this.show('home')
      this.message(proof ? '已同步昵称和头像' : '已删除昵称和头像')
    })
  }
  friendsVisible = false
  openFriends() {
    this.friendsVisible = false
    this.show('friends')
    if (this.online?.friends?.joined) this.syncFriends()
  }
  syncFriends(leave = false) {
    if (!MINI_WECHAT) return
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
    if (this.settled && this.screen === 'result') return this.receipt.units
    const s = this.run
    return payout(s.meters, s.coins, s.track, this.loadout)
  }
  get accepting() {
    return !this.busy && this.elapsed >= this.ignoreUntil
  }
  sound(name: Sound, count = 1) {
    if (this.profile.sound) this.effects.play(name, count)
  }
  message(text: string) {
    this.notice = text
    this.noticeUntil = this.elapsed + 1700
  }
  private save() {
    if (!this.effects.save(this.guest)) this.message('未能保存进度')
  }
  toggleMusic() {
    this.guest.music = this.profile.music = !this.profile.music
    this.save()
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
    if (this.screen === 'friends') this.online?.friends?.close()
    this.confirmOrder = undefined
    this.building = undefined
    this.rename = undefined
    this.expandQuote = undefined
    this.recycle = undefined
    if (this.screen === 'mentors' && screen !== 'mentors') {
      this.board = undefined
      this.panel('board')
    }
    this.loginPrompt = undefined
    this.screen = screen
    const worn = this.profile.album.worn
    this.selection =
      screen === 'album' && worn
        ? Math.max(
            0,
            this.collection.findIndex((s) => combinationKey(s.parts) === worn),
          )
        : 0
    if (screen !== 'reveal') {
      this.opened = []
      this.flipped = []
    }
    if (screen === 'result') this.resultAt = this.elapsed
    if (screen === 'gate' || screen === 'result') this.ignoreUntil = this.elapsed + 260
    // A finger that was flying must not dismiss an explanation or choose a card by accident.
    else if (screen === 'card' || screen === 'tip') this.ignoreUntil = this.elapsed + 360
  }
  start() {
    if (this.busy) return
    const problem = canLaunch(this.profile, this.track)
    if (problem) {
      this.show('home')
      this.message(problem)
      return
    }
    const api = this.online
    if (!this.connected || !api) {
      const kit = spendKit(this.profile)
      if (kit.length) this.save()
      return this.launch(
        1 + Math.floor(this.effects.random() * 0x7ffffffe),
        flightLoadout(this.profile, this.offlineLots, kit, START_HOVER, true),
      )
    }
    void this.work('准备起飞', async () => {
      const launch = this.now.toString(36) + '-' + this.effects.random().toString(36).slice(2)
      let data: GameReply
      try {
        data = await api.send({
          op: 'start',
          balanceRevision: currentBalance().revision,
          // Health, cards and the dash ultimate. The client hovers at launch until the first touch.
          rules: 'rogue',
          assist: 'hover',
          track: this.track,
          version: api.version,
          launch,
        })
      } catch (error) {
        if (!(error instanceof NetworkError) || (error.status > 0 && error.status < 500)) throw error
        data = await api.send({ op: 'profile', launch })
        if (!data.ticket) {
          this.accept(data)
          throw error
        }
      }
      if (!data.ticket?.precision || !data.ticket.loadout?.kit)
        throw new NetworkError('云端需要升级，请先本机试玩')
      this.accept(data)
      api.begin(data.ticket.id)
      this.launch(data.ticket.seed, data.ticket.loadout)
    })
  }
  private launch(seed: number, loadout: Loadout) {
    this.passedAt = -100
    this.passed = undefined
    this.nextStation = 0
    loadout?.buildings.sort(byDistance)
    this.loadout = loadout
    this.recovering = this.settled = false
    this.returned = []
    this.pick = undefined
    this.run = preparedRun(seed, this.track, loadout)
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
    if (MINI_WEB) void this.xhs?.submit(s.track, p.best[s.track])
    p.flights++
    p.units += this.income + Math.round(bonus * UNIT)
    if (cargo?.extracted) p.vault = deposit(p.vault, cargo.items)
    if (extract && this.loadout?.rogue) this.returned = returnGear(p, this.loadout.kit)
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
      const error = changeInventory(
        this.profile,
        change,
        this.now,
        (max) => Math.floor(max * this.effects.random()),
        undefined,
        !this.connected,
      )
      if (error) return this.message(error)
      this.sound(sound)
      success?.()
      this.save()
      return
    }
    void this.work('同步中', async () => {
      try {
        this.accept(
          await api.send({
            op: 'change',
            change,
            version: api.version,
            balanceRevision: currentBalance().revision,
          }),
        )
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
  changeKit(action: KitChange['action']) {
    const id = this.supply
    this.change({ kind: 'supply', id, action }, 'find', () => {
      if (action === 'buy')
        this.message(this.profile.kit.packed.includes(id) ? '购买成功 · 已携带' : '已存入仓库')
    })
  }
  // The whole left half of the flight screen casts the ultimate.
  castUltimate() {
    const s = this.run
    this.ultPressAt = this.elapsed
    if (ultimateReady(s)) {
      this.input.enqueue(['skill'], s.tick)
      return
    }
    if (!s.mounted) this.message('骑上坐骑后才能释放大招')
  }
  chooseCard(index: number) {
    const id = this.run.offer?.[index]
    if (!id || this.screen !== 'card') return
    this.pick = [index, id]
    this.sound('charge')
    this.show('flight')
  }
  closeTip() {
    if (this.screen !== 'tip') return
    const kind = this.tip
    this.tip = undefined
    if (kind) {
      this.guest.tips = [...new Set([...(this.guest.tips ?? []), kind])]
      this.save()
    }
    this.show('flight')
  }
  private nextTip() {
    const seen = this.guest.tips ?? []
    return tipsAt(this.run).find((kind) => !seen.includes(kind))
  }
  updateVault(command: Exhibit) {
    const before = this.profile.units
    this.expandQuote = undefined
    this.change({ kind: 'vault', command }, 'clear', () => {
      const gain = this.profile.units - before
      if (gain > 0)
        this.message((command.action === 'sell' ? '系统回收' : '展柜收益') + '  +' + gain / UNIT + ' 火花')
      if (command.action === 'best') {
        this.shelfPage = 0
        this.message('已按品质和收益展出')
      }
      if (command.action === 'expand') this.message('新增 1 个展位')
    })
  }
  removeSet() {
    this.change({ kind: 'outfit', index: 0 }, 'find', () => this.message('已换回初始装扮'))
  }
  selectFamily(model: Chassis) {
    this.dragon = RIDES.indexOf(activeRide(this.profile, model))
  }
  equipRide() {
    const ride = RIDES[this.dragon]
    const buy = ride.price && !this.profile.rides.includes(ride.id)
    this.change({ kind: buy ? 'skin' : 'ride', id: ride.id }, 'find', () =>
      this.message(ride.name + ' 已装备'),
    )
  }
  advanceTime(dt: number) {
    const delta = Math.min(Math.max(dt, 0), 120)
    this.elapsed += delta
    if (this.screen === 'reveal' && this.revealComplete && !this.fanfare) {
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
    let coins = 0
    while (this.remainder + 1e-7 >= frame) {
      // A pending card waits for the player, even after a pause or an exit prompt.
      if (s.offer && !this.pick) {
        this.show('card')
        return
      }
      this.remainder -= frame
      const held = this.input.sample(s.pressed)
      let action: Action | undefined
      if (this.pick) {
        const choice: Action = [s.tick, 'pick', ...this.pick]
        this.pick = undefined
        if (applyAction(s, choice)) action = choice
      } else action = this.input.act(s)
      if (action?.[1] === 'tool') this.sound('charge')
      if (this.connected) this.online!.record(s, held, action)
      const before = s.meters
      const previousCoins = s.coins
      advance(s, held)
      // A hitch may simulate several ticks at once. Play one stronger voice for
      // the frame even if a mount, treasure, gate or crash happens on that tick.
      if (s.coinAt === s.tick) coins += s.coins - previousCoins
      if (coins > 0 && (this.remainder + 1e-7 < frame || s.ended || s.hunt?.entered === s.tick))
        this.sound('coin', coins)
      if (before !== s.meters && this.loadout) {
        const route = this.loadout.buildings
        while (this.nextStation < route.length && position(route[this.nextStation].id)[0] <= s.meters) {
          this.passed = route[this.nextStation++]
          this.passedAt = s.tick
        }
      }
      if (s.ended) return this.settle(false)
      if (s.hunt?.entered === s.tick) {
        this.show('gate')
        this.sound('find')
        return
      }
      const tip = this.nextTip()
      if (tip) {
        this.tip = tip
        this.show('tip')
        this.sound('find')
        return
      }
      if (s.offer) {
        this.show('card')
        this.sound('find')
        return
      }
      if (s.cast === s.tick - 1 || s.boarded === s.tick || s.dealt === s.tick) this.sound('charge')
      else if (s.hunt?.found === s.tick || s.powered === s.tick || s.slotAt === s.tick) this.sound('find')
    }
  }
}
