import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, type UserTagGroups } from '@/data/presetTags'

type UserCardTagGroupsProps = {
  groups: UserTagGroups
  className?: string
}

export function UserCardTagGroups({ groups, className = '' }: UserCardTagGroupsProps) {
  const { m } = useLocale()
  const hasAny = TAG_CATEGORIES.some((cat) => groups[cat].length > 0)
  if (!hasAny) return null

  return (
    <div className={`user-card-tags${className ? ` ${className}` : ''}`}>
      {TAG_CATEGORIES.map((cat) =>
        groups[cat].length ? (
          <TagBlock key={cat} label={m.tagCategories[cat]} tags={groups[cat]} />
        ) : null,
      )}
    </div>
  )
}

function TagBlock({ label, tags }: { label: string; tags: string[] }) {
  return (
    <div className="user-card-tags__block">
      <span className="user-card-tags__label">{label}</span>
      <ul className="user-card-tags__list">
        {tags.map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>
    </div>
  )
}