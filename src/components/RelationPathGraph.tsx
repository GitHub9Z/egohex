import { Fragment } from 'react'
import { motion } from 'framer-motion'
import { useLocale } from '@/context/LocaleContext'
import { AvatarImage } from './AvatarImage'
import { MOCK_PEOPLE } from '../data/people'
import './RelationPathGraph.css'

type RelationPathGraphProps = {
  pathNames: string[]
  degree: 1 | 2 | 3
  revealed: boolean
  targetImage?: string
}

const SELF_LABELS = new Set(['你', 'You'])

function isSelf(name: string) {
  return SELF_LABELS.has(name)
}

function imageForNode(name: string, targetImage?: string, isTarget?: boolean): string | null {
  if (isSelf(name)) return null
  const local = MOCK_PEOPLE.find((p) => p.name === name)
  if (local) return local.image
  if (isTarget && targetImage) return targetImage
  return `https://api.dicebear.com/9.x/notionists/png?seed=${encodeURIComponent(name)}&size=96&backgroundColor=f5f5f7`
}

function PathLink({ dim }: { dim?: boolean }) {
  return (
    <span className={`relation-path-graph__link${dim ? ' is-dim' : ''}`} aria-hidden>
      <svg viewBox="0 0 24 4" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="0" y1="2" x2="24" y2="2" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function RelationPathGraph({
  pathNames,
  degree,
  revealed,
  targetImage,
}: RelationPathGraphProps) {
  const { m } = useLocale()
  const self = m.relationGraph.you
  const nodes = pathNames.length > 0 ? pathNames : [self, '…']
  const lastIndex = nodes.length - 1

  const displayName = (name: string) => (name === '你' ? self : name)

  const nodeLabels = nodes.map(displayName)

  return (
    <div
      className={`relation-path-graph${revealed ? ' is-revealed' : ' is-locked'}`}
      aria-label={
        revealed ? m.relationGraph.pathAria(nodeLabels.join('、')) : m.relationGraph.degree(degree)
      }
    >
      <p className="relation-path-graph__kicker">
        {m.relationGraph.degree(degree)}
        {!revealed ? <span className="relation-path-graph__kicker-hint">{m.relationGraph.hiddenHint}</span> : null}
      </p>

      <div className="relation-path-graph__track">
        <div className="relation-path-graph__chain">
          {nodes.map((name, i) => {
            const isTarget = i === lastIndex
            const img = revealed ? imageForNode(name, targetImage, isTarget) : null

            return (
              <Fragment key={`${name}-${i}-chain`}>
                {i > 0 ? <PathLink dim={!revealed} /> : null}
                <motion.div
                  key={`${name}-${i}-${revealed ? 'open' : 'closed'}`}
                  className="relation-path-graph__node"
                  initial={revealed ? { opacity: 0, scale: 0.92 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.32, delay: revealed ? i * 0.07 : 0 }}
                >
                  <div
                    className={`relation-path-graph__avatar${revealed ? '' : ' relation-path-graph__avatar--ghost'}${
                      isTarget && revealed ? ' relation-path-graph__avatar--target' : ''
                    }`}
                  >
                    {!revealed ? null : img ? (
                      <AvatarImage src={img} alt={name} />
                    ) : isSelf(name) ? (
                      <span>{self}</span>
                    ) : (
                      <span className="relation-path-graph__initial">{name.slice(0, 1)}</span>
                    )}
                  </div>
                </motion.div>
              </Fragment>
            )
          })}
        </div>

        <div className="relation-path-graph__labels" aria-hidden={!revealed}>
          {nodes.map((name, i) => (
            <Fragment key={`${name}-${i}-label`}>
              {i > 0 ? <span className="relation-path-graph__label-gap" /> : null}
              <span
                className={`relation-path-graph__label${
                  revealed ? '' : ' relation-path-graph__label--placeholder'
                }`}
              >
                {revealed ? displayName(name) : '\u00a0'}
              </span>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}