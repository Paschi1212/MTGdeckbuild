// Tells a button where the pointer is (--x/--y), so its light (gold plaque) or its gold filling
// (secondary) starts there. One listener for the whole page; the drawing is CSS (themes.css).
const BUTTONS = '.btn-primary, .btn-secondary, .btn-success, .btn-danger'

export function installPointerLight() {
  const place = (event) => {
    const button = event.target.closest?.(BUTTONS)
    if (!button) return
    const box = button.getBoundingClientRect()
    button.style.setProperty('--x', `${event.clientX - box.left}px`)
    button.style.setProperty('--y', `${event.clientY - box.top}px`)
  }
  document.addEventListener('pointermove', place, { passive: true })
  document.addEventListener('pointerover', place, { passive: true })
}
