import { StarMark } from './StarMark'

/** Only format product copy, never user-generated titles, quotes or posts. */
export function starText(text: string) {
  const parts = text.split(/(\b(?:\d+ )?Star\b)/)
  if (parts.length === 1) return text
  return <span>{parts.map((part, i) => i % 2
    ? <StarMark key={i} amount={part === 'Star' ? undefined : part.slice(0, -5)} />
    : part)}</span>
}
