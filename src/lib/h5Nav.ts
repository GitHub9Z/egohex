export const H5_TAB_ROOTS = ['/app', '/feed', '/network', '/messages', '/me'] as const

export const H5_NAV_MQ = '(max-width: 640px)'

export function isH5TabRoute(pathname: string): boolean {
  // 「我的」二级页面由顶部返回，不显示底栏
  if (pathname === '/me/edit' || pathname === '/me/accounts' || pathname === '/me/pet' || pathname === '/me/atlas') return false
  return H5_TAB_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`))
}

export function isH5Viewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia(H5_NAV_MQ).matches
}