import { Fragment } from 'react'
import { motion } from 'framer-motion'
import { MOCK_PEOPLE } from '../data/people'
import './RelationPathGraph.css'

type RelationPathGraphProps = {
  pathNames: string[]
  degree: 1 | 2 | 3
  revealed: boolean
  targetImage?: string
}

function imageForNode(name: string, targetImage?: string, isTarget?: boolean): string | null {
  if (name === '你') return null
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
  const nodes = pathNames.length > 0 ? pathNames : ['你', '…']
  const lastIndex = nodes.length - 1

  return (
    <div
      className={`relation-path-graph${revealed ? ' is-revealed' : ' is-locked'}`}
      aria-label={revealed ? `引荐路径：${nodes.join('、')}` : `${degree} 层关系`}
    >
      <p className="relation-path-graph__kicker">
        {degree} 层关系
        {!revealed ? <span className="relation-path-graph__kicker-hint"> · 同意后可查看节点</span> : null}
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
                      <img src={img} alt="" draggable={false} />
                    ) : name === '你' ? (
                      <span>你</span>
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
                {revealed ? name : '\u00a0'}
              </span>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}