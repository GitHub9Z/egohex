'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { setLook, type JetSet } from '@/lib/jetSets'
import type { BeastLook } from '@/lib/starBeast'
import { landscape } from './landscapes'
import { printBeast } from './pixelArt'

// Draw from the actual owned parts into a square safe for round avatar crops.
export function AvatarExport({ item, scene }: { item: JetSet; scene: BeastLook['scene'] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [clear, setClear] = useState(false)
  useLayoutEffect(() => {
    const c = canvas.current!.getContext('2d')!
    c.imageSmoothingEnabled = false
    c.clearRect(0, 0, 1024, 1024)
    if (!clear) c.drawImage(landscape(scene), 42, 0, 108, 108, 0, 0, 1024, 1024)
    printBeast(c, setLook(item, scene), 521, 516, 920)
  }, [clear, item, scene])
  function save() {
    const a = document.createElement('a')
    a.download = 'egohex-' + item.id + (clear ? '-transparent' : '') + '.png'
    a.href = canvas.current!.toDataURL('image/png')
    a.click()
  }
  return (
    <details className="sb-avatar-export">
      <summary>
        导出头像 <small>1024 × 1024 PNG</small>
      </summary>
      <div>
        <canvas ref={canvas} width="1024" height="1024" aria-label="头像预览" />
        <section>
          <div>
            {['当前背景', '透明底'].map((text, i) => (
              <button key={text} type="button" aria-pressed={!!i === clear} onClick={() => setClear(!!i)}>
                {text}
              </button>
            ))}
          </div>
          <button type="button" className="sb-main" onClick={save}>
            保存 PNG
          </button>
        </section>
      </div>
    </details>
  )
}
