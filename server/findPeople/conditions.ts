import cities from 'china-division/dist/cities.json' with { type: 'json' }
import type { Person, SearchTurn } from '@/types/person'

const places = [
  ...cities.filter(c => c.name.endsWith('市')).map(c => c.name.slice(0, -1)),
  '北京', '上海', '天津', '重庆', '香港', '澳门', '台北', '新加坡', '纽约', '东京', '伦敦', '旧金山',
]
const cityPattern = new RegExp('(' + places.sort((a, b) => b.length - a.length).join('|') + ')市?(?!大学|银行|证券|交通大学|理工大学)', 'g')
const rolePattern = /产品经理|产品负责人|项目经理|客户经理|产品设计师|设计师|(?:前端|后端|全栈|算法|软件|硬件|测试|运维|数据|开发)?工程师|程序员|摄影师|开发者|创业者|创始人|投资人|研究员|分析师|律师|医生|教师|老师|销售|运营|猎头|会计师|架构师|产品总监|技术总监/g

type Scope = '一度好友' | '仅二度人脉' | '二度以内' | '仅三度人脉' | '三度以内'
type Conditions = {
  cities: string[]
  roles: string[]
  terms: string[]
  exclude: string[]
  scope?: Scope
}
const empty = (): Conditions => ({ cities: [], roles: [], terms: [], exclude: [] })
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const clean = (s: string) => s.trim()
  .replace(/^(?:请|帮我|给我|我想|我要|想要|想找|找一下|找一位|找一个|找个|寻找|找|搜一下|搜索|搜|有没有|只看|只要|仅看|限定在|在(?!线)|做|从事|的|并且|还要|同时|再加上|再加|加上个|加上|再增加|增加|加个|添加|也要|要求|需要|或是|和|或|、|\s)+/, '')
  .replace(/(?:的人脉|的朋友|的人|工作的|的|方向|行业|岗位|吧|呢|吗|、|\s)+$/, '')
  .trim()

function takeScope(text: string, state: Conditions) {
  return text.replace(/(?:只看|只要|仅限|仅看|仅|限于)?(?:[一二三123][度层](?:的)?(?:好友|人脉|朋友|关系)?(?:以内|之内|内)?|直接好友|身边熟人|认识的人|朋友的朋友|友之友|间接好友|更远人脉|全网|整个网络|更大范围|不限关系|不限范围|关系不限|范围不限|人脉不限|不限度数|(?:只看|仅)好友)/g, phrase => {
    if (/[一1][度层]|直接好友|身边熟人|认识的人|只看好友|仅好友/.test(phrase)) state.scope = '一度好友'
    else if (/朋友的朋友|友之友|间接/.test(phrase)) state.scope = '仅二度人脉'
    else if (/[二2][度层]/.test(phrase)) state.scope = /只|仅|限/.test(phrase) && !phrase.includes('内') ? '仅二度人脉' : '二度以内'
    else if (/[三3][度层]/.test(phrase)) state.scope = phrase.includes('内') ? '三度以内' : '仅三度人脉'
    else state.scope = undefined
    return ' '
  })
}

function remove(state: Conditions, target: string) {
  const key = target.trim().replace(/(?:的)?(?:限制|条件|要求)?(?:了|吧)?$/, '').trim()
  if (/^(城市|地域|地点|地区|位置)$/.test(key)) state.cities = []
  else if (/^(角色|职位|岗位|职业)$/.test(key)) state.roles = []
  else if (/^(关系|人脉|范围|度数|好友)$|[一二三123]度|朋友的朋友/.test(key)) state.scope = undefined
  else if (/^(行业|领域|方向)$/.test(key)) {
    const topic = state.terms.findIndex(term => !/^(会|熟悉|精通|擅长|懂|有)/.test(term))
    if (topic >= 0) state.terms.splice(topic, 1)
  } else if (key) {
    const strip = (s: string) => {
      const token = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const leftover = clean(s.replace(new RegExp(token, 'ig'), ' '))
      return /^(会|熟悉|精通|擅长|懂)$/.test(leftover) ? '' : leftover
    }
    state.cities = state.cities.filter(c => c !== key.replace(/市$/, ''))
    state.roles = state.roles.map(strip).filter(Boolean)
    state.terms = state.terms.map(strip).filter(Boolean)
    state.exclude = state.exclude.filter(term => term !== key && '排除' + term !== key)
  }
}

