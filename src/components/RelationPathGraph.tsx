'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import { motion } from 'framer-motion'
import { useLocale } from '@/context/LocaleContext'
import { defaultAvatar } from '@/lib/defaultAvatar'
import type { RelationPathNode } from '@/types/person'
import { AvatarImage } from './AvatarImage'
import './RelationPathGraph.css'

type RelationPathGraphProps = {
  pathNames?: string[]
  /** 优先：实时名片头像 + 可跳转 id */
  pathNodes?: RelationPathNode[]
  degree: 1 | 2 | 3
  revealed: boolean
  targetImage?: string
  /** 覆盖顶部的关系说明；公开账户报价路径是「你 → 对方」，按度数会被误写成直接好友 */
  kicker?: string
}

const SELF_LABELS = new Set(['你', 'You'])

function isSelfName(name: string) {
  return SELF_LABELS.has(name)
}

function normalizeNodes(
  pathNodes: RelationPathNode[] | undefined,
  pathNames: string[] | undefined,
  self: string,
  targetImage?: string,
): RelationPathNode[] {
  if (pathNodes?.length) {
    return pathNodes.map((node, i, list) => {
      const isTarget = i === list.length - 1
      if (!node.id && isSelfName(node.name)) return { name: node.name }
      return {
        ...node,
        image:
          node.image ||
          (isTarget && targetImage ? targetImage : undefined) ||
          (node.id ? defaultAvatar(`${node.id}-${node.name}`) : defaultAvatar(node.name)),
      }
    })
  }
  const names = pathNames?.length ? pathNames : [self, '…']
  const last = names.length - 1
  return names.map((name, i) => {
    if (isSelfName(name)) return { name }
    if (i === last && targetImage) return { name, image: targetImage }
    return { name, image: defaultAvatar(name) }
  })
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
  pathNodes,
  degree,
  revealed,
  targetImage,
  kicker,
}: RelationPathGraphProps) {
  const { m } = useLocale()
  const self = m.relationGraph.you
  const nodes = normalizeNodes(pathNodes, pathNames, self, targetImage)
  const lastIndex = nodes.length - 1
  const displayName = (name: string) => (name === '你' ? self : name)
  const nodeLabels = nodes.map((n) => displayName(n.name))

  return (
    <div
      className={`relation-path-graph${revealed ? ' is-revealed' : ' is-locked'}`}
      aria-label={
        revealed ? m.relationGraph.pathAria(nodeLabels.join('、')) : m.relationGraph.degree(degree)
      }
    >
      <p className="relation-path-graph__kicker">
        {kicker ?? m.relationGraph.degree(degree)}
        {!revealed && degree >= 2 ? (
          <span className="relation-path-graph__kicker-hint">{m.relationGraph.hiddenHint}</span>
        ) : null}
      </p>

      <div className="relation-path-graph__track">
        <div className="relation-path-graph__chain">
          {nodes.map((node, i) => {
            const isTarget = i === lastIndex
            const selfNode = !node.id && isSelfName(node.name)
            const href = revealed && node.id ? `/u/${encodeURIComponent(node.id)}` : null
            const avatar = (
              <div
                className={`relation-path-graph__avatar${revealed ? '' : ' relation-path-graph__avatar--ghost'}${
                  isTarget && revealed ? ' relation-path-graph__avatar--target' : ''
                }`}
              >
                {!revealed ? null : node.image && !selfNode ? (
                  <AvatarImage src={node.image} alt={displayName(node.name)} />
                ) : selfNode ? (
                  <span>{self}</span>
                ) : (
                  <span className="relation-path-graph__initial">{displayName(node.name).slice(0, 1)}</span>
                )}
              </div>
            )

            return (
              <Fragment key={`${node.id ?? node.name}-${i}-chain`}>
                {i > 0 ? <PathLink dim={!revealed} /> : null}
                <motion.div
                  className="relation-path-graph__node"
                  initial={revealed ? { opacity: 0, scale: 0.92 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.32, delay: revealed ? i * 0.07 : 0 }}
                >
                  {href ? (
                    <Link href={href} className="relation-path-graph__hit" title={displayName(node.name)}>
                      {avatar}
                    </Link>
                  ) : (
                    avatar
                  )}
                </motion.div>
              </Fragment>
            )
          })}
        </div>

        <div className="relation-path-graph__labels" aria-hidden={!revealed}>
          {nodes.map((node, i) => {
            const href = revealed && node.id ? `/u/${encodeURIComponent(node.id)}` : null
            const label = revealed ? displayName(node.name) : '\u00a0'
            return (
              <Fragment key={`${node.id ?? node.name}-${i}-label`}>
                {i > 0 ? <span className="relation-path-graph__label-gap" /> : null}
                {href ? (
                  <Link
                    href={href}
                    className={`relation-path-graph__label relation-path-graph__label--link${
                      revealed ? '' : ' relation-path-graph__label--placeholder'
                    }`}
                  >
                    {label}
                  </Link>
                ) : (
                  <span
                    className={`relation-path-graph__label${
                      revealed ? '' : ' relation-path-graph__label--placeholder'
                    }`}
                  >
                    {label}
                  </span>
                )}
              </Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}
