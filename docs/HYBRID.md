# EgoHex Hybrid App

原生壳通过 Capacitor 加载 EgoHex 线上站点，原生层负责推送、深链和后续相机/分享能力。

## 前置

- 已备案 HTTPS 域名（当前 `www.egohex.com` 需可访问）
- Xcode 16+（本机当前 14.3，需要升级）
- CocoaPods（`brew install cocoapods`）
- Android Studio + Android SDK（本机当前未安装）
- Java 17+

## 初始化原生工程

```bash
npm install
npx cap add ios
npx cap add android
npm run cap:sync
```

如暂时不能装 Xcode/CocoaPods/Android SDK，可先只维护配置，等环境就绪再生成原生目录。

## 环境变量

```bash
CAPACITOR_SERVER_URL=https://www.egohex.com
```

生产必须 HTTPS，不能使用 IP 或明文 HTTP。

## 已接入的原生能力

- 状态栏 / 启动图
- APNs / FCM 设备 token 注册：`POST /api/push/devices`
- 深链：监听 `appUrlOpen`，站内路径直接 router push
- 推送点击跳转：读取 `notification.data.link`

## 待接入

- 相机 / 相册上传（插件已安装，页面尚未调用）
- 系统分享
- Universal Links / App Links：`apple-app-site-association`、`assetlinks.json`
- iOS Keychain / Android Keystore 安全存储（当前仍是 Web localStorage）
- 账号注销 App 内入口（已有 API）
- 推送发送端：服务端读取 `push_devices`，按平台调用 APNs / FCM
- 原生启动图与图标资源

## 上架前检查

- App Store 4.2：必须有原生能力，不能纯 WebView
- UGC：举报、屏蔽、用户协议、内容审核
- 隐私清单与第三方 SDK 清单
- App 内账号注销
- 国内 Android 商店：App 备案、软著、隐私政策
- 付费/提现不要在 iOS 内做成虚拟币购买
