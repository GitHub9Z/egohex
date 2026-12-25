import { build } from 'esbuild'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { writeSounds } from './sounds.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const dist = join(root, 'dist', 'h5')
const outputs = join(root, '..', 'builds')
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

await rm(dist, { recursive: true, force: true })
await mkdir(join(dist, 'audio'), { recursive: true })
await mkdir(join(dist, 'fonts'), { recursive: true })

const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/webMain.ts'],
  outfile: join(dist, 'app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2017',
  define: {
    RUNES_ONLY: 'true',
    MINI_HOST: 'undefined',
    MINI_ONLINE: 'false',
    MINI_WECHAT: 'false',
    MINI_WEB: 'true',
    MINI_ENDPOINT: '""',
    MINI_PROVIDER: '"小喷友"',
  },
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  metafile: true,
})
const output = Object.values(result.metafile.outputs)[0]
if (output.imports.length || Object.keys(result.metafile.inputs).some((name) => name.includes('node_modules/'))) {
  throw new Error('Unexpected web runtime dependency')
}

await writeSounds(dist)
await copyFile(join(root, 'assets/flight.mp3'), join(dist, 'audio/flight.mp3'))
for (const name of ['EgoPixel.woff2', 'JetScore.woff2'])
  await copyFile(join(root, 'assets', name), join(dist, 'fonts', name))

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
  <meta name="theme-color" content="#0a0c24">
  <title>小喷友</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #0a0c24; }
    body { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; overscroll-behavior: none; }
    canvas { display: block; width: 100vw; height: 100vh; touch-action: none; outline: none; }
    #boot { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #0a0c24; color: #fff9e9; text-align: center; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
    #boot h1 { margin: 0 0 12px; color: #ffd457; font-size: 42px; letter-spacing: 6px; }
    #boot p { margin: 0 0 10px; color: #b5c1ed; font-size: 14px; line-height: 1.7; }
    #boot .hint { color: #6e7bb5; font-size: 12px; }
  </style>
</head>
<body>
  <canvas id="game" aria-label="小喷友像素飞行小游戏"></canvas>
  <div id="boot" role="status" aria-live="polite">
    <h1>小喷友</h1>
    <p id="boot-status">正在准备飞行…</p>
    <p class="hint">若长时间未进入，请退出后重新打开。</p>
  </div>
  <noscript><p style="position:fixed;top:0;left:0;padding:24px;color:#fff">请开启 JavaScript 后重新打开小喷友。</p></noscript>
  <script defer src="./app.js"></script>
  <!-- Fonts: EgoPixel / JetScore, SIL Open Font License 1.1. -->
</body>
</html>
`
await writeFile(join(dist, 'index.html'), html)

const zip = (cwd, target) => {
  try {
    execFileSync('zip', ['-qr', target, '.'], { cwd, stdio: 'pipe' })
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
    execFileSync('python3', ['-c', 'import sys,zipfile,pathlib; z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED); [z.write(p,p.relative_to(sys.argv[2])) for p in pathlib.Path(sys.argv[2]).rglob("*") if p.is_file()]; z.close()', target, cwd], { stdio: 'pipe' })
  }
}

// Xiaohongshu minitool: entry HTML and executable JS must sit at the ZIP root.
const xhsDir = join(outputs, 'xiaohongshu')
await mkdir(xhsDir, { recursive: true })
const xhsZip = join(xhsDir, `xiaopengyou-minitool-${pkg.version}.zip`)
await rm(xhsZip, { force: true })
zip(dist, xhsZip)

// Douyin interest-card local preview: a lightweight card face plus the full landscape landing page.
const dyDir = join(outputs, 'douyin', 'xiaopengyou-interest-card')
await rm(dyDir, { recursive: true, force: true })
await mkdir(join(dyDir, 'audio'), { recursive: true })
await mkdir(join(dyDir, 'fonts'), { recursive: true })
for (const file of ['app.js', 'audio', 'fonts']) {
  const source = join(dist, file)
  if (file === 'app.js') await copyFile(source, join(dyDir, 'app.js'))
  else {
    const { readdir } = await import('node:fs/promises')
    for (const name of await readdir(source))
      await copyFile(join(source, name), join(dyDir, file, name))
  }
}
await copyFile(join(dist, 'index.html'), join(dyDir, 'landing.html'))
const card = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>小喷友 · 兴趣卡预览</title>
  <style>
    html, body { margin: 0; height: 100%; background: #0a0c24; color: #fff9e9; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
    body { display: grid; place-items: center; padding: 24px; box-sizing: border-box; background: radial-gradient(circle at 50% 15%, #24316b 0, #0a0c24 65%); }
    .card { box-sizing: border-box; width: min(520px, 92vw); border: 2px solid #ffd457; border-radius: 18px; padding: 28px; box-shadow: 0 18px 60px #0008; background: linear-gradient(160deg, #1a204a, #0d1030); text-align: center; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #ffd457; color: #171522; font-weight: 800; font-size: 12px; letter-spacing: 2px; }
    h1 { margin: 14px 0 8px; font-size: clamp(32px, 8vw, 56px); color: #ffd457; letter-spacing: 4px; }
    p { margin: 0 0 22px; color: #b5c1ed; line-height: 1.7; }
    .packs { display: flex; gap: 8px; justify-content: center; margin: 20px 0 24px; flex-wrap: wrap; }
    .packs span { padding: 8px 14px; border: 1px solid #44559c; border-radius: 10px; background: #11183b; color: #55f6e1; font-weight: 700; }
    a { display: inline-block; padding: 14px 30px; border-radius: 12px; background: #ffd457; color: #171522; text-decoration: none; font-weight: 900; font-size: 18px; box-shadow: 0 5px 0 #b54c21; }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">小喷友 · 互动飞行</div>
    <h1>点一下，起飞</h1>
    <p>按住屏幕控制高度，穿过障碍、收集金币，开卡包收集你的专属套装。</p>
    <div class="packs"><span>星尘</span><span>星辉</span><span>传说</span><span>至尊</span></div>
    <a href="./landing.html">开始飞行</a>
  </main>
</body>
</html>
`
await writeFile(join(dyDir, 'index.html'), card)
const dyZip = join(outputs, 'douyin', `xiaopengyou-interest-card-preview-${pkg.version}.zip`)
await rm(dyZip, { force: true })
zip(dyDir, dyZip)

console.log('h5', Math.ceil(output.bytes / 1024) + ' KiB JS')
console.log(xhsZip)
console.log(dyZip)
console.log(dyDir)
