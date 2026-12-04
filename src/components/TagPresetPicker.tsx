import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, TAG_PICK_LIMIT, type TagCategory, type UserTagGroups } from '@/data/presetTags'
import { TagCategoryIcon } from '@/components/TagCategoryIcon'

type TagPresetPickerProps = {
  value: UserTagGroups
  onChange: (next: UserTagGroups) => void
}

export function TagPresetPicker({ value, onChange }: TagPresetPickerProps) {
  const { m } = useLocale()

  const toggle = (category: TagCategory, tag: string) => {
    const selected = value[category]
    const limit = TAG_PICK_LIMIT[category]
    if (selected.includes(tag)) {
      onChange({ ...value, [category]: selected.filter((t) => t !== tag) })
      return
    }
    if (selected.length >= limit) return
    onChange({ ...value, [category]: [...selected, tag] })
  }

  return (
    <div className="tag-preset tag-preset--inline">
      <div className="tag-preset__summary" aria-hidden>
        {TAG_CATEGORIES.map((category) => (
          <span key={category} className="tag-preset__quota">
            <TagCategoryIcon category={category} className="tag-preset__quota-icon" />
            <span>
              {value[category].length}/{TAG_PICK_LIMIT[category]}
            </span>
          </span>
        ))}
      </div>
      <div className="tag-preset__chips" role="listbox" aria-label={m.profile.tags}>
        {TAG_CATEGORIES.flatMap((category) => {
          const selected = value[category]
          const limit = TAG_PICK_LIMIT[category]
          const catLabel = m.tagCategories[category]
          const presets = m.presetTags[category]
          return presets.map((tag) => {
            const on = selected.includes(tag)
            const disabled = !on && selected.length >= limit
            return (
              <button
                key={`${category}:${tag}`}
                type="button"
                role="option"
                aria-selected={on}
                aria-label={`${catLabel} · ${tag}`}
                disabled={disabled}
                className={`tag-preset__chip${on ? ' is-on' : ''}`}
                onClick={() => toggle(category, tag)}
              >
                <TagCategoryIcon category={category} className="tag-preset__chip-icon" />
                {tag}
              </button>
            )
          })
        })}
      </div>
    </div>
  )
}