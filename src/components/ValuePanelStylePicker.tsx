import { useLocale } from '@/context/LocaleContext'
import type { ValuePanelStyle } from '@/types/valuePanelStyle'
import { VALUE_PANEL_STYLES } from '@/types/valuePanelStyle'
import '@/styles/value-panel.css'
import './ValuePanelStylePicker.css'

type ValuePanelStylePickerProps = {
  value: ValuePanelStyle
  onChange: (style: ValuePanelStyle) => void
}

export function ValuePanelStylePicker({ value, onChange }: ValuePanelStylePickerProps) {
  const { m } = useLocale()

  return (
    <fieldset className="value-style-picker">
      <legend className="value-style-picker__legend">{m.profile.valuePanelStyle}</legend>
      <p className="value-style-picker__hint">{m.profile.valuePanelStyleHint}</p>
      <div className="value-style-picker__grid" role="radiogroup" aria-label={m.profile.valuePanelStyle}>
        {VALUE_PANEL_STYLES.map((styleId) => {
          const selected = value === styleId
          const label = m.profile.valuePanelStyles[styleId]
          return (
            <button
              key={styleId}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`value-style-picker__option${selected ? ' is-selected' : ''}`}
              title={label}
              onClick={() => onChange(styleId)}
            >
              <span
                className={`value-panel value-panel--${styleId} value-style-picker__swatch`}
                aria-hidden
              >
                <span className="value-style-picker__swatch-inner" />
              </span>
              <span className="value-style-picker__name">{label}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}