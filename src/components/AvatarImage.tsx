'use client'

import { useCallback, useEffect, useState, type ImgHTMLAttributes } from 'react'
import { AVATAR_FALLBACK_SRC } from '@/lib/avatarFallback'
import { initialsAvatarSrc, isGeneratedAvatar } from '@/lib/avatarInitials'

type AvatarImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'onError' | 'src'> & {
  src?: string | null
  /** 传入后，无头像、默认生成头像或加载失败时显示姓名首字 */
  name?: string
}

function fallbackFor(name: string | undefined): string {
  return name?.trim() ? initialsAvatarSrc(name) : AVATAR_FALLBACK_SRC
}

function resolveSrc(src: string | null | undefined, name: string | undefined): string {
  const trimmed = src?.trim()
  if (trimmed && !(name?.trim() && isGeneratedAvatar(trimmed))) return trimmed
  return fallbackFor(name)
}

export function AvatarImage({ src, name, alt = '', className, ...rest }: AvatarImageProps) {
  const [current, setCurrent] = useState(() => resolveSrc(src, name))

  useEffect(() => {
    setCurrent(resolveSrc(src, name))
  }, [src, name])

  const onError = useCallback(() => {
    const fallback = fallbackFor(name)
    setCurrent((prev) => (prev === fallback ? prev : fallback))
  }, [name])

  return (
    <img
      {...rest}
      className={className}
      src={current}
      alt={alt}
      draggable={rest.draggable ?? false}
      onError={onError}
    />
  )
}
