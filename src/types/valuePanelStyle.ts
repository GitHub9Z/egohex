/** 总价值卡片背景样式（每人可选） */
export const VALUE_PANEL_STYLES = [
  'jade',
  'sapphire',
  'rose',
  'amber',
  'obsidian',
  'parchment',
  'ocean',
  'violet',
  'copper',
  'moss',
  'snow',
  'ink',
  'coral',
  'slate',
  'bronze',
  'mint',
  'wine',
  'stone',
  'dusk',
  'celadon',
] as const

export type ValuePanelStyle = (typeof VALUE_PANEL_STYLES)[number]

export const DEFAULT_VALUE_PANEL_STYLE: ValuePanelStyle = 'jade'

export function resolveValuePanelStyle(raw?: string | null): ValuePanelStyle {
  if (raw && (VALUE_PANEL_STYLES as readonly string[]).includes(raw)) {
    return raw as ValuePanelStyle
  }
  return DEFAULT_VALUE_PANEL_STYLE
}

export function valuePanelClassName(style?: string | null): string {
  const id = resolveValuePanelStyle(style)
  return `value-panel value-panel--${id}`
}