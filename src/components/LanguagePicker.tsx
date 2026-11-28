import { LOCALE_LABELS, LOCALES } from '@/i18n'
import { useLocale } from '@/context/LocaleContext'
import './LanguagePicker.css'

type LanguagePickerProps = {
  variant?: 'inline' | 'panel'
}

export function LanguagePicker({ variant = 'panel' }: LanguagePickerProps) {
  const { locale, setLocale } = useLocale()

  return (
    <div
      className={`language-picker language-picker--${variant}`}
      role="group"
      aria-label="Language"
    >
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          className={`language-picker__option${locale === code ? ' is-active' : ''}`}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  )
}