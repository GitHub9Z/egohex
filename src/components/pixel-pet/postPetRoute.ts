import type { Gutter, Surfaces } from './petClimb'

// All coordinates are in the card's document, including in the H5/PC previews.
type Bounds = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>
type PostSpace = {
  spacer: Bounds
  width: number
  height: number
  left: number
  right: number
  shelf?: { left: number; top: number; bottom: number }
  cardEdge?: number
  control?: Bounds
  gutter?: Gutter
  blockers?: Bounds[]
}

export function postPetRoute({ spacer, width, height, left, right, shelf, cardEdge, control, gutter, blockers = [] }: PostSpace) {
  const end = right - width
  if (!width || !height || end < left) return
  // Only enter the space above the controls if the entire canvas fits there
  // and there is room to take off and land beside the controls.
  const raised = shelf && shelf.bottom - shelf.top >= height &&
    shelf.left < left - 8 && end - left >= width * .7 ? shelf : undefined
  const start = raised?.left ?? left
  const length = end - start
  const rise = raised ? spacer.bottom - raised.bottom : 0
  const takeoff = left + width * .62
  let last: number | undefined
  let lift = 0
  let landed = -Infinity
  const flightSeconds = Math.sqrt(2 * Math.max(1, rise) / (960 * width / 80))

  // Work in coordinates relative to the spacer's bottom-left. A cutoff
  // imposed by another button is a limit, never a climbable surface.
  const edge = cardEdge !== undefined && cardEdge <= right + 6
  const step = raised && control && control.right > raised.left + width / 2 &&
    control.top <= spacer.top + 1 && control.bottom >= spacer.bottom - 1
  const surfaces: Surfaces = {
    left: (step ? control.right : left) - spacer.left,
    right: (edge ? cardEdge : right) - spacer.left,
    floor: 0, gutter, blockers,
    ceiling: (shelf && shelf.left <= right - width ? shelf.top : spacer.top) - spacer.bottom,
    rightSide: edge,
    leftSide: step ? { top: control.top - spacer.bottom, start: raised.left + width / 2 - spacer.left } : undefined,
  }
  return {
    length, surfaces, blockers, width, height,
    fractionAt(center: number) {
      return Math.max(0, Math.min(1, (center + spacer.left - width / 2 - start) / Math.max(1, length)))
    },
    at(fraction: number, elapsed: number) {
      const x = start + length * Math.max(0, Math.min(1, fraction))
      if (!raised) return { x: x - spacer.left, y: 0, hop: 0 }
      // Finish the hop even if the pet stops or is tapped mid-stride.
      const dt = last === undefined ? 1 : Math.max(0, elapsed - last)
      last = elapsed
      const before = lift
      const down = x > takeoff
      lift = down ? Math.max(0, lift - dt / flightSeconds) : Math.min(1, lift + dt / flightSeconds)
      // Fast leaps and resized cards must clear the button before crossing it.
      lift = Math.max(lift, 1 - Math.max(0, x - left) / (takeoff - left))
      if (before && !lift) landed = elapsed
      // Measure time from the top. Gravity slows a climb to the shelf and
      // accelerates a fall away from it. Knees handle braking after contact.
      const air = 1 - lift
      const level = 1 - air * air
      const landing = lift ? 0 : Math.min(1, (elapsed - landed) / .24)
      const jump = down && (lift || landing < 1) ? { load: 1, air, peak: 0, landing, drop: true } : undefined
      const hop = jump ? Math.min(1, air * 3) * Math.min(1, 2 * (1 - landing)) : 4 * lift * (1 - lift)
      return { x: x - spacer.left, y: -rise * level, hop, jump }
    },
  }
}

