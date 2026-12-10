import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Hybrid 壳：原生容器加载 EgoHex 线上站点，原生层负责推送、相机、分享、深链。
 * 生产必须使用已备案 HTTPS 域名。
 */
const config: CapacitorConfig = {
  appId: 'com.egohex.app',
  appName: 'EgoHex',
  webDir: 'capacitor-shell',
  server: {
    url: process.env.CAPACITOR_SERVER_URL || 'https://www.egohex.com',
    cleartext: false,
    allowNavigation: ['www.egohex.com', 'egohex.com'],
  },
  ios: {
    contentInset: 'never',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 700,
      backgroundColor: '#ffffff',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#ffffff',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config
