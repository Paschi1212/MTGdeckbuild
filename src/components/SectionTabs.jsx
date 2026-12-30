import { Link, useLocation } from 'react-router-dom'

// What lies side by side within one place of the main menu, shown at the top of exactly these
// pages (a single deck or a running game has its own navigation).
const SECTIONS = [
  [{ to: '/decks', label: 'Meine Decks' }, { to: '/karten-pruefen', label: 'Neue Karten einordnen' }],
  [{ to: '/collection', label: 'Karten ansehen' }, { to: '/upload', label: 'Hochladen' }],
  [{ to: '/spieltisch', label: 'Spieltisch' }, { to: '/draft', label: 'Draft' }, { href: '/regeltisch/index.html', label: 'MTG Commander Arena' }]
]

export default function SectionTabs() {
  const path = useLocation().pathname.replace(/(.)\/$/, '$1')
  const section = SECTIONS.find(entries => entries.some(entry => entry.to === path))
  if (!section) return null
  return (
    <nav className="section-tabs" aria-label="Bereich">
      {section.map(({ to, href, label }) => (href
        ? <a key={href} href={href}>{label}</a>
        : <Link key={to} to={to} aria-current={to === path ? 'page' : undefined}>{label}</Link>))}
    </nav>
  )
}
