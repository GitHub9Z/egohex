#!/usr/bin/env node
/** 从 public/logo.svg 生成 PWA / 主屏幕 / Next app 图标 */
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const svg = await readFile(path.join(root, 'public/logo.svg'))
const outDir = path.join(root, 'public/pwa')
const appDir = path.join(root, 'app')
await mkdir(outDir, { recursive: true })

const BG = { r: 255, g: 255, b: 255, alpha: 1 }

async function renderIcon(size, padRatio = 0.08) {
  const pad = Math.round(size * padRatio)
  const inner = size - pad * 2
  return sharp(svg)
    .resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: BG,
    })
    .png()
    .toBuffer()
}

/** Android maskable：logo 约在 80% 安全区内 */
async function renderMaskable(size) {
  const pad = Math.round(size * 0.16)
  const inner = size - pad * 2
  return sharp(svg)
    .resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: BG,
    })
    .png()
    .toBuffer()
}

const sizes = [180, 192, 512]
for (const size of sizes) {
  const png = await renderIcon(size)
  const name = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`
  await sharp(png).toFile(path.join(outDir, name))
  console.log('wrote public/pwa/', name)
  if (size === 180) {
    await sharp(png).toFile(path.join(root, 'public/apple-touch-icon.png'))
    console.log('wrote public/apple-touch-icon.png')
    await sharp(png).toFile(path.join(appDir, 'apple-icon.png'))
    console.log('wrote app/apple-icon.png')
  }
}

const mask512 = await renderMaskable(512)
await sharp(mask512).toFile(path.join(outDir, 'icon-maskable-512.png'))
console.log('wrote public/pwa/icon-maskable-512.png')

const icon192 = await renderIcon(192)
await sharp(icon192).toFile(path.join(appDir, 'icon.png'))
console.log('wrote app/icon.png (192)')