import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import CardTile from '../components/CardTile'
import ChatWidget from '../components/ChatWidget'
import CommanderSearchInput from '../components/CommanderSearchInput'
import Icon from '../components/Icon'
import { COLORS, COLOR_NAMES, StoneButton } from '../components/LandStone'
import ChatBuilderPage from './ChatBuilderPage'
import { readApiError } from '../lib/apiError'
import { aiFetch } from '../lib/aiMode'
import { loadCollection, getAvailableCardNames } from '../lib/collection'
import { loadCardData } from '../lib/cardData'
import { canBeCommander } from '../lib/cardType'
import { formatNumber } from '../lib/format'

const POWER_LEVELS = [
  ['Casual', 'Thema und Spaß vor Effizienz'],
  ['Semi-Casual', 'fokussiert, aber fair'],
  ['Semi-Competitive', 'stark, Tutoren und Combos erlaubt'],
  ['Competitive', 'cEDH-nah, maximale Effizienz']
]

// Possible commanders the player owns (any binder or deck) — read from the card data cache,
// with a time limit so a never-opened big collection doesn't hold up the suggestions.
async function ownedCommanders(collection, timeoutMs = 12000) {
  const cards = collection?.cards || []
  if (!cards.length) return []
  const deadline = Date.now() + timeoutMs
  let known = { byId: {}, byName: {} }
  await loadCardData({
    ids: cards.map(c => c.scryfallId).filter(Boolean),
    names: cards.filter(c => !c.scryfallId).map(c => c.name),
    isCancelled: () => Date.now() > deadline,
    onUpdate: (data) => { known = data }
  })
  const found = new Map()
  for (const card of cards) {
    const info = known.byId[card.scryfallId] || known.byName[card.name]
    if (!info || found.has(card.name) || !canBeCommander(info)) continue
    found.set(card.name, { name: info.name || card.name, colors: String(info.colorIdentity ?? info.colors ?? '').trim() })
  }
  return [...found.values()]
}

function buildCommanderSearchContextNote(preferences) {
  const parts = []
  if (preferences.colors.length) parts.push(`Farben: ${preferences.colors.join(', ')}`)
  if (preferences.idea.trim()) parts.push(`Idee: ${preferences.idea.trim()}`)
  if (preferences.budget) parts.push(`Budget: €${preferences.budget}`)
  if (preferences.powerLevel) parts.push(`Power Level: ${preferences.powerLevel}`)
  const prefsText = parts.length ? ` Bisherige Fragebogen-Auswahl: ${parts.join('; ')}.` : ''

  return `Der Nutzer sucht gerade einen passenden Commander (noch keiner gewählt).${prefsText} Hilf ihm bei der Wahl im Gespräch, schlage bei Bedarf konkrete, echte Commander-Namen mit kurzer Begründung vor — er trägt den Namen danach selbst im Formular/der Suche ein.`
}

/** One way forward inside a panel: what it is, what it gives, and the whole row leads there. */
function Way({ title, children, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick}>
        <span><strong>{title}</strong>{children}</span>
        <Icon name="arrow" size={18} />
      </button>
    </li>
  )
}

/** The page's one question: is there a commander already? */
function Start({ onBuild, onManual, go }) {
  const [name, setName] = useState('')
  const typed = name.trim()
  return (
    <>
      <h1>Hast du schon einen Commander?</h1>
      <div className="ways">
        <section className="panel" aria-labelledby="way-known">
          <h2 id="way-known">Ich habe einen Commander</h2>
          <p>Nenne ihn und entscheide, wer die Karten aussucht.</p>
          <CommanderSearchInput value={name} onChange={setName} onSubmit={() => typed && onBuild(typed)} placeholder="z. B. Magus Lucea Kane" label="Commander" className="w-full" />
          <div className="acts">
            <button type="button" className="btn-primary" disabled={!typed} onClick={() => onBuild(typed)}>Deck vorschlagen lassen</button>
            <button type="button" className="btn-secondary" disabled={!typed} onClick={() => onManual(typed)}>Selbst zusammenstellen</button>
          </div>
        </section>
        <section className="panel" aria-labelledby="way-find">
          <h2 id="way-find">Hilf mir beim Finden</h2>
          <ul className="way-list">
            <Way title="Wünsche beschreiben" onClick={() => go('questionnaire')}>Farben, Idee und Budget nennen, passende Commander bekommen</Way>
            <Way title="Themen durchstöbern" onClick={() => go('theme')}>Tokens, Voltron, Friedhof: sehen, wen andere dafür spielen</Way>
            <Way title="Im Gespräch entwickeln" onClick={() => go('chat')}>Erzählen, was dir Spaß macht, und das Deck gemeinsam aufbauen</Way>
          </ul>
        </section>
      </div>
      <p className="ways-more">
        <button type="button" className="text-link" onClick={() => onManual('')}>Leeres Deck ohne Commander öffnen</button>
        <Link className="text-link" to="/decks">Vorhandenes Deck analysieren</Link>
      </p>
    </>
  )
}

