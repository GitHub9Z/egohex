import { writePreview } from './preview.mjs'
import { build } from 'esbuild'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { writeSounds } from './sounds.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const targets = [
  { dir: 'wechat', api: 'wx', appid: process.env.WECHAT_APP_ID || 'wxba986f84b5c25e75' },
  { dir: 'douyin', api: 'tt', appid: process.env.DOUYIN_APP_ID || '' },
]
for (const { dir, api, appid } of targets) {
  const dest = join(root, 'dist', dir)
  await mkdir(dest, { recursive: true })
  const json = (file, data) => writeFile(join(dest, file), JSON.stringify(data, null, 2) + '\n')
  const config = {
    appid,
    projectname: '小喷友',
    compileType: 'game',
    setting: { es6: false, minified: false, urlCheck: true },
  }
  await json('project.config.json', config)
  if (api === 'tt') await json('project.tt.json', config)
  await json('game.json', {
    deviceOrientation: 'landscape',
    ...(api === 'wx' ? { openDataContext: 'friends' } : {}),
  })
  if (api === 'wx') {
    await build({
      absWorkingDir: root,
      entryPoints: ['src/openData.ts'],
      outfile: join(dest, 'friends/index.js'),
      bundle: true,
      format: 'iife',
      platform: 'neutral',
      target: 'es2019',
      define: { RUNES_ONLY: 'true' },
      charset: 'utf8',
      minify: true,
      legalComments: 'none',
    })
  }
  await mkdir(join(dest, 'fonts'), { recursive: true })
  for (const name of ['EgoPixel.ttf', 'JetScore.ttf'])
    await copyFile(join(root, 'assets', name), join(dest, 'fonts', name))
  await copyFile(join(root, '../public/licenses/fusion-pixel.txt'), join(dest, 'fonts/OFL.txt'))
  await writeSounds(dest)
  await copyFile(join(root, 'assets/flight.mp3'), join(dest, 'audio/flight.mp3'))
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: ['src/main.ts'],
    outfile: join(dest, 'game.js'),
    define: { RUNES_ONLY: 'true', MINI_HOST: api, MINI_ONLINE: String(api === 'wx') },
    bundle: true,
    format: 'iife',
    platform: 'neutral',
    target: 'es2019',
    charset: 'utf8',
    minify: true,
    legalComments: 'none',
    metafile: true,
  })
  const [output] = Object.values(metafile.outputs)
  if (output.imports.length || Object.keys(metafile.inputs).some((name) => name.includes('node_modules/')))
    throw new Error('Unexpected runtime dependency')
  console.log(dir, Math.ceil(output.bytes / 1024) + ' KiB JS')
}

await writePreview(join(root, 'dist'))
