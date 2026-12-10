import type { Metadata, Viewport } from 'next'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: 'EgoHex',
  description: '用更优雅的方式维护人脉。',
  applicationName: 'EgoHex',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'EgoHex',
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-title': 'EgoHex',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#ffffff',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;if(s&&sessionStorage.getItem('egohex.pwa.welcome.done')!=='1'){document.documentElement.classList.add('egohex-pwa-welcome-boot')}}catch(e){}})();`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `.pwa-boot-splash{display:none}.egohex-pwa-welcome-boot .pwa-boot-splash{display:flex;position:fixed;inset:0;z-index:900;align-items:center;justify-content:center;flex-direction:column;gap:.85rem;background:#fff;color:#0f0f0f;font-family:'Outfit Variable','Outfit',sans-serif}.pwa-boot-splash img{width:58px;height:58px}.pwa-boot-splash span{font-size:1.25rem;font-weight:600;letter-spacing:.06em}.egohex-pwa-welcome-boot body{overflow:hidden}`,
          }}
        />
      </head>
      <body>
        <div className="pwa-boot-splash" aria-hidden>
          <img src="/favicon.svg" alt="" />
          <span>EgoHex</span>
        </div>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}