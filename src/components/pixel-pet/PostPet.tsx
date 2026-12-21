'use client'

import { useLocale } from '@/context/LocaleContext'
import type { PublicPet } from '@/lib/pixelPet'
import { STARTER } from '@/lib/starBeast'
import { Flight } from '../star-beast/Flight'
import type { MotionMode } from './petRig'
import './PostPet.css'

export function PostPet({ pet, motion = 'auto' }: { pet: PublicPet; motion?: MotionMode }) {
  const { m } = useLocale()
  const size = pet.form === 'baby' ? 36 : pet.form === 'junior' ? 42 : 48
  return (
    <Flight
      look={pet.beast ?? STARTER}
      size={size}
      label={m.pixelPet.playWith(m.pixelPet.mine)}
      still={motion === 'idle'}
    />
  )
}
