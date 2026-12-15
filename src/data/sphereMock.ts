import type { Person } from '@/types/person'

// These illustrations are decorative and never represent real members.
// Keep them local so the first paint doesn't depend on an avatar service.
const colors = [
  ['#d4ece0', '#276855'], ['#f8dfc3', '#b96643'], ['#d4e6f7', '#41648c'],
  ['#f5d6d4', '#a44d59'], ['#e0def6', '#6d5991'], ['#f2e8b9', '#897638'],
]
const hair = [
  'M18 39Q9 13 31 12Q42 5 55 17Q64 22 56 42L50 29Q35 38 23 29Z',
  'M15 52Q8 12 36 11Q62 10 58 54L51 45L49 28Q42 30 32 21Q28 32 22 33L21 48Z',
  'M14 33Q8 22 16 20Q15 8 27 11Q33 2 42 10Q55 7 55 18Q65 21 56 36L51 42L48 27Q39 34 26 26L21 41Z',
  'M17 43Q7 18 25 15Q18 1 36 2Q47 3 46 14Q64 19 55 44L49 32Q35 29 30 23Q27 30 21 33Z',
]

function portrait(index: number) {
  const [paper, shirt] = colors[index % colors.length]!
  const skin = ['#f5bd93', '#ffdab7', '#bb795a', '#e5a37a'][Math.floor(index / 3) % 4]
  const ink = index % 3 === 0 ? '#553632' : '#223735'
  const glasses = index % 3 === 1
    ? '<g stroke="#243331" stroke-width="1.8" fill="none"><circle cx="29" cy="37" r="6"/><circle cx="44" cy="37" r="6"/><path d="M35 36h3"/></g>'
    : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">
    <rect width="72" height="72" fill="${paper}"/>
    <path d="M6 74Q10 54 36 54Q62 54 66 74" fill="${shirt}"/>
    <g fill="${skin}"><rect x="29" y="44" width="14" height="17" rx="7"/>
      <circle cx="19" cy="39" r="5"/><circle cx="53" cy="39" r="5"/>
      <rect x="18" y="15" width="36" height="40" rx="17"/></g>
    <path fill="${ink}" d="${hair[index % hair.length]}"/>
    <g fill="#23302f"><circle cx="29" cy="37" r="1.8"/><circle cx="44" cy="37" r="1.8"/></g>
    <path d="M32 45Q36 49 41 45" stroke="#6d4134" stroke-width="2" stroke-linecap="round" fill="none"/>
    ${glasses}
  </svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export const SPHERE_MOCK_PEOPLE: Person[] = Array.from({ length: 36 }, (_, i) => ({
  id: `sphere-mock-${i + 1}`,
  name: '',
  role: '',
  bio: '',
  image: portrait(i),
  source: 'mock',
  visibility: 'public',
}))
