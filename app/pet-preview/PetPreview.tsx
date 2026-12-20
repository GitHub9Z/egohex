'use client'

import { useState } from 'react'
import { PawPrint, RotateCcw, Shuffle } from 'lucide-react'
import { PetScene } from '@/components/pixel-pet/PetScene'
import { usePetEditor } from '@/components/pixel-pet/usePetEditor'
import { PetEvolutionPanel } from '@/components/pixel-pet/PetEvolutionPanel'
import { MotionControls } from '@/components/pixel-pet/MotionControls'
import { PetCustomizer } from '@/components/pixel-pet/PetCustomizer'
import { BlogPreview } from './BlogPreview'
import type { ClientPost } from '@/types/post'
import { useLocale } from '@/context/LocaleContext'
import { PET_ACCESSORIES, PET_BREEDS, PET_OUTFITS, publicPet } from '@/lib/pixelPet'
import './pet-preview.css'

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export default function PetPreview({ posts }: { posts: ClientPost[] }) {
  const editor = usePetEditor()
  const { look: pet, motion, setMotion, change, account, resetDemo } = editor
  const [influence, setInfluence] = useState(0)
  const appearance = publicPet(pet, influence)
  const { locale, m } = useLocale()
  const zh = locale === 'zh'
  const shuffle = () => {
    const next = pick(PET_BREEDS.filter(b => b.id !== pet.breed))
    change({ ...pet, species: next.species, breed: next.id, outfit: pick(PET_OUTFITS).id, accessory: pick(PET_ACCESSORIES).id })
  }

  return (
    <main className="pet-preview">
      <div className="pet-preview__wrap">
        <header className="pet-preview__bar">
          <h1><PawPrint size={25} strokeWidth={1.7} />{m.pixelPet.title}</h1>
          <button type="button" className="s-btn s-btn--ghost" onClick={shuffle}>
            <Shuffle size={16} />{zh ? '随机搭配' : 'Shuffle'}
          </button>
        </header>
        <BlogPreview posts={posts} pet={appearance} motion={motion} />
        <div className="pet-preview__grid">
          <section className="pet-preview__left">
            <PetScene pet={appearance} motion={motion} available={account!.wallet.available} demo />
            <MotionControls species={pet.species} value={motion} onChange={setMotion} />
            <PetEvolutionPanel pet={pet} influence={influence} simulate={setInfluence} />
          </section>
          <section className="pet-preview__closet" aria-label={m.pixelPet.customize}>
            <div className="pet-demo">
              <span>{m.pixelPet.tryOnly} · {m.pixelPet.demoNote}</span>
              <button type="button" onClick={resetDemo}><RotateCcw size={15} />{m.pixelPet.demoReset}</button>
            </div>
            <PetCustomizer editor={editor} form={appearance.form} />
          </section>
        </div>
        <footer>{zh ? '这里仅供试穿。到「我的 → 我的宠物」里换造型，就能把伙伴带上博客。' : 'This is a preview. Go to Me → My pet to show it on posts.'}</footer>
      </div>
    </main>
  )
}
