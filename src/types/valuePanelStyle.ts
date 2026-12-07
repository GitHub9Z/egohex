/** 总价值卡片背景样式（每人可选）；收敛为与黑白主调协调的 4 套 */
export const VALUE_PANEL_STYLES = ['ink', 'stone', 'jade', 'parchment'] as const

export type ValuePanelStyle = (typeof VALUE_PANEL_STYLES)[number]

export const DEFAULT_VALUE_PANEL_STYLE: ValuePanelStyle = 'ink'

/** 已下线主题按色系映射到保留主题，库里的旧值无需迁移 */
const LEGACY_VALUE_PANEL_STYLES: Record<string, ValuePanelStyle> = {
  obsidian: 'ink',
  sapphire: 'ink',
  ocean: 'ink',
  violet: 'ink',
  dusk: 'ink',
  wine: 'ink',
  slate: 'stone',
  snow: 'stone',
  celadon: 'jade',
  moss: 'jade',
  mint: 'jade',
  rose: 'parchment',
  amber: 'parchment',
  copper: 'parchment',
  coral: 'parchment',
  bronze: 'parchment',
}

export function resolveValuePanelStyle(raw?: string | null): ValuePanelStyle {
  if (raw && (VALUE_PANEL_STYLES as readonly string[]).includes(raw)) {
    return raw as ValuePanelStyle
  }
  if (raw && Object.hasOwn(LEGACY_VALUE_PANEL_STYLES, raw)) return LEGACY_VALUE_PANEL_STYLES[raw]!
  return DEFAULT_VALUE_PANEL_STYLE
}

export function valuePanelClassName(style?: string | null): string {
  const id = resolveValuePanelStyle(style)
  return `value-panel value-panel--${id}`
}
