'use client'

import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Monitor, Smartphone } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { PostCard } from '@/components/social/PostCard'
import type { MotionMode } from '@/components/pixel-pet/petRig'
import type { ClientPost } from '@/types/post'
import type { PublicPet } from '@/lib/pixelPet'
import '@/styles/social.css'
import './blog-preview.css'

type Device = 'H5' | 'PC'
type View = 'both' | Device
const dimensions = {
  H5: { screen: 390, column: 390 },
  PC: { screen: 1280, column: 682 },
}

// Use real viewport breakpoints inside each frame while sharing React's
// locale, pet settings and PostCard implementation with the parent page.
function CardViewport({ device, post, motion }: { device: Device; post: ClientPost; motion: MotionMode }) {
  const { screen, column } = dimensions[device]
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [mount, setMount] = useState<HTMLElement | null>(null)
  const { locale } = useLocale()

  // The blank document can finish loading before React hydrates the page.
  // Bind on mount as well as load, and only copy styles once per document.
  const attach = useCallback(() => {
    const doc = frame.current?.contentDocument
    if (!doc?.body) return
    if (!doc.head.querySelector('link[rel="stylesheet"], style')) {
      document.head.querySelectorAll('link[rel="stylesheet"], style').forEach(node => {
        doc.head.append(node.cloneNode(true))
      })
    }
    doc.documentElement.lang = locale
    setMount(doc.body)
  }, [locale])

  useEffect(() => {
    attach()
  }, [attach])

  useEffect(() => {
    const outer = box.current
    const iframe = frame.current
    const content = list.current
    if (!outer || !iframe || !content) return
    const resize = new ResizeObserver(() => {
      // Crop away the desktop navigation and sidebar gutters, keeping the
      // exact width the feed grid gives the post at this viewport.
      const { x, y, width, height } = content.getBoundingClientRect()
      if (!width || !height) return
      const scale = Math.min(1, outer.clientWidth / width)
      iframe.style.transform = `scale(${scale}) translate(${-x}px, ${-y}px)`
      iframe.style.height = `${Math.ceil(y + height)}px`
      outer.style.height = `${Math.ceil(height * scale)}px`
    })
    resize.observe(outer)
    resize.observe(content)
    return () => resize.disconnect()
  }, [mount])

  function readOnly(event: SyntheticEvent) {
    // The event target belongs to the frame's DOM realm.
    if ((event.target as Element).closest('.post-pet')) return
    event.preventDefault()
    event.stopPropagation()
  }

  const Icon = device === 'H5' ? Smartphone : Monitor
  return (
    <section className="blog-preview__device" style={{ maxWidth: column + 2 }}>
      <div className="blog-preview__device-label">
        <Icon size={16} aria-hidden />{device}<span>{screen} px</span>
      </div>
      <div className="blog-preview__frame" ref={box}>
        <iframe ref={frame} title={`${device} · ${post.author.name}`} width={screen}
          style={{ width: screen }}
          onLoad={attach} />
        {mount && createPortal(
          <div className={`page-shell page-shell--feed pet-card-preview${device === 'H5' ? ' page-shell--h5-app' : ''}`}
            style={{ height: 'auto' }}
            onClickCapture={readOnly} onAuxClickCapture={readOnly} onSubmitCapture={readOnly}>
            <div className="feed-layout">
              <div className="feed-stream">
                <div className="post-list" ref={list}>
                  <PostCard key={post.id} post={post} previewMotion={motion} />
                </div>
              </div>
            </div>
          </div>,
          mount,
        )}
      </div>
    </section>
  )
}

type Props = { posts: ClientPost[]; pet: PublicPet; motion: MotionMode }

export function BlogPreview({ posts, pet, motion }: Props) {
  const { locale } = useLocale()
  const zh = locale === 'zh'
  const [view, setView] = useState<View>('both')
  const [index, setIndex] = useState(0)
  const current = posts[index] ?? posts[0]

  return (
    <section className="blog-preview" aria-labelledby="blog-preview-title">
      <div className="blog-preview__tools">
        <h2 id="blog-preview-title">{zh ? '博客预览' : 'Post preview'}</h2>
        {posts.length > 1 && <div className="blog-preview__pager">
          <button type="button" aria-label={zh ? '上一篇' : 'Previous post'} onClick={() => setIndex((index + posts.length - 1) % posts.length)}>
            <ChevronLeft size={17} />
          </button>
          <span>{index + 1} / {posts.length}</span>
          <button type="button" aria-label={zh ? '下一篇' : 'Next post'} onClick={() => setIndex((index + 1) % posts.length)}>
            <ChevronRight size={17} />
          </button>
        </div>}
        <div className="blog-preview__tabs" role="group" aria-label={zh ? '预览设备' : 'Preview device'}>
          {(['both', 'H5', 'PC'] as const).map(item => (
            <button key={item} type="button" onClick={() => setView(item)} aria-pressed={item === view}>
              {item === 'both' ? (zh ? '对照' : 'Both') : item}
            </button>
          ))}
        </div>
      </div>
      {current ? (
        <div className={`blog-preview__panes${view === 'both' ? ' is-both' : ''}`}>
          {(['H5', 'PC'] as const).filter(device => view === 'both' || view === device).map(device =>
            <CardViewport key={device} device={device} post={{ ...current, authorPet: pet }} motion={motion} />
          )}
        </div>
      ) : <p>{zh ? '暂时没有可预览的公开博文。' : 'No public posts are available.'}</p>}
      {current && <p className="blog-preview__hint">{zh
        ? '公开博文仅供预览。点一下悬停的小喷友，试试加速和翻滚。'
        : 'Read-only public post. Tap the pet to play.'}</p>}
    </section>
  )
}
