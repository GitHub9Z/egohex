/** 博客 / 自动化任务上的标签分类（不再用于名片） */
export type TagCategory = 'hobby' | 'career' | 'skill'

export const TAG_CATEGORIES: TagCategory[] = ['career', 'skill', 'hobby']

export const CUSTOM_TAG_MAX_LEN = 12

/** 自定义标签只做长度和字符清洗 */
export function cleanCustomTag(raw: string): string {
  return raw
    .replace(/[:$<>]/g, '')
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CUSTOM_TAG_MAX_LEN)
}
