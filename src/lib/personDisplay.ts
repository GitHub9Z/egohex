import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '../types/person'

const CITIES = ['上海', '北京', '深圳', '杭州', '成都', '广州', '新加坡', '纽约', '伦敦', '东京']

const SKILL_SNIPPETS = [
  '设计系统',
  'TypeScript',
  'Rust',
  '机器学习',
  '用户研究',
  '融资',
  '增长',
  '开源',
  'WebGL',
  '产品',
  '品牌',
  'SaaS',
  '多模态',
  '分布式',
]

export type PersonDisplay = {
  location: string
  tags: string[]
  provenance: string
  scene: string
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function buildPersonDisplay(person: Person): PersonDisplay {
  const bioLine = bioFirstLine(person.bio)
  const location =
    person.location ??
    CITIES.find((c) => person.bio.includes(c) || bioLine.includes(c)) ??
    ''

  const fromBio = SKILL_SNIPPETS.filter((t) => person.bio.includes(t) || bioLine.includes(t))
  const headlineBits = bioLine.split(/[、/·\s]+/).filter((s) => s.length >= 2 && s.length <= 12)
  const tags = [...new Set([...headlineBits.slice(0, 2), ...fromBio.slice(0, 3)])].slice(0, 5)

  const isWeb = person.id.startsWith('web-mock')
  const provenance = isWeb ? '公开线索' : '人脉图谱'

  const scenes = ['常回应产品合作', '适合技术交流', '可聊早期项目', '欢迎同行引荐', '近期活跃']
  const scene = scenes[hash(person.id) % scenes.length]

  return { location, tags: tags.length ? tags : [bioLine.slice(0, 12)], provenance, scene }
}