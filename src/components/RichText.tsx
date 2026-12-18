'use client'

import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useEffect, useRef, useState } from 'react'
import type { LinkCard, PostFormat } from '@/types/post'
import { cardUrlIndex, expandCardUrlSpan } from '@/lib/linkCardText'
import { ImageLightbox } from '@/components/social/ImageLightbox'
import './RichText.css'

function looksHtml(text: string): boolean {
  return /<\/?(p|div|br|strong|em|ul|ol|li|h[1-6]|blockquote|a|img|pre|code|table|span)\b/i.test(text)
}

function looksMarkdown(text: string): boolean {
  return /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/.test(text)
}

const cardToken = (index: number) => `EGOHEXLINKCARD${index}END`
const CARD_TOKEN = /EGOHEXLINKCARD(\d+)END/g

/** 先把卡片 URL 换成占位符再解析，Markdown 不会把它自动转成普通链接 */
function withCardTokens(raw: string, cards: LinkCard[]): { text: string; hrefs: Map<number, string> } {
  let out = raw
  const hrefs = new Map<number, string>()
  const order = cards.map((card, index) => ({ card, index })).sort((a, b) => b.card.url.length - a.card.url.length)
  for (const { card, index } of order) {
    if (!/^https?:\/\//i.test(card.url)) continue
    const at = cardUrlIndex(out, card.url)
    if (at < 0) continue
    const { end, href } = expandCardUrlSpan(out, at, card.url)
    hrefs.set(index, href)
    const bracketed = out[at - 1] === '<' && out[end] === '>'
    out = out.slice(0, bracketed ? at - 1 : at) + cardToken(index) + out.slice(bracketed ? end + 1 : end)
  }
  return { text: out, hrefs }
}

function cardNode(doc: Document, card: LinkCard): HTMLAnchorElement {
  const a = doc.createElement('a')
  a.className = `link-card link-card--inline${card.image ? ' link-card--thumb-right' : ''}`
  a.setAttribute('href', card.url)
  const body = doc.createElement('span')
  body.className = 'link-card__body'
  const line = (cls: string, value: string) => {
    const span = doc.createElement('span')
    span.className = cls
    span.textContent = value
    body.appendChild(span)
  }
  line('link-card__site', card.site || card.url.replace(/^https?:\/\//, '').split('/')[0] || '')
  line('link-card__title', card.title)
  if (card.description) line('link-card__desc', card.description)
  a.appendChild(body)
  if (card.image) {
    const img = doc.createElement('img')
    img.className = 'link-card__thumb'
    img.setAttribute('src', card.image)
    img.setAttribute('alt', '')
    img.setAttribute('loading', 'lazy')
    img.setAttribute('decoding', 'async')
    img.setAttribute('referrerpolicy', 'no-referrer')
    a.appendChild(img)
  }
  return a
}

function placeCards(doc: Document, cards: LinkCard[], hrefs?: Map<number, string>) {
  const card = (id: string) => {
    const c = cards[Number(id)]
    if (!c) return undefined
    const href = hrefs?.get(Number(id))
    return href && href !== c.url ? { ...c, url: href } : c
  }
  // 兜底：占位符误进 img/src（例如 URL 也出现在 Markdown 图片里）时还原真实地址
  doc.querySelectorAll('img[src]').forEach((img) => {
    const m = /^EGOHEXLINKCARD(\d+)END$/.exec(img.getAttribute('src') ?? '')
    const c = m ? card(m[1]!) : undefined
    if (c) img.setAttribute('src', c.url)
  })
  doc.querySelectorAll('a[href]').forEach((a) => {
    const m = /^EGOHEXLINKCARD(\d+)END$/.exec(a.getAttribute('href') ?? '')
    const c = m ? card(m[1]!) : undefined
    if (c) a.replaceWith(cardNode(doc, c))
  })
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const hits: Text[] = []
  while (walker.nextNode()) if (/EGOHEXLINKCARD\d+END/.test(walker.currentNode.nodeValue ?? '')) hits.push(walker.currentNode as Text)
  for (const node of hits) {
    const frag = doc.createDocumentFragment()
    let last = 0
    const value = node.nodeValue ?? ''
    for (const m of value.matchAll(CARD_TOKEN)) {
      const c = card(m[1]!)
      frag.append(value.slice(last, m.index), c ? cardNode(doc, c) : '')
      last = m.index + m[0].length
    }
    frag.append(value.slice(last))
    node.replaceWith(frag)
  }
  // 纯文本格式里卡片前后的换行会多出一行空白
  doc.querySelectorAll('.link-card--inline').forEach((el) => {
    let next = el.nextSibling
    while (next && next.nodeType === Node.TEXT_NODE && !next.nodeValue?.trim()) next = next.nextSibling
    if (next instanceof Element && next.tagName === 'BR') next.remove()
  })
}

/** 自动识别 HTML / Markdown / 纯文本，统一净化后展示；正文里出现的 linkCards 渲染在原位置 */
export function RichText({ text, className, format, linkCards }: { text: string; className?: string; format?: PostFormat; linkCards?: LinkCard[] }) {
  const [html, setHtml] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)

  useEffect(() => {
    const tokenized = linkCards?.length ? withCardTokens(text.trim(), linkCards) : null
    const raw = tokenized?.text ?? text.trim()
    if (!raw) {
      setHtml('')
      return
    }
    let next = ''
    try {
      if (format === 'html') next = raw
      else if (format === 'markdown') next = marked.parse(raw, { async: false }) as string
      else if (format === 'text') next = raw.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br />')
      else if (looksHtml(raw)) next = raw
      else if (looksMarkdown(raw)) next = marked.parse(raw, { async: false }) as string
      else next = raw.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br />')
    } catch {
      next = raw.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br />')
    }
    const clean = DOMPurify.sanitize(next, {
      FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'button', 'script', 'object', 'embed'],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick'],
    })
    const doc = new DOMParser().parseFromString(clean, 'text/html')
    if (linkCards?.length) placeCards(doc, linkCards, tokenized?.hrefs)
    doc.querySelectorAll('a').forEach((a) => {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer nofollow')
    })
    // 写进 HTML 再挂载：挂载后才设 loading 时浏览器已经开始请求
    doc.querySelectorAll('img').forEach((img) => {
      img.setAttribute('loading', 'lazy')
      img.setAttribute('decoding', 'async')
    })
    setHtml(doc.body.innerHTML)
  }, [format, text, linkCards])

  // 不用 dangerouslySetInnerHTML：父组件重渲染时它会重写 innerHTML，下面对图片做的处理随之丢失
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.innerHTML = html
    const cleanups: (() => void)[] = []
    el.querySelectorAll<HTMLImageElement>('img.link-card__thumb').forEach((img) => {
      const fit = () => {
        if (img.naturalHeight && img.naturalWidth / img.naturalHeight >= 1.45) {
          img.closest('.link-card')?.classList.replace('link-card--thumb-right', 'link-card--thumb-top')
        }
      }
      if (img.complete) fit()
      else {
        img.addEventListener('load', fit, { once: true })
        cleanups.push(() => img.removeEventListener('load', fit))
      }
    })
    el.querySelectorAll<HTMLImageElement>('img:not(.link-card__thumb)').forEach((img) => {
      img.classList.add('rich-text__img')
      const open = (e: Event) => {
        e.preventDefault()
        setLightbox({ src: img.currentSrc || img.src, alt: img.alt || '' })
      }
      img.addEventListener('click', open)
      cleanups.push(() => img.removeEventListener('click', open))
      const done = () => img.classList.add('is-loaded')
      const fail = () => img.classList.add('is-error')
      if (img.complete && img.naturalWidth > 0) done()
      else {
        img.addEventListener('load', done, { once: true })
        img.addEventListener('error', fail, { once: true })
        cleanups.push(() => {
          img.removeEventListener('load', done)
          img.removeEventListener('error', fail)
        })
      }
    })
    return () => cleanups.forEach((fn) => fn())
  }, [html])

  return (
    <>
      <div ref={ref} className={className ? `rich-text ${className}` : 'rich-text'} />
      {lightbox ? <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} /> : null}
    </>
  )
}
