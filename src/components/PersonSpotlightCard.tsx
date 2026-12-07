import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Share2, X } from 'lucide-react'
import { H5StackBack } from '@/components/H5StackBack'
import type { Person } from '../types/person'
import { buildPersonDisplay } from '../lib/personDisplay'
import { withPersonValue } from '../lib/personValue'
import { useLocale } from '@/context/LocaleContext'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { ECoinMark } from '@/components/ECoinMark'
import { UserCardTagGroups } from '@/components/UserCardTagGroups'
import { defaultTagGroups } from '@/data/presetTags'
import { syncTagMeta, demoTagMetaForShowcase } from '@/lib/tagMeta'
import type { PurchaseQuote } from '@/api/networkPurchase'
import { canDmPerson, hasRevealedNetworkPath, resolveRelationPathNames } from '@/lib/networkPurchaseUi'
import { AvatarImage } from './AvatarImage'
import { RelationPathGraph } from './RelationPathGraph'
import { regionFromPerson } from '@/lib/userRegion'
import { valuePanelClassName } from '@/types/valuePanelStyle'
import { UserRegionDisplay } from './UserRegionDisplay'
import { EcoinSpendConfirm } from '@/components/EcoinSpendConfirm'
import { UnlockCelebration } from './UnlockCelebration'
import { Skeleton } from '@/components/ui/Skeleton'
import { buildPersonShareText } from '@/lib/personShare'
import '@/styles/value-figure.css'
import '@/styles/value-panel.css'
import './PersonSpotlightCard.css'

export type PersonPurchaseUi = {
  offer: boolean
  needLogin?: boolean
  quote: PurchaseQuote | null
  loading: boolean
  paying: boolean
  error: string | null
  completed: boolean
  pathNames?: string[]
  onPay: () => void
  onNeedLogin?: () => void
}

type PersonSpotlightCardProps = {
  person: Person
  onClose: () => void
  dmAvailable?: boolean
  /** 非好友：可以发一条消息请求 */
  canRequestDm?: boolean
  onOpenDm?: () => void
  purchase?: PersonPurchaseUi
  /** H5 页面栈：全屏 + 顶栏返回 */
  stackMode?: boolean
}

