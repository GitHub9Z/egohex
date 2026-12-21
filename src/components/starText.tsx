import { StarMark } from './StarMark'

/** Only format product copy, never user-generated titles, quotes or posts. */
export function starText(text: string) {
  const parts = text.split(/((?:\d+ )?(?:火花|\bSpark\b))/)
  if (parts.length === 1) return text
  return (
    <span>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part
        const [amount, unit] = part.includes(' ') ? part.split(' ') : [undefined, part]
        return <StarMark key={i} amount={amount} unit={unit} />
      })}
    </span>
  )
}
