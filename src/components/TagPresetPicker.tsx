import { useLocale } from '@/context/LocaleContext'
import { TAG_CATEGORIES, TAG_PICK_LIMIT, type TagCategory, type UserTagGroups } from '@/data/presetTags'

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
    <div className="tag-preset">
      {TAG_CATEGORIES.map((category) => {
        const selected = value[category]
        const limit = TAG_PICK_LIMIT[category]
        const label = m.tagCategories[category]
        const presets = m.presetTags[category]
        return (
          <fieldset key={category} className="tag-preset__group">
            <legend className="tag-preset__legend">
              {label}
              <span className="tag-preset__count">
                {selected.length}/{limit}
              </span>
            </legend>
            <div className="tag-preset__chips" role="listbox" aria-label={label}>
              {presets.map((tag) => {
                const on = selected.includes(tag)
                const disabled = !on && selected.length >= limit
                return (
                  <button
                    key={tag}
                    type="button"
                    role="option"
                    aria-selected={on}
                    disabled={disabled}
                    className={`tag-preset__chip${on ? ' is-on' : ''}`}
                    onClick={() => toggle(category, tag)}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}