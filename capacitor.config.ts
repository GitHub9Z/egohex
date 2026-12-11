import type { CapacitorConfig } from '@capacitor/cli'
import { KeyboardResize } from '@capacitor/keyboard'

/**
 * Hybrid 壳：原生容器加载 EgoHex 线上站点，原生层负责推送、相机、分享、深链。
 * 生产必须使用已备案 HTTPS 域名。
 */
const serverUrl = process.env.CAPACITOR_SERVER_URL || 'https://www.egohex.com'
const isCleartext = serverUrl.startsWith('http://')

const config: CapacitorConfig = {
  appId: 'com.egohex.app',
  appName: 'EgoHex',
  webDir: 'capacitor-shell',
  appendUserAgent: 'EgoHexNative/1.0',
  server: {
    url: serverUrl,
    cleartext: isCleartext,
    allowNavigation: ['www.egohex.com', 'egohex.com', '1.15.78.241'],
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
      resize: KeyboardResize.Body,
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config
