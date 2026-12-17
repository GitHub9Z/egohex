'use client'

import { useCallback, useEffect, useState, type ImgHTMLAttributes } from 'react'
import { AVATAR_FALLBACK_SRC } from '@/lib/avatarFallback'

type AvatarImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'onError' | 'src'> & {
  src?: string | null
}

export function AvatarImage({ src, alt = '', className, ...rest }: AvatarImageProps) {
  const initial = src?.trim() || AVATAR_FALLBACK_SRC
  const [current, setCurrent] = useState(initial)

  useEffect(() => {
    setCurrent(src?.trim() || AVATAR_FALLBACK_SRC)
  }, [src])

  const onError = useCallback(() => {
    setCurrent((prev) => (prev === AVATAR_FALLBACK_SRC ? prev : AVATAR_FALLBACK_SRC))
  }, [])

  return (
    <img
      loading="lazy"
      decoding="async"
      {...rest}
      className={className}
      src={current}
      alt={alt}
      draggable={rest.draggable ?? false}
      onError={onError}
    />
  )
}