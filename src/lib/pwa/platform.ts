export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const iPadOs =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1
  return /iPad|iPhone|iPod/.test(ua) || iPadOs
}

/** 微信、QQ、微博、支付宝等第三方内置浏览器 / WebView */
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/MicroMessenger|WeChat|QQ\/|MQQBrowser|Weibo|AlipayClient|DingTalk|Dingtalk|Lark|Feishu|BytedanceWebview|aweme|musical_ly|UCBrowser|UCWEB|Quark|baiduboxapp|FBAN|FBAV|Instagram|Line\/|Twitter/i.test(ua)) {
    return true
  }
  // Android WebView：Chrome 版本号带 wv，通常也不应显示 PWA 安装引导
  return /Android/i.test(ua) && /\bwv\b/i.test(ua)
}

/** iOS 上的 Chrome / 微信等内置浏览器 */
export function isIosInAppBrowser(): boolean {
  if (!isIosDevice()) return false
  return isInAppBrowser() || /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(navigator.userAgent)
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
  return typeof window !== 'undefined' && !isIosDevice() && !isInAppBrowser()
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
