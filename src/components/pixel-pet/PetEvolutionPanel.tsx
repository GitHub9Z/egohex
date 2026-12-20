'use client'

import { useLocale } from '@/context/LocaleContext'
import { PET_STAGES, petGrowth, type PetEvolution, type PixelPetState } from '@/lib/pixelPet'
import { PixelPet } from './PixelPet'
import './PetEvolutionPanel.css'

type Props = { pet: PixelPetState; influence: number } & (
  | { simulate: (points: number) => void; onChange?: never }
  | { simulate?: never; onChange: (choice: PetEvolution) => void }
)

export function PetEvolutionPanel({ pet, influence, simulate, onChange }: Props) {
  const { locale, m } = useLocale()
  const zh = locale === 'zh'
  const { current, next, points, progress } = petGrowth(influence, pet.evolution)
  const automatic = pet.evolution === 'auto'
  return (
    <section className="pet-evolution" aria-label={zh ? '体型进化' : 'Evolution'}>
      <div className="pet-evolution__header">
        <strong>
          {simulate ? (zh ? '模拟影响力' : 'Preview influence') : m.social.profile.influence} · {points}
        </strong>
        {simulate ? <span>{zh ? '点击切换成长阶段' : 'Choose a stage'}</span> : (
          <label>
            <input type="checkbox" checked={automatic}
              onChange={() => onChange(automatic ? current.id : 'auto')} />
            {zh ? '自动进化' : 'Auto-evolve'}
          </label>
        )}
      </div>
      <div className="pet-evolution__stages">
        {PET_STAGES.map(stage => (
          <button type="button" key={stage.id}
            aria-pressed={current.id === stage.id}
            disabled={!simulate && points < stage.min}
            onClick={() => simulate ? simulate(stage.min) : onChange(stage.id)}
          >
            <PixelPet pet={{ ...pet, form: stage.id }} size={56} still />
            <span>{zh ? stage.nameZh : stage.nameEn}</span>
            <small>{stage.min}+</small>
          </button>
        ))}
      </div>
      {!simulate && <>
        <progress max={1} value={progress} aria-label={zh ? '进化进度' : 'Evolution progress'} />
        <p>{next
          ? zh ? `还差 ${next.min - points} 点影响力解锁「${next.nameZh}」` : `${next.min - points} more influence to unlock ${next.nameEn}`
          : zh ? '已解锁全部形态' : 'All stages unlocked'}
          {automatic ? (zh ? '。选择已解锁形态可固定体型。' : '. Select an unlocked form to keep it.') : null}
        </p>
      </>}
    </section>
  )
}
