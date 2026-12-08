import { useMemo } from 'react'
import Link from 'next/link'
import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, type TagCategory, type UserTagGroups } from '@/data/presetTags'
import {
  isVerifiedTag,
  TAG_LEVEL_MAX,
  tagMetaKey,
  type TagItemLevel,
  type UserTagMeta,
} from '@/types/tagMeta'
import { TagLevelMark } from '@/components/TagLevelMark'
import { TagCategoryIcon } from '@/components/TagCategoryIcon'
import './UserCardTagGroups.css'

type UserCardTagGroupsProps = {
  groups: UserTagGroups
  tagMeta: UserTagMeta
  className?: string
  /** 编辑态：每个未满级标签显示「申请认证」，跳去发认证博客 */
  interactive?: boolean
  onRequestVerify?: (category: TagCategory, tag: string) => void
  /** 主页展示：区分「自评」与「已认证」，已认证的可点开凭据博客 */
  showSource?: boolean
}

type TagEntry = { category: TagCategory; tag: string }

export function UserCardTagGroups({
  groups,
  tagMeta,
  className = '',
  interactive = false,
  onRequestVerify,
  showSource = false,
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
      {showSource ? (
        <div className="user-card-tags__legend">
          <span className="user-card-tags__legend-label">{m.profile.tagLevelsAsc}</span>
          {([1, 2, 3, 4, 5] as const).map((level) => (
            <span key={level} className="user-card-tags__legend-item" title={m.profile.tagItemLevels[level]}>
              <TagLevelMark level={level} size={10} />
            </span>
          ))}
        </div>
      ) : null}
      <ul className="user-card-tags__list">
        {entries.map(({ category, tag }) => (
          <TagPill
            key={`${category}:${tag}`}
            category={category}
            tag={tag}
            categoryLabel={m.tagCategories[category]}
            tagMeta={tagMeta}
            interactive={interactive}
            onRequestVerify={onRequestVerify}
            showSource={showSource}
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
  onRequestVerify,
  showSource,
}: {
  category: TagCategory
  tag: string
  categoryLabel: string
  tagMeta: UserTagMeta
  interactive?: boolean
  onRequestVerify?: (category: TagCategory, tag: string) => void
  showSource?: boolean
}) {
  const { m } = useLocale()
  const key = tagMetaKey(category, tag)
  const meta = tagMeta[key] ?? { level: 1, verified: false }
  const level = meta.level as TagItemLevel
  const levelName = m.profile.tagItemLevels[level]
  const verified = isVerifiedTag(meta)
  const canRequest = interactive && meta.level < TAG_LEVEL_MAX && onRequestVerify
  // 只读展示时，未认证的初级标签不挂等级角标：每个标签都写「初级」等于没写
  const showLevel = interactive || verified || level > 1
  const sourceLabel = verified ? m.social.extras.verified : m.social.extras.selfRated

  const levelBadge = showLevel ? (
    <span
      className={`user-card-tags__level user-card-tags__level--${level}${verified ? ' is-verified' : ''}`}
      title={`${levelName} · ${sourceLabel}`}
      aria-label={`${levelName} · ${sourceLabel}`}
    >
      <TagLevelMark level={level} title={levelName} />
    </span>
  ) : null

  return (
    <li className="user-card-tags__item">
      <span className="user-card-tags__pill">
        <TagCategoryIcon category={category} className="user-card-tags__cat" label={categoryLabel} />
        <span className="user-card-tags__name">{tag}</span>
        {verified && showSource && meta.verifiedByPostId ? (
          <Link href={`/p/${meta.verifiedByPostId}`} className="user-card-tags__proof">
            {levelBadge}
          </Link>
        ) : (
          levelBadge
        )}
      </span>
      {canRequest ? (
        <button type="button" className="user-card-tags__verify" onClick={() => onRequestVerify(category, tag)}>
          {m.social.extras.requestVerify}
        </button>
      ) : null}
    </li>
  )
}
