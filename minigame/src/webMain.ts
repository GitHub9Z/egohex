import { boot } from './main'
import { createWebHost } from './webHost'

async function loadFonts() {
  const fonts: Record<string, string> = {}
  if (typeof FontFace !== 'function' || !document.fonts) return fonts
  for (const name of ['EgoPixel', 'JetScore']) {
    try {
      const face = await new FontFace(name, `url("./fonts/${name}.woff2")`).load()
      document.fonts.add(face)
      fonts[`fonts/${name}.ttf`] = name
    } catch {
      /* fall back to the system font when a container blocks local fonts */
    }
  }
  return fonts
}

void (async () => {
  const status = document.getElementById('boot-status')
  try {
    const fonts = await loadFonts()
    boot(createWebHost(fonts))
    document.getElementById('boot')?.remove()
  } catch {
    if (status) status.textContent = '启动失败，请退出小工具后重新打开。'
  }
})()
