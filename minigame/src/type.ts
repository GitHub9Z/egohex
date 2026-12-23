// SDKs may return a different family name from the internal TTF name.
// Each of the main and open-data contexts registers its own local faces.
export interface FontHost {
  loadFont?: (path: string) => string | null
}
let ui = '',
  counter = ''

export function registerFonts(host: FontHost) {
  const load = (name: string) => {
    try {
      const family = host.loadFont?.('fonts/' + name + '.ttf')
      return typeof family === 'string' ? family : ''
    } catch {
      // A few older hosts expose the API but reject local fonts.
      return ''
    }
  }
  ui = load('EgoPixel')
  counter = load('JetScore')
}

export const displayFamily = () => ui || 'sans-serif'
export const uiFont = (size: number) =>
  ui ? Math.max(12, size) + 'px ' + ui : 'bold ' + size + 'px sans-serif'
export const scoreFont = (size: number) =>
  counter ? size + 'px ' + counter : '900 ' + size + 'px sans-serif'
