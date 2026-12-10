'use client'

import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useEffect, useRef, useState } from 'react'
import type { PostFormat } from '@/types/post'
import { ImageLightbox } from '@/components/social/ImageLightbox'
import './RichText.css'

function looksHtml(text: string): boolean {
  return /<\/?(p|div|br|strong|em|ul|ol|li|h[1-6]|blockquote|a|img|pre|code|table|span)\b/i.test(text)
}

function looksMarkdown(text: string): boolean {
  return /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/.test(text)
}

/** 自动识别 HTML / Markdown / 纯文本，统一净化后展示 */
export function RichText({ text, className, format }: { text: string; className?: string; format?: PostFormat }) {
  const [html, setHtml] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)

  useEffect(() => {
    const raw = text.trim()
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
    doc.querySelectorAll('a').forEach((a) => {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer nofollow')
    })
    setHtml(doc.body.innerHTML)
  }, [format, text])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const cleanups: (() => void)[] = []
    el.querySelectorAll('img').forEach((img) => {
      img.classList.add('rich-text__img')
      img.loading = 'lazy'
      img.decoding = 'async'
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
      <div
        ref={ref}
        className={className ? `rich-text ${className}` : 'rich-text'}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {lightbox ? <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} /> : null}
    </>
  )
}
