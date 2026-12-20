'use client'

import { useState } from 'react'
import { Dices, PawPrint } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import type { PetSpecies } from '@/lib/pixelPet'
import { createMotionPicker, motionsFor } from './petBehavior'
import type { MotionMode } from './petRig'
import './MotionControls.css'

type Props = { value: MotionMode; species: PetSpecies; onChange: (mode: MotionMode) => void }

function useMotionLabels() {
  const { m: { pixelPet: text } } = useLocale()
  const labels: Record<MotionMode, string> = {
    auto: text.motionAuto,
    idle: text.motionIdle, walk: text.motionWalk, run: text.motionRun, jump: text.motionJump,
    climb: text.motionClimb, roll: text.motionRoll, nuzzle: text.motionNuzzle, sleep: text.motionSleep,
    sit: text.motionSit, sniff: text.motionSniff, stretch: text.motionStretch, paw: text.motionPaw,
    shake: text.motionShake, yawn: text.motionYawn, dig: text.motionDig, beg: text.motionBeg,
    groom: text.motionGroom, pounce: text.motionPounce, scratch: text.motionScratch,
    butterfly: text.motionButterfly, knead: text.motionKnead, arch: text.motionArch,
    playBow: text.motionPlayBow, fetch: text.motionFetch,
  }
  return labels
}

export function MotionLabel({ value }: { value: MotionMode }) {
  return useMotionLabels()[value]
}

export function MotionControls({ value, species, onChange }: Props) {
  const { m: { pixelPet: text } } = useLocale()
  const [pick] = useState(() => createMotionPicker())
  const labels = useMotionLabels()
  return (
    <div className="pet-motions" role="group" aria-label={text.motion}>
      <button className="pet-motions__mode" type="button" onClick={() => onChange('auto')} aria-pressed={value === 'auto'}>
        <PawPrint size={16} aria-hidden /> {text.motionAuto}
      </button>
      <button className="pet-motions__mode" type="button" onClick={() => onChange(pick(species, value))}>
        <Dices size={17} aria-hidden /> {text.motionRandom}
      </button>
      {motionsFor(species).map((motion) => (
        <button key={motion} type="button" onClick={() => onChange(motion)} aria-pressed={value === motion}>
          {labels[motion]}
        </button>
      ))}
    </div>
  )
}
