'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { StarMark } from '@/components/StarMark'
import { useLocale } from '@/context/LocaleContext'
import { getPetBreed, PET_STAGES, type PublicPet } from '@/lib/pixelPet'
import { createMotionPicker } from './petBehavior'
import type { Motion, MotionMode } from './petRig'
import { PixelPet, type Landscape } from './PixelPet'

// Cache the static scenery at the rig's pixel resolution. The pet itself
// remains pure black and is animated independently on top of the landscape.
const backgrounds = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
const meadow: Landscape = (ctx, ground) => {
  const { width, height } = ctx.canvas
  let scene = backgrounds.get(ctx.canvas)
  if (!scene || scene.width !== width || scene.height !== height) {
    scene = document.createElement('canvas')
    scene.width = width
    scene.height = height
    const draw = scene.getContext('2d')
    if (!draw) return
    draw.fillStyle = '#edf7f1'
    draw.fillRect(0, 0, width, height)
    const rect = (x: number, y: number, w = 1, h = 1) => draw.fillRect(x, y, w, h)
    const cloud = (x: number, y: number) => {
      draw.fillStyle = '#fff'
      rect(x, y, 30, 2)
      rect(x + 3, y - 3, 22, 3)
      rect(x + 7, y - 6, 10, 3)
      rect(x + 10, y - 8, 5, 2)
      rect(x + 33, y, 4)
    }
    cloud(7, ground - 45)
    cloud(width - 51, ground - 57)
    if (width > 250) cloud(Math.floor(width * .48), ground - 66)
    // A stepped skyline with an open centre keeps the silhouette readable.
    for (let x = 0; x < width; x += 3) {
      const t = x / width
      const far = Math.round(11 + 7 * Math.cos(t * 7) + 3 * Math.sin(x * .09))
      const near = Math.round(6 + 5 * Math.cos(t * 6 - .4) + 2 * Math.sin(x * .13))
      draw.fillStyle = '#deeee5'
      rect(x, ground - far, 3, far + 1)
      draw.fillStyle = '#cce5d7'
      rect(x, ground - near, 3, near + 1)
    }
    draw.fillStyle = '#b0d3bf'
    rect(0, ground + 1, width, height - ground)
    draw.fillStyle = '#75a88e'
    rect(0, ground + 1, width)
    for (let x = 4; x < width; x += 29) {
      rect(x, ground + 4, 5)
      rect(x + 7, ground + 4, 1)
      rect(x + 15, ground + 8, 3)
    }
    for (const x of [11, 22, width - 29, width - 13]) {
      const y = ground - (x % 3 + 4)
      draw.fillStyle = '#70a78c'
      rect(x, y, 1, ground - y + 1)
      rect(x - 2, ground - 2, 2, 1)
      rect(x + 1, ground - 3, 2, 1)
      if (x === 11 || x === width - 29) {
        draw.fillStyle = '#fff'
        rect(x - 2, y - 1, 5, 1)
        rect(x, y - 3, 1, 5)
        draw.fillStyle = '#ce9c40'
        rect(x, y - 1)
      }
    }
    backgrounds.set(ctx.canvas, scene)
  }
  ctx.drawImage(scene, 0, 0)
}

type Props = {
  pet: PublicPet; motion: MotionMode; available: number; demo: boolean
  controls?: ReactNode
  interactive?: boolean
}

export function PetScene({ pet, motion, available, demo, controls, interactive }: Props) {
  const { m: { pixelPet: copy } } = useLocale()
  const breed = getPetBreed(pet.breed)
  const name = copy.breedName(breed.nameZh, breed.nameEn)
  const [reaction, setReaction] = useState<Motion>()
  const [pick] = useState(() => createMotionPicker(Math.random, true))
  const stage = PET_STAGES.find(item => item.id === pet.form)!
  const balance = <StarMark amount={available} />
  return (
    <section className="pet-scene" aria-label={copy.title}>
      <div className="pet-scene__status">
        <div>
          <h2>{name}<small>{copy.breedName(stage.nameZh, stage.nameEn)}</small></h2>
          {controls ?? <p>{copy.breedName(breed.taglineZh, breed.taglineEn)}</p>}
        </div>
        {demo ? <span className="pet-scene__balance">{balance}</span> :
          <Link href="/me/pet?tab=tasks" className="pet-scene__balance" aria-label={copy.balance(available)}>
            {balance}<ChevronRight size={14} />
          </Link>}
      </div>
      <PixelPet pet={pet} landscape={meadow} motion={motion} mood="happy" reaction={reaction} />
      {interactive && <button type="button" className="pet-scene__play" aria-label={copy.playWith(name)}
        onClick={() => setReaction(pick(pet.species, reaction ?? (motion === 'auto' ? 'idle' : motion)))} />}
    </section>
  )
}
