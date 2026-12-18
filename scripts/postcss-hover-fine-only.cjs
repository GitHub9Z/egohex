/**
 * 把裸 :hover 收进 @media (hover: hover) and (pointer: fine)，
 * 避免触屏第一次点只激活悬停、要点两次才生效。
 * 已在 (hover: …) 媒体查询内的规则跳过；与 :focus-visible / :active 混写的选择器会拆开。
 * :is(:hover, .x) 这类混合伪类需手写拆分，本插件会跳过。
 */

const MQ = '(hover: hover) and (pointer: fine)'

function insideHoverMedia(node) {
  let parent = node.parent
  while (parent) {
    if (parent.type === 'atrule' && parent.name === 'media' && /\(\s*hover\s*:/.test(parent.params)) {
      return true
    }
    parent = parent.parent
  }
  return false
}

function splitSelectors(selector) {
  const parts = []
  let cur = ''
  let depth = 0
  for (const ch of selector) {
    if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim())
      cur = ''
      continue
    }
    cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

/** 含 :is(...:hover..., other) 这类无法自动拆的选择器 */
function isMixedHoverIs(selector) {
  return /:is\([^)]*:hover[^)]*,[^)]+\)|:is\([^)]*,[^)]*:hover[^)]*\)/.test(selector)
}

function hoverFineOnly() {
  return {
    postcssPlugin: 'hover-fine-only',
    OnceExit(root, { AtRule }) {
      const rules = []
      root.walkRules((rule) => {
        if (!rule.selector.includes(':hover')) return
        if (insideHoverMedia(rule)) return
        rules.push(rule)
      })

      for (const rule of rules) {
        const parts = splitSelectors(rule.selector)
        if (parts.some(isMixedHoverIs)) continue

        const hoverParts = parts.filter((p) => p.includes(':hover'))
        const otherParts = parts.filter((p) => !p.includes(':hover'))
        if (!hoverParts.length) continue

        if (!otherParts.length) {
          const media = new AtRule({ name: 'media', params: MQ, source: rule.source })
          rule.replaceWith(media)
          media.append(rule)
          continue
        }

        const hoverRule = rule.clone({ selector: hoverParts.join(', ') })
        rule.selector = otherParts.join(', ')
        const media = new AtRule({ name: 'media', params: MQ, source: rule.source })
        media.append(hoverRule)
        rule.after(media)
      }
    },
  }
}

hoverFineOnly.postcss = true

module.exports = hoverFineOnly
