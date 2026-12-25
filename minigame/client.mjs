import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
export function bundleClient(dir, online, outfile) {
  const api = dir === 'wechat' ? 'wx' : 'tt'
  return build({
    absWorkingDir: root,
    entryPoints: ['src/main.ts'],
    outfile,
    write: !!outfile,
    define: {
      RUNES_ONLY: 'true',
      MINI_HOST: api,
      MINI_ONLINE: String(online),
      MINI_WECHAT: String(api === 'wx'),
      MINI_WEB: 'false',
      MINI_ENDPOINT: JSON.stringify('https://www.egohex.com/api/minigame/' + dir),
      MINI_PROVIDER: JSON.stringify(api === 'wx' ? '微信' : '抖音'),
      // Douyin's simulator exposes a DOM matchMedia shim that throws when called from game.js.
      ...(api === 'tt' && { matchMedia: 'undefined' }),
    },
    bundle: true,
    format: 'iife',
    platform: 'neutral',
    target: 'es2019',
    charset: 'utf8',
    minify: true,
    legalComments: 'none',
    metafile: true,
  })
}