export default function CommanderSelectPage() {
  const navigate = useNavigate()
  const location = useLocation()
  // Every step is its own entry in the browser's history: "back" goes one step back, and the menu's
  // "Deck bauen" always leads to the start. The deck questionnaire (StrategyPage) arrives with
  // activeTab 'chat': its answers go into the chat builder as a ready-to-send first message.
  const step = location.state?.activeTab === 'chat' ? 'chat' : location.state?.step || 'start'
  const go = (next) => navigate('/select-commander', { state: { step: next } })
  const [preferences, setPreferences] = useState({
    colors: location.state?.colors || [],
    // What the player wants to play, in their own words (no fixed play-style list).
    idea: '',
    budget: 500,
    powerLevel: 'Semi-Casual'
  })
  const change = (part) => setPreferences(previous => ({ ...previous, ...part }))
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingNote, setLoadingNote] = useState('')
  const [error, setError] = useState('')

  // EDHREC's full site-wide theme list (Tokens, Aristocrats, Voltron, ...) — loaded once, when
  // the theme browser is first opened. Real community deck counts instead of a guess.
  const [themes, setThemes] = useState([])
  const [themesLoading, setThemesLoading] = useState(false)
  const [themeFilter, setThemeFilter] = useState('')
  // Several themes at once (e.g. Aristocrats + Sacrifice) to pool ideas.
  const [selectedThemeSlugs, setSelectedThemeSlugs] = useState([])
  const [themeCommanders, setThemeCommanders] = useState(null) // null = not fetched yet
  const [themeCommandersLoading, setThemeCommandersLoading] = useState(false)

  useEffect(() => { window.scrollTo(0, 0); setError('') }, [step])

  useEffect(() => {
    if (step !== 'theme' || themes.length > 0) return
    setThemesLoading(true)
    fetch('/.netlify/functions/get-edhrec-themes')
      .then(res => (res.ok ? res.json() : { themes: [] }))
      .then(data => setThemes(data.themes || []))
      .catch(() => {})
      .finally(() => setThemesLoading(false))
  }, [step, themes.length])

  const filteredThemes = useMemo(() => {
    const q = themeFilter.trim().toLowerCase()
    return q ? themes.filter(t => t.name.toLowerCase().includes(q)) : themes
  }, [themes, themeFilter])

  const toggleTheme = (theme) => {
    setThemeCommanders(null) // selection changed — stale results, force a fresh fetch
    setSelectedThemeSlugs(prev => (prev.includes(theme.slug) ? prev.filter(s => s !== theme.slug) : [...prev, theme.slug]))
  }

  // Every selected theme's commanders merged into one list, ranked by how many of the themes a
  // commander matches, then by deck count.
  const showThemeCommanders = async () => {
    go('themeResults')
    setThemeCommandersLoading(true)
    setThemeCommanders(null)
    try {
      const results = await Promise.all(selectedThemeSlugs.map(slug =>
        fetch(`/.netlify/functions/get-theme-commanders?theme=${encodeURIComponent(slug)}`)
          .then(res => (res.ok ? res.json() : { commanders: [] }))
          .then(data => ({ slug, commanders: data.commanders || [] }))
          .catch(() => ({ slug, commanders: [] }))
      ))
      const byName = new Map()
      for (const { slug, commanders } of results) {
        const themeName = themes.find(t => t.slug === slug)?.name || slug
        for (const c of commanders) {
          const existing = byName.get(c.name)
          if (existing) {
            existing.themeNames.push(themeName)
            existing.numDecks = Math.max(existing.numDecks, c.numDecks)
          } else byName.set(c.name, { name: c.name, numDecks: c.numDecks, themeNames: [themeName] })
        }
      }
      setThemeCommanders([...byName.values()].sort((a, b) => b.themeNames.length - a.themeNames.length || b.numDecks - a.numDecks))
    } finally {
      setThemeCommandersLoading(false)
    }
  }

  const suggest = async () => {
    setLoading(true)
    setError('')
    try {
      // The collection goes along: commanders the player owns first, built from cards they have.
      const collection = loadCollection()
      setLoadingNote(collection ? 'Lese deine Sammlung …' : '')
      const owned = collection ? await ownedCommanders(collection) : []
      setLoadingNote('')
      const response = await aiFetch('/.netlify/functions/suggest-commanders', {
        method: 'POST',
        body: JSON.stringify({
          ownedCommanders: owned,
          collectionNames: collection ? getAvailableCardNames(collection).slice(0, 2000) : [],
          colors: preferences.colors,
          idea: preferences.idea.trim(),
          // Older Claude bridges still expect this field — the idea fills it.
          playStyle: preferences.idea.trim() || 'offen',
          budget: preferences.budget,
          powerLevel: preferences.powerLevel
        })
      })
      if (response.ok) {
        setResult(await response.json())
        go('results')
      } else setError(await readApiError(response))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setLoading(false)
    }
  }

  // Building by hand: straight into the empty editor with this commander — no AI involved.
  const buildByHand = (commander) => navigate('/edit-deck', { state: { commander, cards: [] } })
  const buildWith = (commander) => {
    sessionStorage.setItem('selectedCommander', commander)
    navigate('/strategy', { state: { commander } })
  }

  const back = (target, label) => (
    <button type="button" className="back-link" onClick={() => (target === 'start' ? navigate('/select-commander') : go(target))}><Icon name="arrow" size={17} />{label}</button>
  )

  if (step === 'chat') {
    return (
      <div className="page">
        {back('start', 'Andere Wege')}
        <ChatBuilderPage initialCommander={location.state?.chatCommander} initialMessage={location.state?.chatAutoMessage} initialBuildSpec={location.state?.chatBuildSpec} playerPlan={location.state?.playerPlan} />
      </div>
    )
  }

  if (step === 'questionnaire' || (step === 'results' && !result)) {
    const empty = !preferences.colors.length && !preferences.idea.trim()
    const toggleColor = (color) => change({ colors: preferences.colors.includes(color) ? preferences.colors.filter(c => c !== color) : [...preferences.colors, color] })
    return (
      <div className="page build max-w-3xl mx-auto">
        {back('start', 'Andere Wege')}
        <h1>Was möchtest du spielen?</h1>
        <section className="setting">
          <h2><label htmlFor="wish">In deinen Worten</label></h2>
          <p>Mechanik, Kreaturentyp, Lieblingskarte oder das Gefühl am Tisch. Je genauer, desto besser passt der Commander.</p>
          <textarea
            id="wish"
            value={preferences.idea}
            onChange={(event) => change({ idea: event.target.value })}
            placeholder="z. B. Ich will viele kleine Kreaturen opfern und jedes Mal Leben abziehen, gern mit Vampiren, ohne unendliche Combos."
            rows={4}
            maxLength={1500}
            className="text-input"
          />
        </section>
        <section className="setting" role="group" aria-label="Farben">
          <h2>Farben</h2>
          <p>{preferences.colors.length ? preferences.colors.map(color => (color === 'C' ? 'Farblos' : COLOR_NAMES[color])).join(', ') : 'Ohne Auswahl sind alle Farben offen.'}</p>
          <div className="filter"><div className="stones">
            {COLORS.map(color => <StoneButton key={color} color={color} pressed={preferences.colors.includes(color)} onClick={() => toggleColor(color)} />)}
            <button type="button" className="toggle" aria-pressed={preferences.colors.includes('C')} onClick={() => toggleColor('C')}>Farblos</button>
          </div></div>
        </section>
        <section className="setting">
          <h2><label htmlFor="budget">Budget für das ganze Deck</label></h2>
          <div className="budget">
            <input id="budget" type="range" min="50" max="1000" step="10" value={preferences.budget} onChange={(event) => change({ budget: Number(event.target.value) })} />
            <output htmlFor="budget">{formatNumber(preferences.budget)} €</output>
          </div>
        </section>
        <fieldset className="setting">
          <legend>Power-Level</legend>
          {POWER_LEVELS.map(([level, hint]) => (
            <label key={level} className="choice">
              <input type="radio" name="power" checked={preferences.powerLevel === level} onChange={() => change({ powerLevel: level })} />
              <span><strong>{level}</strong> {hint}</span>
            </label>
          ))}
        </fieldset>
        <div className="acts">
          <button type="button" className="btn-primary" onClick={suggest} disabled={empty || loading}>{loading ? (loadingNote || 'Suche passende Commander …') : 'Commander vorschlagen'}</button>
        </div>
        {empty && <p className="build-hint">Beschreib deine Idee oder wähle mindestens eine Farbe.</p>}
        {error && <p role="alert" className="job-error">{error}</p>}
        <ChatWidget contextNote={buildCommanderSearchContextNote(preferences)} />
      </div>
    )
  }

  if (step === 'results') {
    return (
      <div className="page build max-w-5xl mx-auto">
        {back('questionnaire', 'Wünsche ändern')}
        <h1>{result.suggestions?.length ? 'Diese Commander passen' : 'Das kam zurück'}</h1>
        {result.intro && <p className="build-intro">{result.intro}</p>}
        {result.suggestions?.length > 0 && (
          <div className="suggestions">
            {result.suggestions.map(card => (
              <div key={card.name}>
                <CardTile card={card} />
                {card.owned && <p>In deiner Sammlung</p>}
                <button type="button" onClick={() => buildWith(card.name)} className="btn-secondary" aria-label={`Deck mit ${card.name} bauen`}>Damit bauen</button>
              </div>
            ))}
          </div>
        )}
        <ChatWidget contextNote={buildCommanderSearchContextNote(preferences)} />
      </div>
    )
  }

  if (step === 'themeResults' && selectedThemeSlugs.length > 0) {
    const names = selectedThemeSlugs.map(slug => themes.find(t => t.slug === slug)?.name || slug)
    return (
      <div className="page build max-w-3xl mx-auto">
        {back('theme', 'Andere Themen')}
        <h1>Beliebt für {names.join(' und ')}</h1>
        {themeCommandersLoading ? <p className="build-intro" role="status">Lade Commander …</p>
          : !themeCommanders?.length ? <p className="build-intro">Dafür liefert EDHREC gerade keine Commander. Versuch ein anderes Thema.</p>
            : (
              <ul className="way-list">
                {themeCommanders.map(c => (
                  <Way key={c.name} title={c.name} onClick={() => buildWith(c.name)}>
                    {formatNumber(c.numDecks)} Decks{names.length > 1 && `, passt zu ${c.themeNames.join(' und ')}`}
                  </Way>
                ))}
              </ul>
            )}
      </div>
    )
  }

  if (step === 'theme' || step === 'themeResults') {
    return (
      <div className="page build max-w-4xl mx-auto">
        {back('start', 'Andere Wege')}
        <h1>Welches Thema reizt dich?</h1>
        <p className="build-intro">Wähle eins oder mehrere. Die Zahl zeigt, wie viele Decks auf EDHREC damit gespielt werden.</p>
        <label className="field">
          <Icon name="search" size={18} />
          <span className="sr-only">Thema suchen</span>
          <input type="search" value={themeFilter} onChange={(event) => setThemeFilter(event.target.value)} placeholder="Thema suchen, z. B. Tokens" />
        </label>
        {themesLoading ? <p className="build-intro" role="status">Lade Themen …</p>
          : filteredThemes.length === 0 ? <p className="build-intro">{themes.length ? `Kein Thema heißt wie „${themeFilter.trim()}“.` : 'EDHREC antwortet gerade nicht. Versuch es in ein paar Minuten noch einmal.'}</p>
            : (
              <div className="toggles themes">
                {filteredThemes.map(theme => (
                  <button key={theme.slug} type="button" className="toggle" aria-pressed={selectedThemeSlugs.includes(theme.slug)} onClick={() => toggleTheme(theme)}>
                    {theme.name}<span>{formatNumber(theme.numDecks)}</span>
                  </button>
                ))}
              </div>
            )}
        <div className="build-foot">
          <button type="button" onClick={showThemeCommanders} disabled={!selectedThemeSlugs.length} className="btn-primary">
            {selectedThemeSlugs.length > 1 ? `Commander für ${selectedThemeSlugs.length} Themen zeigen` : 'Commander zeigen'}
          </button>
        </div>
      </div>
    )
  }

  return <div className="page build max-w-6xl mx-auto"><Start onBuild={buildWith} onManual={buildByHand} go={go} /></div>
}
