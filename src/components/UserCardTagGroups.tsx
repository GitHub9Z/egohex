import { useMemo } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, type TagCategory, type UserTagGroups } from '@/data/presetTags'
import { TAG_LEVEL_MAX, tagMetaKey, type TagItemLevel, type UserTagMeta } from '@/types/tagMeta'
import { TagCategoryIcon } from '@/components/TagCategoryIcon'
import './UserCardTagGroups.css'

type UserCardTagGroupsProps = {
  groups: UserTagGroups
  tagMeta: UserTagMeta
  className?: string
  /** 编辑态：显示认证按钮 */
  interactive?: boolean
  onVerify?: (category: TagCategory, tag: string) => void
  verifyingKey?: string | null
}

type TagEntry = { category: TagCategory; tag: string }

export function UserCardTagGroups({
  groups,
  tagMeta,
  className = '',
  interactive = false,
  onVerify,
  verifyingKey = null,
}: UserCardTagGroupsProps) {
  const { m } = useLocale()

  const entries = useMemo(() => {
    const out: TagEntry[] = []
    for (const cat of TAG_CATEGORIES) {
      for (const tag of groups[cat]) out.push({ category: cat, tag })
    }
    return out
  }, [groups])

  if (!entries.length) return null

  return (
    <div className={`user-card-tags${className ? ` ${className}` : ''}`}>
      <ul className="user-card-tags__list">
        {entries.map(({ category, tag }) => (
          <TagPill
            key={`${category}:${tag}`}
            category={category}
            tag={tag}
            categoryLabel={m.tagCategories[category]}
            tagMeta={tagMeta}
            interactive={interactive}
            onVerify={onVerify}
            verifyingKey={verifyingKey}
          />
        ))}
      </ul>
    </div>
  )
}

function TagPill({
  category,
  tag,
  categoryLabel,
  tagMeta,
  interactive,
  onVerify,
  verifyingKey,
}: {
  category: TagCategory
  tag: string
  categoryLabel: string
  tagMeta: UserTagMeta
  interactive?: boolean
  onVerify?: (category: TagCategory, tag: string) => void
  verifyingKey?: string | null
}) {
  const { m } = useLocale()
  const key = tagMetaKey(category, tag)
  const meta = tagMeta[key] ?? { level: 1, verified: false }
  const level = meta.level as TagItemLevel
  const levelName = m.profile.tagItemLevels[level]
  const canVerify = interactive && meta.level < TAG_LEVEL_MAX && onVerify
  const busy = verifyingKey === key
  // 只读展示时，未认证的初级标签不挂等级角标：每个标签都写「初级」等于没写
  const showLevel = interactive || meta.verified || level > 1

  return (
    <li className="user-card-tags__item">
      <span className="user-card-tags__pill">
        <TagCategoryIcon
          category={category}
          className="user-card-tags__cat"
          label={categoryLabel}
        />
        <span className="user-card-tags__name">{tag}</span>
        {showLevel ? (
          <span
            className={`user-card-tags__level user-card-tags__level--${level}${meta.verified ? ' is-verified' : ''}`}
            title={`${levelName} · ${meta.verified ? m.profile.tagVerified : m.profile.tagUnverified}`}
          >
            {levelName}
          </span>
        ) : null}
      </span>
      {canVerify ? (
        <button
          type="button"
          className="user-card-tags__verify"
          disabled={busy}
          onClick={() => onVerify(category, tag)}
        >
          {busy ? m.profile.tagVerifying : m.profile.tagVerify}
        </button>
      ) : null}
    </li>
  )
}