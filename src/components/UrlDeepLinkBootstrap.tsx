'use client'

import { useEffect } from 'react'
import { captureDmDeepLinkFromUrl } from '@/lib/dmDeepLink'

/** 任意路由进入时解析 ?hub= / ?auth=（不仅首页） */
export function UrlDeepLinkBootstrap() {
  useEffect(() => {
    captureDmDeepLinkFromUrl()
  }, [])
  return null
}