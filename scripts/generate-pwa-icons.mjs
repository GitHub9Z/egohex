#!/usr/bin/env node
/** 从 public/logo.svg 生成 PWA 所需的 PNG 图标 */
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const svg = await readFile(path.join(root, 'public/logo.svg'))
const outDir = path.join(root, 'public/pwa')
await mkdir(outDir, { recursive: true })

const sizes = [180, 192, 512]
for (const size of sizes) {
  const pad = Math.round(size * 0.12)
  const inner = size - pad * 2
  const png = await sharp(svg)
    .resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .png()
    .toBuffer()
  const name = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`
  const target = path.join(outDir, name)
  await sharp(png).toFile(target)
  console.log('wrote', name)
  if (size === 180) {
    await sharp(png).toFile(path.join(root, 'public/apple-touch-icon.png'))
    console.log('wrote public/apple-touch-icon.png')
  }
}