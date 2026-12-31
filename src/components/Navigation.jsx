import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from '../hooks/useTheme'
import { useAiMode } from '../hooks/useAiMode'
import { useBackdrop, useStyle } from '../hooks/useAppearance'
import { setPreferredMode, CLAUDE_MODELS } from '../lib/aiMode'
import { pauseBackdrop } from '../lib/backdrop'
import GlobalSearch from './GlobalSearch'
import Icon from './Icon'

// Five places, each with everything that belongs to it: the pages listed under `on` keep the
// entry marked. What lies side by side within a place is offered by SectionTabs.
const PLACES = [
  { to: '/', label: 'Start', icon: 'home', on: /^\/$/ },
  { to: '/decks', label: 'Decks', icon: 'deckbox', on: /^\/(decks|drafts|edit-deck|karten-pruefen|analyze)(\/|$)/ },
  { to: '/collection', label: 'Sammlung', icon: 'binder', on: /^\/(collection|upload)(\/|$)/ },
  { to: '/select-commander', label: 'Deck bauen', icon: 'quill', on: /^\/(select-commander|strategy|chat-builder)(\/|$)/ },
  { to: '/spieltisch', label: 'Spielen', icon: 'die', on: /^\/(spieltisch|draft)(\/|$)/ }
]
// A running game or draft: on the phone every pixel counts, so the bar at the bottom goes.
const IN_ROOM = /^\/(spieltisch|draft)\/[^/]+/

// Which AI answers right now — only on devices where the Claude-Modus was switched on
// (/claude-modus). The name flips Claude ⇄ Gemini; without a running bridge it opens the setup
// page. The chip in front always opens the overview (status, model, download, instructions).
function AiModeSwitch() {
  const navigate = useNavigate()
  const { enabled, preferred, model, bridge, claudeActive, target } = useAiMode()
  if (!enabled) return null
  const modelLabel = CLAUDE_MODELS.find(m => m.id === model)?.label || 'Claude'
  const where = target === 'remote' ? 'deinem PC über Tailscale' : 'der lokalen Brücke'
  // Claude chosen but the PC can't be reached: say so instead of silently showing Gemini.
  const problem = preferred === 'claude' && bridge.checked && !bridge.ready
    ? (bridge.reachable ? 'Claude nicht bereit' : 'PC nicht erreichbar')
    : null

  const flip = () => {
    if (!bridge.ready) navigate('/claude-modus')
    else setPreferredMode(claudeActive ? 'gemini' : 'claude')
  }
  const title = claudeActive
    ? `Claude ${modelLabel} beantwortet die KI-Anfragen (über ${where}). Klick: zu Gemini wechseln.`
    : bridge.ready
      ? 'Gemini beantwortet die KI-Anfragen. Klick: zu Claude wechseln.'
      : `Gemini beantwortet die KI-Anfragen – ${problem || 'Claude-Brücke nicht bereit'}. Klick: Status und Anleitung.`

  return (
    <div className={`ai-switch ${claudeActive ? 'is-claude' : ''}`}>
      <button type="button" onClick={() => navigate('/claude-modus')} title="KI-Modus: Status, Modell, Brücke und Anleitung" aria-label="KI-Modus-Übersicht öffnen">
        <Icon name="ai" size={19} />
      </button>
      <button type="button" onClick={flip} title={title}>
        {claudeActive ? modelLabel : 'Gemini'}
        {problem && <span className="ai-problem">{problem}</span>}
      </button>
    </div>
  )
}

function AccountMenu({ user, onLogout, places }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return undefined
    const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return (
    <div
      ref={box}
      className="account"
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { setOpen(false); box.current.querySelector('button').focus() } }}
    >
      <button type="button" className="tool" aria-label="Konto und Einstellungen" title="Konto und Einstellungen" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <Icon name="user" size={21} />
      </button>
      {open && (
        <div className="menu account-menu">
          <p className="menu-title">Angemeldet als<br /><strong>{user.email || user.name}</strong></p>
          {places && PLACES.map(({ to, label }) => <Link key={to} to={to} className="menu-item">{label}</Link>)}
          <Link to="/einstellungen" className="menu-item">Einstellungen</Link>
          <Link to="/claude-modus" className="menu-item">KI-Modus</Link>
          <Link to="/privacy" className="menu-item">Datenschutz</Link>
          <button type="button" className="menu-item" onClick={() => { setOpen(false); onLogout() }}>Abmelden</button>
        </div>
      )}
    </div>
  )
}

export default function Navigation({ user, onLogout }) {
  const { theme, toggle } = useTheme()
  const { pathname } = useLocation()
  const { paused } = useBackdrop()
  const inRoom = IN_ROOM.test(pathname)
  const animated = useStyle() === 'lands' && !inRoom // at the table the map stands still
  const [scrolled, setScrolled] = useState(false)

  // Over the map the header is clear until something scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('no-tabbar', !user || inRoom)
  }, [user, inRoom])

  const themeLabel = theme === 'dark' ? 'Hell anzeigen' : 'Dunkel anzeigen'
  return (
    <header className={`site-header ${scrolled ? '' : 'is-clear'}`}>
      <div className="site-bar">
        <Link to="/" className="site-wordmark">MTG Deck Builder</Link>
        {user && (
          <nav className="site-nav" aria-label="Hauptmenü">
            {PLACES.map(({ to, label, icon, on }) => (
              <Link key={to} to={to} className="nav-link" aria-current={on.test(pathname) ? 'page' : undefined}>
                <Icon name={icon} className="nav-icon" />{label}<i aria-hidden="true" />
              </Link>
            ))}
          </nav>
        )}
        {user && <GlobalSearch />}
        <div className="tools">
          {user && <AiModeSwitch />}
          {animated && (
            <button type="button" className="tool tool-pause" onClick={() => pauseBackdrop(!paused)} aria-label={paused ? 'Hintergrund bewegen' : 'Hintergrund anhalten'} title={paused ? 'Hintergrund bewegen' : 'Hintergrund anhalten'}>
              <Icon name={paused ? 'play' : 'pause'} />
            </button>
          )}
          <button type="button" className="tool" onClick={toggle} aria-label={themeLabel} title={themeLabel}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={21} />
          </button>
          <Link to="/einstellungen" className={`tool ${user ? 'tool-settings' : ''}`} aria-label="Einstellungen" title="Einstellungen">
            <Icon name="settings" size={21} />
          </Link>
          {user && <AccountMenu user={user} onLogout={onLogout} places={inRoom} />}
        </div>
      </div>
    </header>
  )
}