// Resolve user edits, never feed assistant summaries, removed terms or scope controls
// to the embedding model. Keep the canonical form replayable for recent searches.
function applyTurn(previous: Conditions, raw: string) {
  const reset = /^(?:请|帮我)?(?:重新搜索|重新查找|重新搜|重新找|换个搜索|清空(?:全部|所有)?(?:条件)?|重置(?:条件)?|从头开始)[，,：:\s]*/
  const state = reset.test(raw) ? empty() : previous
  let cityChanged = false
  let roleChanged = false
  for (const part of raw.replace(reset, '').split(/[，,。；;！？!?\n]/)) {
    let text = part.trim().replace(/^(?:请|帮我|再把|把|将)/, '')
    if (!text) continue
    const edit = text.match(/^(.*?)(?:改成|改为|换成|换为|换到|改到|调整为|替换成)(.+)$/)
    if (edit) {
      if (edit[1]) remove(state, edit[1])
      text = edit[2].trim()
      if (/^(不限|全部|任意)$/.test(text)) continue
    }
    const drop = text.match(/^(?:(?:去掉|移除|删除|取消|清除|不限制|不限定|不限|不要限制)(.+)|(.+?)(?:不限制|不限|去掉|取消|不限定)(?:了|吧)?)$/)
    if (drop) {
      remove(state, drop[1] ?? drop[2])
      continue
    }
    const exclude = text.match(/^(?:排除|不要|不看|不考虑|剔除)(.+)$/)
    if (exclude) {
      const term = clean(exclude[1])
      remove(state, term)
      if (term) state.exclude.push(term)
      continue
    }
    const add = /^(?:也|还|再)?(?:加|增加|添加|包括|包含)|也可以|也行/.test(text)
    text = takeScope(text, state)
      .replace(cityPattern, (_, city: string) => {
        if (!add && !cityChanged) state.cities = []
        cityChanged = true
        state.cities.push(city)
        return ' '
      })
      .replace(rolePattern, role => {
        if (!add && !roleChanged) state.roles = []
        roleChanged = true
        state.roles.push(role)
        return ' '
      })
    const term = clean(text.replace(/也可以|也行/g, '')).replace(/\s+/g, ' ')
    if (term) {
      if (edit && !edit[1] && !cityChanged && !roleChanged) state.terms.shift()
      state.terms.push(term)
    }
  }
  state.cities = unique(state.cities)
  state.roles = unique(state.roles)
  state.terms = unique(state.terms)
  const positive = new Set([...state.cities, ...state.roles, ...state.terms])
  state.exclude = unique(state.exclude).filter(t => !positive.has(t))
  return state
}

// Legacy clients send the transcript. Current clients send a single snapshot of
// the last successful query, so long conversations retain their initial filters.
export function userSearchHistory(value: unknown): SearchTurn[] {
  if (!Array.isArray(value)) return []
  return value.filter(t => t?.role === 'user' && typeof t.text === 'string')
    .slice(-8).map(t => ({ role: 'user', text: t.text.slice(0, 2000) }))
}

export function resolveConditions(query: string, history: SearchTurn[] = []) {
  let state = empty()
  for (const turn of history) {
    if (turn.role === 'user') state = applyTurn(state, turn.text.trim())
  }
  const filters = applyTurn(state, query.trim())
  const { cities, roles, terms, scope, exclude } = filters
  const topics = [...cities, ...terms, ...roles]
  const conditions = [...topics, ...exclude.map(t => '排除' + t), ...(scope ? [scope] : [])]
  return { filters, conditions, searchText: topics.join(' '), hasTopic: !!(roles.length || terms.length) }
}

export function matchesConditions(person: Person, { cities, scope, exclude }: Conditions) {
  const degree = person.degree
  if (scope === '一度好友' && degree !== 1) return false
  if (scope === '仅二度人脉' && degree !== 2) return false
  if (scope === '仅三度人脉' && degree !== 3) return false
  if (scope === '二度以内' && (!degree || degree > 2)) return false
  if (scope === '三度以内' && !degree) return false
  const location = [person.regionCity, person.province, person.location, person.country].filter(Boolean).join(' ')
  if (cities.length && !cities.some(c => location.includes(c))) return false
  const text = [person.name, location, person.bio].join(' ').toLowerCase()
  return !exclude.some(word => text.includes(word.toLowerCase()))
}
