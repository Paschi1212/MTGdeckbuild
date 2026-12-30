const DIRECTIONS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/**
 * Arrow keys inside a zone ([data-cardgroup], as its onKeyDown): the focus goes to the nearest card
 * in that direction. A zone is one stop for Tab; within it you move with the arrows.
 */
export function moveBetweenCards(event) {
  const direction = DIRECTIONS[event.key]
  const from = event.target.closest?.('[data-card]')
  if (!direction || !from) return
  event.preventDefault()
  const middle = (element) => { const r = element.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
  const start = middle(from)
  let best = null
  for (const card of event.currentTarget.querySelectorAll('[data-card]')) {
    if (card === from) continue
    const at = middle(card)
    const ahead = (at.x - start.x) * direction[0] + (at.y - start.y) * direction[1]
    if (ahead <= 2) continue
    const aside = Math.abs((at.x - start.x) * direction[1]) + Math.abs((at.y - start.y) * direction[0])
    const distance = ahead + aside * 2
    if (!best || distance < best.distance) best = { card, distance }
  }
  best?.card.focus({ preventScroll: true })
}
