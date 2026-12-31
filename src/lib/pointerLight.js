// Tells things where the pointer is; the drawing is CSS (site.css, themes.css).
//   buttons  --x/--y: the light of a gold plaque and the gold filling start there
//   panels   --lx/--ly: their frame shines next to the pointer, also from outside
//   pictures --lx/--ly and a slight tilt --rx/--ry: a card held to the light
// One listener for the whole page, at most once per frame.
const BUTTONS = '.btn-primary, .btn-secondary, .btn-success, .btn-danger'
const PICTURES = '.deck-card, .tile-art'
const REACH = 280 // px, as in .panel::before (themes.css)
const TILT = 7 // degrees at the edge of a card

export function installPointerLight() {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let latest = null
  const lit = new Set()

  const place = () => {
    frame = 0
    const { clientX, clientY, target } = latest
    const button = target.closest?.(BUTTONS)
    const picture = target.closest?.(PICTURES)
    const panels = [...document.querySelectorAll('.panel')]
    // Read everything first, then write.
    const buttonBox = button?.getBoundingClientRect()
    const pictureBox = picture?.getBoundingClientRect()
    const boxes = panels.map(panel => panel.getBoundingClientRect())

    if (button) {
      button.style.setProperty('--x', `${clientX - buttonBox.left}px`)
      button.style.setProperty('--y', `${clientY - buttonBox.top}px`)
    }
    if (picture) {
      const x = clientX - pictureBox.left
      const y = clientY - pictureBox.top
      picture.style.setProperty('--lx', `${x}px`)
      picture.style.setProperty('--ly', `${y}px`)
      if (!calm.matches) {
        picture.style.setProperty('--rx', `${((0.5 - y / pictureBox.height) * TILT).toFixed(2)}deg`)
        picture.style.setProperty('--ry', `${((x / pictureBox.width - 0.5) * TILT).toFixed(2)}deg`)
      }
    }
    panels.forEach((panel, i) => {
      const box = boxes[i]
      const near = clientX > box.left - REACH && clientX < box.right + REACH && clientY > box.top - REACH && clientY < box.bottom + REACH
      if (near) {
        panel.style.setProperty('--lx', `${clientX - box.left}px`)
        panel.style.setProperty('--ly', `${clientY - box.top}px`)
        lit.add(panel)
      } else if (lit.delete(panel)) {
        panel.style.removeProperty('--lx')
        panel.style.removeProperty('--ly')
      }
    })
  }
  const follow = (event) => {
    if (event.pointerType === 'touch') return
    latest = event
    if (!frame) frame = requestAnimationFrame(place)
  }
  document.addEventListener('pointermove', follow, { passive: true })
  document.addEventListener('pointerover', follow, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => {
    for (const panel of lit) { panel.style.removeProperty('--lx'); panel.style.removeProperty('--ly') }
    lit.clear()
  })
}
