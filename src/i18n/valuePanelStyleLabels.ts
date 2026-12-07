import type { ValuePanelStyle } from '@/types/valuePanelStyle'

export const VALUE_PANEL_STYLE_LABELS_ZH = {
  ink: '玄墨',
  stone: '云石',
  jade: '碧玉',
  parchment: '素绢',
} as const satisfies Record<ValuePanelStyle, string>

export const VALUE_PANEL_STYLE_LABELS_EN = {
  ink: 'Ink',
  stone: 'Stone',
  jade: 'Jade',
  parchment: 'Parchment',
} as const satisfies Record<ValuePanelStyle, string>