// Only use the strip actually left open by the avatar and indented content.
// A full-width body, image or secondary control closes the route.
function avatarSpace(card: Element, actions: Element, spacer: HTMLElement, space: Bounds, width: number, height: number) {
  const avatar = card.querySelector('.post-card__avatar')?.getBoundingClientRect()
  if (!avatar?.width) return
  const box = card.getBoundingClientRect()
  const left = box.left + 1
  let right = actions.getBoundingClientRect().left - 3
  const top = avatar.bottom + 5
  const bottom = space.bottom
  if (bottom - top < height + 6) return
  const blocks: Bounds[] = []
  let apex = bottom - height - 8
  const block = (rect: DOMRect) => {
    if (!rect.width || !rect.height || rect.bottom < bottom - 3 * height) return
    blocks.push({
      left: rect.left - space.left - 1, right: rect.right - space.left + 1,
      top: rect.top - bottom - 1, bottom: rect.bottom - bottom + 1,
    })
  }
  for (const child of Array.from(card.children)) {
    if (child.matches('.post-card__head')) continue
    const bounds = child.getBoundingClientRect()
    if (!bounds.width || !bounds.height || bounds.bottom <= top || bounds.top >= bottom) continue
    right = Math.min(right, bounds.left - 3)
    if (right - left < width) return
    if (child === actions || child.matches('.post-card__industries')) {
      for (const item of Array.from(child.children)) {
        if (item === spacer) continue
        // Transparent touch padding is open visually. Keep the actual icons
        // and labels clear while the whole button remains interactive.
        if (child === actions && item.matches('.post-card__action') && item.childElementCount) {
          for (const part of Array.from(item.children)) block(part.getBoundingClientRect())
        } else {
          const rect = item.getBoundingClientRect()
          if (child !== actions) apex = Math.min(apex, Math.max(bottom - 2 * height, rect.top + height * .27))
          block(rect)
        }
      }
    } else if (child.matches('.post-card__rich:not(.is-folded)') && child.childElementCount < 20) {
      // Hide the pet behind text during the crossing, leaving the unused
      // end of the final line available. Read these rectangles only on layout.
      const doc = child.ownerDocument
      const walker = doc.createTreeWalker(child, 4 /* SHOW_TEXT */)
      const range = doc.createRange()
      let count = 0
      while (walker.nextNode() && count++ < 80) {
        range.selectNodeContents(walker.currentNode)
        Array.from(range.getClientRects()).forEach(block)
      }
      if (count > 80) block(bounds)
      child.querySelectorAll('img, video, pre, a, button').forEach(item => block(item.getBoundingClientRect()))
    } else block(bounds)
  }
  const landing = Math.max(left + width / 2, Math.min(right - width / 2, (avatar.left + avatar.right) / 2))
  const gutter = {
    left: left - space.left, right: right - space.left, top: top - bottom,
    landing: landing - space.left, apex: apex - bottom,
  }
  return { gutter, blockers: blocks }
}

export function measurePostRoute(button: HTMLElement, spacer: HTMLElement) {
  const card = spacer.closest('.post-card')
  const actions = spacer.parentElement
  if (!actions || !card) return
  // The button itself turns at corners. Measure its untransformed layout box.
  const style = button.ownerDocument.defaultView?.getComputedStyle(button)
  if (!style || style.display === 'none') return
  const width = parseFloat(style.width)
  const height = parseFloat(style.height)
  const space = spacer.getBoundingClientRect()
  const prev = spacer.previousElementSibling?.getBoundingClientRect()
  const next = spacer.nextElementSibling
  const tags = actions.previousElementSibling
  const above = tags?.previousElementSibling
  const compose = card.closest('.page-shell--feed')?.querySelector(':scope > .page-shell__icon-btn')
  const fab = compose?.getBoundingClientRect()
  const cardEdge = card.getBoundingClientRect().right - 1
  const edge = next ? space.right : cardEdge - 5
  const right = fab?.width ? Math.min(edge, fab.left - 4) : edge
  const left = prev && prev.bottom > space.top && prev.right <= space.left ? prev.right + 4 : space.left
  let shelf
  if (above && tags?.matches('.post-card__industries') && tags.childElementCount) {
    shelf = {
      left: Math.max(...Array.from(tags.children, tag => tag.getBoundingClientRect().right)) + 4,
      top: above.getBoundingClientRect().bottom + 2,
      bottom: actions.getBoundingClientRect().top - 2,
    }
  }
  return postPetRoute({
    spacer: space, width, height, left, right, shelf, control: prev,
    ...avatarSpace(card, actions, spacer, space, width, height),
    cardEdge: !next && (!fab?.width || fab.left > cardEdge) ? cardEdge : undefined,
  })
}
