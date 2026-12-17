const URL_TAIL = /[A-Za-z0-9/?#&=%_~+-]/

/** 卡片 URL 在正文中的位置；要求后面不再接 URL 字符，避免命中更长链接的前缀 */
export function cardUrlIndex(text: string, url: string): number {
  for (let at = text.indexOf(url); at >= 0; at = text.indexOf(url, at + 1)) {
    if (!URL_TAIL.test(text[at + url.length] ?? '')) return at
  }
  return -1
}
