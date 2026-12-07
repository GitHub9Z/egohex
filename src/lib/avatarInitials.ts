/** 低饱和底色：同一个名字始终落在同一色，便于在球面和列表里认人 */
const PALETTE: readonly [bg: string, fg: string][] = [
  ['#fde8e8', '#b4232a'],
  ['#fdeee2', '#a4501b'],
  ['#fbf3dc', '#8a6410'],
  ['#e6f4ea', '#2f6b3f'],
  ['#e3f1f4', '#246573'],
  ['#e6edfb', '#2f4f9c'],
  ['#efe8fa', '#5b3f99'],
  ['#f8e6ef', '#9b3567'],
]

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 中文取最后一个字（名），西文取首字母大写 */
export function initialsFor(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  const chars = Array.from(trimmed)
  if (/[\u3400-\u9fff]/.test(trimmed)) return chars[chars.length - 1]!
  const words = trimmed.split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : chars[0]!
  return letters.toUpperCase()
}

function escapeXml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export function initialsAvatarSrc(name: string): string {
  const [bg, fg] = PALETTE[hash(name.trim()) % PALETTE.length]!
  const text = escapeXml(initialsFor(name))
  const size = text.length > 1 ? 36 : 44
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<rect width="96" height="96" fill="${bg}"/>` +
    `<text x="48" y="50" text-anchor="middle" dominant-baseline="central" fill="${fg}" ` +
    `font-family="PingFang SC, Hiragino Sans GB, Noto Sans SC, Microsoft YaHei, sans-serif" ` +
    `font-size="${size}" font-weight="600">${text}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** 服务端给未上传头像的用户默认填 DiceBear 线稿，这类图不具辨识度，统一换成首字头像 */
export function isGeneratedAvatar(src: string): boolean {
  return src.includes('api.dicebear.com/')
}