export function PersonSpotlightCard({
  person,
  onClose,
  dmAvailable = false,
  canRequestDm = false,
  onOpenDm,
  purchase,
  stackMode = false,
}: PersonSpotlightCardProps) {
  const { locale, m } = useLocale()
  const tagGroups = person.tagGroups ?? {
    ...defaultTagGroups(),
    skill: (person.highlights ?? []).slice(0, 5),
  }
  const tagMeta =
    person.tagMeta ??
    (person.source === 'local'
      ? syncTagMeta(tagGroups)
      : demoTagMetaForShowcase(person.id, tagGroups))
  const enriched = withPersonValue({ ...person, tagGroups, tagMeta, value: undefined })
  const display = buildPersonDisplay(enriched)
  const region = regionFromPerson(person)
  const value = enriched.value
  const score = enriched.matchScore ?? 0
  const isHighlighted = score >= 58
  const tagLevelName = value ? m.value.tagLevels[value.tagLevel] : ''

  const isPublicOnly = person.visibility === 'public'
  const isDirectPeer = canDmPerson(person)
  const degree = (person.degree ?? 2) as 1 | 2 | 3
  const purchasePathNames =
    purchase?.pathNames ??
    (purchase?.quote?.pathNames.length ? purchase.quote.pathNames : undefined)
  const pathNames = resolveRelationPathNames(person, purchasePathNames)
  const showGraph =
    degree >= 1 &&
    (pathNames?.length ?? 0) > 0 &&
    (!isPublicOnly || Boolean(purchase?.quote || purchase?.completed))
  const graphRevealed = Boolean(
    purchase?.quote || purchase?.completed || isDirectPeer || hasRevealedNetworkPath(person),
  )

  const showDm = dmAvailable || purchase?.completed
  const offerPurchase = Boolean(purchase?.offer && !purchase.completed)
  const formatCoin = (n: number) =>
    new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US').format(Math.max(0, n))

  const [celebrateKey, setCelebrateKey] = useState(0)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [spendConfirmOpen, setSpendConfirmOpen] = useState(false)
  const completedRef = useRef(false)

  const handleShare = async () => {
    const text = buildPersonShareText(enriched, locale)
    try {
      await navigator.clipboard.writeText(text)
      setShareNote(m.personCard.shareCopied)
    } catch {
      setShareNote(m.personCard.shareFailed)
    }
    window.setTimeout(() => setShareNote(null), 2400)
  }
  useEffect(() => {
    if (purchase?.completed && !completedRef.current) {
      completedRef.current = true
      setCelebrateKey((k) => k + 1)
    }
    if (!purchase?.completed) {
      completedRef.current = false
    }
  }, [purchase?.completed])

  useEffect(() => {
    if (purchase?.completed) setSpendConfirmOpen(false)
  }, [purchase?.completed])

  useEffect(() => {
    setSpendConfirmOpen(false)
  }, [person.id])

  const main = (
    <>
      {shareNote ? (
        <p className="person-card__share-toast" role="status">
          {shareNote}
        </p>
      ) : null}

      <header className="person-card__hero">
        <div className="person-card__avatar-wrap">
          <AvatarImage src={enriched.image} alt={enriched.name} className="person-card__avatar" />
        </div>
        <div className="person-card__identity">
          <h2 className="person-card__name">{enriched.name}</h2>
          <p className="person-card__role">{enriched.role}</p>
          <p className="person-card__meta">
            <UserRegionDisplay
              country={region.country}
              province={region.province}
              location={region.location}
              emptyLabel={display.location || m.userCardDefaults.location}
            />
            <span className="person-card__meta-dot" aria-hidden />
            <span>{display.provenance}</span>
          </p>
        </div>
      </header>

      {isHighlighted && enriched.matchScore != null ? (
        <section className="person-card__match" aria-label={m.personCard.matchAria(enriched.matchScore)}>
          <div className="person-card__match-row">
            <span className="person-card__match-label">{m.personCard.match}</span>
            <span className="person-card__match-value">{enriched.matchScore}%</span>
          </div>
          <div className="person-card__meter">
            <motion.span
              className="person-card__meter-fill"
              initial={{ width: 0 }}
              animate={{ width: `${enriched.matchScore}%` }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            />
          </div>
          {enriched.matchReason ? (
            <p className="person-card__match-note">{enriched.matchReason}</p>
          ) : null}
        </section>
      ) : null}

      <section className="person-card__body">
        <p className="person-card__bio">{enriched.bio}</p>
        <UserCardTagGroups
          groups={tagGroups}
          tagMeta={tagMeta}
          className="person-card__tag-groups"
        />
        <p className="person-card__scene">{display.scene}</p>
      </section>

      {showGraph && pathNames ? (
        <section className="person-card__graph" aria-label={m.personCard.graphAria}>
          <RelationPathGraph
            pathNames={pathNames}
            degree={degree <= 3 ? degree : 2}
            revealed={graphRevealed}
            targetImage={enriched.image}
            kicker={isPublicOnly && !isDirectPeer && !purchase?.completed ? m.personCard.publicGraphKicker : undefined}
          />
          {purchase?.offer && purchase.quote ? (
            <p className="person-card__purchase-hint">{m.personCard.purchaseSplitHint}</p>
          ) : null}
        </section>
      ) : isPublicOnly && purchase?.needLogin ? (
        <p className="person-card__degree-only">{m.personCard.publicDiscoverableNote}</p>
      ) : isPublicOnly && purchase?.offer && !purchase.completed ? (
        <p className="person-card__degree-only">{m.personCard.publicPurchaseHint}</p>
      ) : isDirectPeer ? (
        <p className="person-card__degree-only">{m.personCard.firstDegreeNote}</p>
      ) : enriched.degree != null ? (
        <p className="person-card__degree-only">{m.personCard.degreeRelation(enriched.degree)}</p>
      ) : null}

      {/* 身价是辅助信息，放在「是谁、为什么匹配、怎么认识」之后 */}
      {value ? (
        <section
          className={`person-card__value ${valuePanelClassName(person.valuePanelStyle)}`}
          aria-label={m.personCard.valueAria}
        >
          <div className="value-panel__head person-card__value-total">
            <ECoinMark className="value-panel__mark" />
            <ECoinDisplay value={value.totalValue} variant="card" locale={locale} />
          </div>
          <div className="value-panel__metrics person-card__value-grid">
            <span className="value-panel__chip">
              {m.profile.network} <strong>{value.networkQuality}</strong>
            </span>
            <span className="value-panel__chip">
              {m.profile.tags} <strong>{tagLevelName}</strong>
            </span>
          </div>
        </section>
      ) : null}

      {purchase?.error ? (
        <p className="person-card__purchase-error" role="alert">
          {purchase.error}
        </p>
      ) : null}

      {person.source === 'local' || person.source === undefined ? (
        <Link className="person-card__source" href={`/u/${person.id}`}>
          {m.social.profile.viewProfile} →
        </Link>
      ) : enriched.url ? (
        <a className="person-card__source" href={enriched.url} target="_blank" rel="noopener noreferrer">
          {m.personCard.publicProfile}
        </a>
      ) : null}
    </>
  )

  return (
    <motion.article
      className={`person-card${purchase?.completed ? ' person-card--unlocked' : ''}${
        stackMode ? ' person-card--stack' : ''
      }`}
      initial={stackMode ? false : { opacity: 0, scale: 0.96, y: 14 }}
      animate={stackMode ? undefined : { opacity: 1, scale: 1, y: 0 }}
      exit={stackMode ? undefined : { opacity: 0, scale: 0.98, y: 8 }}
      transition={stackMode ? undefined : { type: 'spring', stiffness: 420, damping: 32 }}
      onClick={(e) => e.stopPropagation()}
    >
      <UnlockCelebration burstKey={celebrateKey} />
      {stackMode ? (
        <header className="person-card__stack-bar">
          <H5StackBack onClick={onClose} label={m.nav.back} />
          <p className="person-card__stack-title">{enriched.name}</p>
          <div className="person-card__stack-actions">
            <button
              type="button"
              className="person-card__share"
              onClick={() => void handleShare()}
              aria-label={m.personCard.share}
            >
              <Share2 size={16} strokeWidth={2} aria-hidden />
            </button>
          </div>
        </header>
      ) : (
        <div className="person-card__toolbar">
          <button
            type="button"
            className="person-card__share"
            onClick={() => void handleShare()}
            aria-label={m.personCard.share}
          >
            <Share2 size={16} strokeWidth={2} aria-hidden />
            <span>{m.personCard.share}</span>
          </button>
          <button
            type="button"
            className="person-card__close"
            onClick={onClose}
            aria-label={m.personCard.close}
          >
            <X size={18} strokeWidth={2} aria-hidden />
          </button>
        </div>
      )}

      {stackMode ? <div className="person-card__scroll">{main}</div> : main}

      <footer className="person-card__footer">
        {showDm && onOpenDm ? (
          <button
            type="button"
            className={`person-card__cta${offerPurchase ? ' person-card__cta--secondary' : ''}`}
            onClick={onOpenDm}
          >
            {m.personCard.sendMessage}
          </button>
        ) : canRequestDm && onOpenDm ? (
          <button type="button" className="person-card__cta person-card__cta--secondary" onClick={onOpenDm}>
            {m.social.personCard.sayHi}
          </button>
        ) : null}

        {offerPurchase && purchase ? (
          purchase.needLogin ? (
            <button type="button" className="person-card__cta" onClick={() => purchase.onNeedLogin?.()}>
              {m.personCard.purchaseNeedLogin}
            </button>
          ) : purchase.loading && !purchase.quote ? (
            <Skeleton className="person-card__cta-skel" aria-hidden />
          ) : purchase.quote ? (
            <>
              <button
                type="button"
                className="person-card__cta"
                disabled={purchase.paying || !purchase.quote.canAfford}
                onClick={() => setSpendConfirmOpen(true)}
              >
                {purchase.paying
                  ? m.personCard.purchasePaying
                  : m.personCard.purchasePay(`${formatCoin(purchase.quote.price)} E-Coin`)}
              </button>
              {!purchase.quote.canAfford ? (
                <p className="person-card__cta-note">
                  {m.personCard.cannotAfford(
                    `${formatCoin(purchase.quote.price - purchase.quote.buyerBalance)} E-Coin`,
                  )}
                </p>
              ) : null}
            </>
          ) : null
        ) : null}
      </footer>

      {purchase?.quote ? (
        <EcoinSpendConfirm
          open={spendConfirmOpen}
          title={m.ecoinSpend.title}
          lead={m.ecoinSpend.networkUnlockLead(enriched.name)}
          amount={purchase.quote.price}
          balance={purchase.quote.buyerBalance}
          locale={locale}
          amountLabel={m.ecoinSpend.amountLabel}
          balanceLabel={m.ecoinSpend.balanceLabel}
          cancelLabel={m.ecoinSpend.cancel}
          confirmLabel={m.ecoinSpend.confirm}
          confirmingLabel={m.ecoinSpend.confirming}
          busy={purchase.paying}
          onCancel={() => setSpendConfirmOpen(false)}
          onConfirm={() => purchase.onPay()}
        />
      ) : null}
    </motion.article>
  )
}