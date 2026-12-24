import { useState, useEffect } from 'react'
import { ArrowRight, ChevronDown, History, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { fields, baseline, validateBalance, type Balance } from '@/lib/miniBalance'
import { describe, fmt, type RequestAdmin } from './consoleData'
import './BalancePanel.css'

type Revision = Balance & { publishedAt: number; note: string; changes: number }
type Data = { mode: 'dedicated' | 'cdk' | 'disabled'; history: Revision[] }
const groups = Array.from(new Set(fields.map((f) => f.group)))
const path = 'minigame-balance'
const notes: Record<string, string> = {
  航线与奖励: '火花发放比例统一作用于飞行、宝箱、展柜、访客与宝物和套装回收。师傅奖励按直属徒弟实跑到账额另发。门槛按套装和道具的商店总价计算。',
  卡包与商店: '各卡包 R、SR、SSR 概率分别合计 100%。连续保底跨卡包累计，某档抽完由剩余档位按权重分配。免费包进度和已获得背景保留。',
  起飞道具: '道具在起飞时扣库存。降低上限后，超出的道具留在仓库。',
  展柜与宝物: '扩容费用 = 首次价格 + 递增系数 × 已购格数 + 平方系数 × 已购格数²。收益按发布时间分段累计。',
  航站: '锚点之间自动插值。调整限购与最高等级不会回收已有建筑。客流按完整自然日计算。',
  掉落与撤离: '分母 3 表示保留三分之一。红、金、紫、蓝以外的余量分给绿色。权重为 0 时不出现。',
  速度与障碍: '数值按每秒 60 帧计算。达到一半增速的用时越短，难度提升越快。',
  背景: '设为 -1 时跟随通用里程。设为 0 时立即解锁。已解锁的背景不会收回。',
  部件微调: '按部件对应的稀有度加成乘以此比例，四舍五入。100% 沿用原加成，0% 关闭该部件加成。',
  宝物权重: '先根据深度和守卫决定颜色，再按同色宝物的权重抽取。权重为 0 时不掉落。',
  符文与拾取: '单枚符文按对准程度获得 0、1 或 2 点。三枚合计 0 至 6 点，对应七档冲刺距离。',
  部件加成: '每个部件按稀有度取对应的加成。60 帧等于 1 秒。',
  龙骑技能: '60 帧等于 1 秒。出现权重按同组总权重折算为概率。1.9 起大招统一为无敌冲刺，见「生命与卡牌」。',
  带入装备: '头盔、护甲、背包各带一件。撤离成功带回，坠毁遗失。售价计入起飞门槛。',
  生命与卡牌: '1.9 起的规则：受击先失去坐骑，再消耗护盾，最后扣生命，生命归零才坠毁。卡牌三选一，按颜色权重抽取。',
}
export function BalancePanel({ request }: { request: RequestAdmin }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<Data>()
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [group, setGroup] = useState(groups[0])
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'edit' | 'history' | 'review'>('edit')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const version = data?.history[0]
  useEffect(() => {
    if (!open || data) return
    const controller = new AbortController()
    request<Data>(path, { signal: controller.signal })
      .then((v) => {
        if (!controller.signal.aborted) setData(v)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(describe(e))
      })
    return () => controller.abort()
  }, [open, data, request, refresh])
  const live = { ...baseline, ...version?.values }
  const values = { ...live }
  for (const [key, raw] of Object.entries(draft)) values[key] = raw.trim() ? Number(raw) : NaN
  const changed = fields.filter((f) => values[f.key] !== live[f.key])
  const count = changed.length
  const issue = validateBalance(values)
  const search = q.toLowerCase().trim()
  const visible = fields.filter((f) =>
    search
      ? [f.group, f.section, f.label, f.key].join(' ').toLowerCase().includes(search)
      : f.group === group,
  )
  const sections = Array.from(new Set(visible.map((f) => f.group + ' / ' + f.section)))
  function discard() {
    setDraft({})
    setError('')
    setMode('edit')
    setNote('')
    setNotice('')
  }
  function reload() {
    if (count && !window.confirm('重新读取会放弃未发布的改动，继续吗？')) return
    discard()
    setData(undefined)
    setRefresh((n) => n + 1)
  }
  function load(row: Revision) {
    if (count && !window.confirm('用所选版本替换草稿？')) return
    const next = { ...baseline, ...row.values }
    const changes = fields.filter((f) => next[f.key] !== live[f.key])
    setDraft(Object.fromEntries(changes.map((f) => [f.key, String(next[f.key])])))
    setNote('恢复到版本 ' + row.revision)
    setError('')
    setNotice(changes.length ? '' : '当前数值与所选版本一致')
    setMode(changes.length ? 'review' : 'edit')
  }
  return (
    <section className="ops-panel ops-balance">
      <header>
        <div>
          <h2>
            <SlidersHorizontal size={17} />
            游戏数值 <small>微信和抖音小游戏{version ? ' · V' + version.revision : ''}</small>
          </h2>
          <p>{fields.length} 项 · 新局使用最新规则，已起飞的对局按原规则结算</p>
        </div>
        <button type="button" className="ops-link" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? '收起' : count ? '继续编辑 · ' + count : '调整数值'}
          <ChevronDown size={15} />
        </button>
      </header>
      {open && (
        <>
          {data?.mode === 'disabled' && (
            <p role="alert">当前只读，请在服务端设置 ADMIN_MINIGAME_TOKEN（至少 16 位）。</p>
          )}
          {error && (
            <div className="ops-error" role="alert">
              {error}
              <button disabled={busy} onClick={reload}>
                重新读取
              </button>
            </div>
          )}
          {notice && (
            <p className="bal-notice" role="status">
              {notice}
            </p>
          )}
          {!data || !version ? (
            !error && <p>读取中…</p>
          ) : (
            <>
              <div className="bal-tools">
                <div className="ops-input">
                  <Search size={15} />
                  <input
                    type="search"
                    aria-label="搜索全部数值"
                    placeholder="搜道具、概率、宝物…"
                    value={q}
                    disabled={busy}
                    onChange={(e) => {
                      setQ(e.target.value)
                      setMode('edit')
                    }}
                  />
                </div>
                <button className="ops-link" onClick={reload} disabled={busy}>
                  刷新
                </button>
                <button
                  className="ops-btn"
                  disabled={busy}
                  onClick={() => setMode(mode === 'history' ? 'edit' : 'history')}
                >
                  <History size={14} />
                  {mode === 'history' ? '返回' : '历史版本'}
                </button>
                <button
                  className="ops-btn ops-btn--primary"
                  disabled={!count || busy}
                  onClick={() => setMode(mode === 'review' ? 'edit' : 'review')}
                >
                  {mode === 'review' ? '继续编辑' : '核对改动'}
                  {count ? ' · ' + count : ''}
                </button>
              </div>
              {mode === 'edit' && (
                <>
                  <div className="bal-tabs" role="group" aria-label="数值分组">
                    {groups.map((name) => {
                      const n = changed.filter((f) => f.group === name).length
                      return (
                        <button
                          key={name}
                          aria-pressed={!search && group === name}
                          onClick={() => {
                            setGroup(name)
                            setQ('')
                          }}
                        >
                          {name}
                          {n ? ' · ' + n : ''}
                        </button>
                      )
                    })}
                  </div>
                  <p className="bal-description">
                    {search
                      ? '找到 ' + visible.length + ' 项'
                      : (notes[group] ?? '配置龙骑皮肤的火花售价。基础皮肤始终可用。')}
                  </p>
                  <div className="bal-grid" key={search ? 'search' : group}>
                    {sections.map((name) => (
                      <section key={name}>
                        <h3>{search ? name : name.split(' / ')[1]}</h3>
                        <div>
                          {visible
                            .filter((f) => f.group + ' / ' + f.section === name)
                            .map((f) => {
                              const dirty = live[f.key] !== values[f.key]
                              return (
                                <label key={f.key} data-dirty={dirty}>
                                  <span>{f.label}</span>
                                  <span className="bal-number">
                                    <input
                                      aria-label={f.section + ' ' + f.label}
                                      type="number"
                                      min={f.min}
                                      max={f.max}
                                      step={f.step}
                                      required
                                      value={draft[f.key] ?? live[f.key]}
                                      onChange={(e) => {
                                        setDraft({ ...draft, [f.key]: e.target.value })
                                        setNotice('')
                                        setError('')
                                      }}
                                    />
                                    <small>{f.unit}</small>
                                  </span>
                                  <small>
                                    {dirty ? '线上 ' + live[f.key] + ' · ' : ''}
                                    {f.min} – {f.max}
                                  </small>
                                </label>
                              )
                            })}
                        </div>
                      </section>
                    ))}
                  </div>
                  {count > 0 && (
                    <div className="bal-end">
                      <span>{count} 项待发布</span>
                      <button className="ops-link" onClick={discard}>
                        <X size={14} />
                        放弃草稿
                      </button>
                    </div>
                  )}
                </>
              )}
              {mode === 'history' && (
                <div className="bal-grid">
                  {data.history.map((r) => (
                    <div key={r.revision} className="bal-row">
                      <b>V{r.revision}</b>
                      <span>{r.note}</span>
                      <small>
                        {r.publishedAt
                          ? fmt(new Date(r.publishedAt).toISOString()) + ' · ' + r.changes + ' 项'
                          : ''}
                      </small>
                      {r.revision === version.revision ? (
                        <b>当前</b>
                      ) : (
                        <button className="ops-link" onClick={() => load(r)}>
                          <RotateCcw size={14} />
                          载入草稿
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {mode === 'review' && (
                <>
                  <div className="bal-grid">
                    {changed.map((f) => (
                      <div key={f.key} className="bal-row">
                        <button
                          disabled={busy}
                          className="ops-link"
                          onClick={() => {
                            setGroup(f.group)
                            setQ('')
                            setMode('edit')
                          }}
                        >
                          {f.section} · {f.label}
                        </button>
                        <span>{live[f.key]}</span>
                        <ArrowRight size={14} />
                        <b>
                          {Number.isFinite(values[f.key]) ? values[f.key] : '未填'} {f.unit}
                        </b>
                      </div>
                    ))}
                  </div>
                  <form
                    className="bal-release"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      if (busy || issue || !count) return
                      const form = e.currentTarget
                      const key = String(new FormData(form).get('key') ?? '').trim()
                      setBusy(true)
                      setError('')
                      try {
                        const result = await request<Data & { revision: number }>(path, {
                          method: 'POST',
                          headers: { 'x-balance-token': key },
                          body: JSON.stringify({ expected: version.revision, values, note: note.trim() }),
                        })
                        setData(result)
                        discard()
                        setNotice('V' + result.revision + ' 已发布 · ' + count + ' 项改动')
                      } catch (e) {
                        setError(describe(e))
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    <input
                      className="ops-field"
                      required
                      aria-label="调参说明"
                      placeholder="填写调参说明"
                      maxLength={100}
                      disabled={busy}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <input
                      className="ops-field"
                      name="key"
                      type="password"
                      autoComplete="off"
                      required
                      aria-label="发布密钥"
                      placeholder={data.mode === 'cdk' ? 'CDK 管理密钥' : '发布密钥'}
                      disabled={busy || data.mode === 'disabled'}
                    />
                    <button
                      type="submit"
                      className="ops-btn ops-btn--primary"
                      disabled={busy || !!issue || !count || !note.trim() || data.mode === 'disabled'}
                    >
                      {busy ? '发布中…' : '确认发布 ' + count + ' 项'}
                    </button>
                  </form>
                </>
              )}
              {issue && mode !== 'history' && (
                <div className="ops-error" role="alert">
                  {issue}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
