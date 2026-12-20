'use client'

import { useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { getPetBreed, type PublicPet } from '@/lib/pixelPet'
import { createMotionPicker } from './petBehavior'
import { WIDTH, type Motion, type MotionMode } from './petRig'
import { PixelPet } from './PixelPet'
import './PostPet.css'

export function PostPet({ pet, motion = 'auto' }: { pet: PublicPet; motion?: MotionMode }) {
  const { m } = useLocale()
  const [reaction, setReaction] = useState<Motion>()
  const [pick] = useState(() => createMotionPicker(Math.random, true))
  const breed = getPetBreed(pet.breed)
  const label = m.pixelPet.playWith(m.pixelPet.breedName(breed.nameZh, breed.nameEn))

  return (
    <button
      className="post-pet"
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        setReaction(pick(breed.species, reaction ?? (motion === 'auto' ? 'idle' : motion)))
      }}
    >
      <PixelPet pet={pet} motion={motion} reaction={reaction} inPost size={WIDTH} />
    </button>
  )
}
