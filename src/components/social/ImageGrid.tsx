'use client'

import { useState } from 'react'

export function ImageGrid({ images }: { images: string[] }) {
  const [open, setOpen] = useState<string | null>(null)
  if (!images.length) return null
  const variant = images.length <= 4 ? String(images.length) : 'many'
  return (
    <>
      <div className={`img-grid img-grid--${variant}`}>
        {images.map((src) => (
          <button key={src} type="button" className="img-grid__item" onClick={() => setOpen(src)}>
            <img src={src} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {open ? (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
          <img src={open} alt="" />
        </div>
      ) : null}
    </>
  )
}
