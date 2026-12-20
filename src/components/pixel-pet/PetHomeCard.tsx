'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, Hand, PawPrint, RotateCcw, Shirt } from 'lucide-react'
import { useLocale } from '@/context/LocaleContext'
import { useAuth } from '@/context/AuthContext'
import { PageShell } from '@/components/social/PageShell'
import { petGrowth, petOrder, publicPet } from '@/lib/pixelPet'
import { PetEvolutionPanel } from './PetEvolutionPanel'
import { MotionControls, MotionLabel } from './MotionControls'
import { PetScene } from './PetScene'
import { PetCheckout, PetOptions } from './PetCustomizer'
import { PetSheet } from './PetSheet'
import { usePetEditor } from './usePetEditor'
import './PetHomeCard.css'

type Panel = 'companions' | 'closet' | 'growth' | 'motion'

export function MyPetPage() {
  const { user, loading } = useAuth()
  const { m: { pixelPet: copy } } = useLocale()
  return (
    <PageShell title={copy.mine} backFallback="/me" paper>
      {loading ? <p className="s-empty">{copy.loading}</p>
        : <PetHomeCard key={user?.id ?? 'demo'} userId={user?.id} />}
    </PageShell>
  )
}

function PetHomeCard({ userId }: { userId?: string }) {
  const { m: { pixelPet: copy } } = useLocale()
  const { requestSignIn } = useAuth()
  const editor = usePetEditor(userId)
  const { account, look, motion, setMotion, error, retry, change, busy, resetDemo } = editor
  const [panel, setPanel] = useState<Panel>()
  if (!account) return error
    ? <button type="button" className="s-btn s-btn--ghost" onClick={retry}>{copy.reload}</button>
    : <p className="s-empty" role="status">{copy.loading}</p>

  const { influence, wallet, pet } = account
  const appearance = publicPet(look, influence)
  const { next, points, progress } = petGrowth(influence, look.evolution)
  const previewing = !!petOrder(look, wallet).payment
  const close = () => {
    if (busy) return
    if (previewing) editor.undo()
    setPanel(undefined)
  }
  const scene = { pet: appearance, available: wallet.available, demo: !!resetDemo }
  const catalog = panel === 'closet' || panel === 'companions'

  return (
    <div className="pet-home">
      {resetDemo && <div className="pet-demo">
        <span>{copy.tryOnly} · {copy.demoNote}</span>
        <button type="button" onClick={resetDemo} aria-label={copy.demoReset}><RotateCcw size={15} aria-hidden /></button>
        <button type="button" onClick={() => requestSignIn()}>{copy.tryLogin}</button>
      </div>}

      <div className={pet ? 'pet-home__stage' : 'pet-home__intro'}>
        <PetScene {...scene} motion={motion} interactive controls={pet ?
          <button type="button" className="pet-home__mode" onClick={() => setPanel('motion')} aria-haspopup="dialog">
            <MotionLabel value={motion} /><ChevronDown size={15} aria-hidden />
          </button> : undefined} />
      </div>

      {!pet ? (
        <div className="pet-customizer pet-first" aria-busy={busy}>
          <div inert={busy}><PetOptions editor={editor} form={appearance.form} tab="companions" intro /></div>
          <PetCheckout editor={editor} />
        </div>
      ) : (
        <>
          <button type="button" className="pet-home__growth" onClick={() => setPanel('growth')} aria-haspopup="dialog">
            <span><strong>{copy.growth}</strong>
              <span>{next ? copy.growthHint(next.min - points, copy.breedName(next.nameZh, next.nameEn)) : copy.fullyGrown}</span>
              <ChevronRight size={16} aria-hidden />
            </span>
            <span className="pet-home__track"><span style={{ width: progress * 100 + '%' }} /></span>
          </button>
          <div className="pet-home__actions">
            <button className="s-btn s-btn--primary" type="button" onClick={() => setPanel('closet')} aria-haspopup="dialog">
              <Shirt size={18} aria-hidden />{copy.dress}
            </button>
            <button className="s-btn s-btn--ghost" type="button" onClick={() => setPanel('companions')} aria-haspopup="dialog">
              <PawPrint size={18} aria-hidden />{copy.switchPet}
            </button>
          </div>
          <p className="pet-home__tap"><Hand size={15} aria-hidden />{copy.tap}</p>

          {panel && <PetSheet title={panel === 'companions' ? copy.switchPet : copy[panel]} onClose={close} busy={busy}
            preview={panel !== 'motion' && <PetScene {...scene} motion="idle" />}
            footer={catalog && <PetCheckout editor={editor} onDone={() => setPanel(undefined)} />}>
            {catalog ? <PetOptions editor={editor} form={appearance.form} tab={panel} />
              : panel === 'growth' ? <PetEvolutionPanel pet={look} influence={influence}
                  onChange={evolution => change({ ...look, evolution })} />
                : <MotionControls species={look.species} value={motion}
                    onChange={value => { setMotion(value); setPanel(undefined) }} />}
          </PetSheet>}
        </>
      )}
    </div>
  )
}
