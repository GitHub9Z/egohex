export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const iPadOs =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1
  return /iPad|iPhone|iPod/.test(ua) || iPadOs
}

/** iOS 上的 Chrome / 微信等内置浏览器 */
export function isIosInAppBrowser(): boolean {
  if (!isIosDevice()) return false
  return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|MicroMessenger|WeChat/i.test(navigator.userAgent)
}

export function isIosSafari(): boolean {
  if (!isIosDevice()) return false
  if (isIosInAppBrowser()) return false
  return /Safari/i.test(navigator.userAgent)
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

export function canShowChromiumInstallPrompt(): boolean {
  return typeof window !== 'undefined' && !isIosDevice()
}
/** Capacitor 原生壳内不展示 PWA 安装引导 */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return (
    cap?.isNativePlatform?.() === true ||
    /EgoHexNative\//.test(navigator.userAgent) ||
    new URLSearchParams(window.location.search).get('native') === '1'
  )
}
