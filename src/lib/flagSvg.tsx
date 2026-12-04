import type { JSX, SVGProps } from 'react'
import * as FlagIcons from 'country-flag-icons/react/3x2'

type FlagComponent = (props: SVGProps<SVGSVGElement>) => JSX.Element

const FLAGS = FlagIcons as Record<string, FlagComponent | undefined>

export function getFlagSvgComponent(iso: string): FlagComponent | null {
  const code = iso.trim().toUpperCase()
  return FLAGS[code] ?? null
}