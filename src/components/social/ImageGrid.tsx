'use client'

import { useState } from 'react'
import { ImageLightbox } from './ImageLightbox'

export function ImageGrid({ images }: { images: string[] }) {
  const [open, setOpen] = useState<string | null>(null)
  if (!images.length) return null
  const variant = images.length <= 4 ? String(images.length) : 'many'
  return (
    <>
      <div className={`img-grid img-grid--${variant}`}>
        {images.map((src) => (
          <button key={src} type="button" className="img-grid__item" onClick={() => setOpen(src)}>
            <img src={src} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      {open ? <ImageLightbox src={open} onClose={() => setOpen(null)} /> : null}
    </>
  )
}
