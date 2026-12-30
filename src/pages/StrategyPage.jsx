import { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import CardSearch from '../components/editor/CardSearch'
import { useCommanderColors, ColorPips, colorIdentityLabel } from '../components/CommanderColors'
import { loadCommanderCard } from '../lib/table/decks'
import { loadCollection, getAvailableQuantities } from '../lib/collection'
import CardImage from '../components/CardImage'
import Icon from '../components/Icon'
import Segmented from '../components/Segmented'
import { formatNumber } from '../lib/format'
import { POWER_LEVELS } from '../lib/powerLevels'

const BUDGETS = [[null, 'Kein Limit'], [50, '50 €'], [100, '100 €'], [250, '250 €'], [500, '500 €']]
const MAX_THEMES = 2

function Part({ title, hint, children }) {
  return (
    <section className="page-part">
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
      {children}
    </section>
  )
}

function PickedCards({ names, onRemove }) {
  if (!names.length) return null
  return (
    <ul className="chips">
      {names.map(name => (
        <li key={name}><button type="button" className="chip" onClick={() => onRemove(name)} aria-label={`${name} entfernen`}>{name}<Icon name="close" size={15} /></button></li>
      ))}
    </ul>
  )
}

// The deck questionnaire: the player's idea in their own words, the cards that must (not) be
// in it, and the frame. Must-have and excluded cards are enforced by the build itself; the
// idea goes to it word for word and becomes the deck's binding game plan.
export default function StrategyPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const commander = location.state?.commander || sessionStorage.getItem('selectedCommander')

  const [idea, setIdea] = useState('')
  const [mustInclude, setMustInclude] = useState([])
  const [exclude, setExclude] = useState([])
  const [themes, setThemes] = useState([])
  const [powerLevel, setPowerLevel] = useState('Semi-Casual')
  const [budget, setBudget] = useState(null)
  const [customBudget, setCustomBudget] = useState('')

  const [commanderCard, setCommanderCard] = useState(null)
  const { colors } = useCommanderColors(commander)
  const [collection] = useState(loadCollection)
  const availableQuantities = useMemo(() => getAvailableQuantities(collection), [collection])

  // The commander's real EDHREC data: its themes (with deck counts) and high-synergy cards.
  const [edhrec, setEdhrec] = useState(null) // null = loading, false = none
  useEffect(() => {
    if (!commander) return
    loadCommanderCard(commander).then(setCommanderCard)
    fetch(`/.netlify/functions/get-commander-data?commander=${encodeURIComponent(commander)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => setEdhrec(data || false))
      .catch(() => setEdhrec(false))
  }, [commander])

  const chosen = useMemo(() => new Set([...mustInclude, ...exclude]), [mustInclude, exclude])
  const synergyCards = (edhrec?.recommendations?.highSynergyCards || []).filter(card => !chosen.has(card.name) && card.name !== commander).slice(0, 12)

  const addTo = (setter, other) => (name) => {
    other(prev => prev.filter(n => n !== name))
    setter(prev => (prev.includes(name) ? prev : [...prev, name]))
  }
  const addMust = addTo(setMustInclude, setExclude)
  const addExclude = addTo(setExclude, setMustInclude)
  const toggleTheme = (theme) => setThemes(prev => (prev.some(t => t.slug === theme.slug)
    ? prev.filter(t => t.slug !== theme.slug)
    : prev.length >= MAX_THEMES ? prev : [...prev, { slug: theme.slug, name: theme.name }]))

  const effectiveBudget = customBudget ? Math.max(0, Number(customBudget)) || null : budget

  // The plan as it is kept with the deck (binding for later analyses).
  const playerPlan = [
    idea.trim() && `Idee: ${idea.trim()}`,
    `Spielstärke: ${powerLevel}`,
    themes.length && `EDHREC-Thema: ${themes.map(t => t.name).join(' + ')}`,
    mustInclude.length && `Pflichtkarten: ${mustInclude.join(', ')}`,
    exclude.length && `Nicht ins Deck: ${exclude.join(', ')}`
  ].filter(Boolean).join('\n')

  const buildWithAi = () => {
    const message = [
      `Baue mir ein komplettes Deck für ${commander}.`,
      idea.trim() && `Meine Idee: ${idea.trim()}`,
      mustInclude.length && `Diese Karten müssen rein: ${mustInclude.join(', ')}.`,
      exclude.length && `Diese Karten nicht verwenden: ${exclude.join(', ')}.`,
      themes.length && `EDHREC-Thema: ${themes.map(t => t.name).join(' + ')}.`,
      `Spielstärke: ${powerLevel}.`,
      effectiveBudget && `Zukaufsbudget: max. ca. €${effectiveBudget} für alle Karten zusammen, die ich noch nicht besitze (Basisländer ausgenommen).`
    ].filter(Boolean).join('\n')
    navigate('/select-commander', {
      state: {
        activeTab: 'chat',
        chatCommander: commander,
        chatAutoMessage: message,
        chatBuildSpec: { idea: idea.trim(), mustInclude, exclude, themes, powerLevel, budget: effectiveBudget },
        playerPlan
      }
    })
  }

  const buildByHand = () => navigate('/edit-deck', {
    state: {
      commander,
      cards: mustInclude.map(name => ({ name, count: 1, price: 0 })),
      strategyNote: playerPlan,
      playerPlan,
      powerLevel
    }
  })

  if (!commander) {
    return (
      <div className="page empty">
        <p>Such dir zuerst einen Commander aus.</p>
        <button type="button" onClick={() => navigate('/select-commander')} className="btn-primary">Commander auswählen</button>
      </div>
    )
  }

  const searchProps = {
    collection,
    availableQuantities,
    existingNames: chosen,
    commanderName: commanderCard?.name || commander
  }

  return (
    <div className="page is-text">
      <button type="button" className="back-link" onClick={() => navigate('/select-commander')}><Icon name="arrow" size={17} />Anderer Commander</button>
      <header className="led-by">
        {commanderCard?.image && <CardImage name={commanderCard.name} src={commanderCard.image} alt="" />}
        <div>
          <h1>{commanderCard?.name || commander}</h1>
          {colors && <p><ColorPips colors={colors} size={18} /> {colorIdentityLabel(colors)}</p>}
          <p>Alles hier ist freiwillig. Je mehr du sagst, desto mehr wird es dein Deck.</p>
        </div>
      </header>

      <Part title="Was soll das Deck tun?" hint="In deinen Worten: Plan, Lieblingskarten, was dich reizt, was du nicht willst. Daraus wird der Spielplan deines Decks.">
        <textarea
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="z. B. Olivia soll jede Runde einen großen Vampir aus dem Friedhof zurückholen. Karten abwerfen als Motor, keine endlosen Combos, gern viele fliegende Vampire."
          rows={5}
          maxLength={3000}
          aria-label="Deine Idee"
          className="text-input"
        />
      </Part>

      <Part title="Diese Karten müssen rein" hint="Der Rest wird um sie herum gebaut. Es gehen nur Karten in den Farben des Commanders.">
        <div className="flex"><CardSearch {...searchProps} onAddOwned={(row) => addMust(row.name)} onAddByName={addMust} /></div>
        <PickedCards names={mustInclude} onRemove={(name) => setMustInclude(prev => prev.filter(n => n !== name))} />
        {synergyCards.length > 0 && (
          <>
            <h3 className="setup-label">Spielen andere besonders oft mit {commanderCard?.name || commander} (EDHREC)</h3>
            <div className="toggles">
              {synergyCards.map(card => (
                <button key={card.name} type="button" onClick={() => addMust(card.name)} className="toggle is-small"><Icon name="plus" size={15} />{card.name}</button>
              ))}
            </div>
          </>
        )}
      </Part>

      <Part title="Diese Karten nicht" hint="Werden nie vorgeschlagen, auch nicht als günstiger Ersatz.">
        <div className="flex"><CardSearch {...searchProps} onAddOwned={(row) => addExclude(row.name)} onAddByName={addExclude} /></div>
        <PickedCards names={exclude} onRemove={(name) => setExclude(prev => prev.filter(n => n !== name))} />
      </Part>

      <Part title="Rahmen">
        <div className="setup-stack">
          <div>
            <span className="setup-label">Spielstärke</span>
            <Segmented label="Spielstärke" value={powerLevel} options={POWER_LEVELS.map(([level, hint]) => [level, level, hint])} onChange={setPowerLevel} />
            <p className="setup-hint">{POWER_LEVELS.find(([level]) => level === powerLevel)?.[1]}</p>
          </div>
          <div>
            <span className="setup-label">Budget für alle Karten, die du noch nicht hast</span>
            <div className="setting-row">
              <Segmented label="Budget" value={customBudget ? 'own' : budget} options={BUDGETS} onChange={(value) => { setBudget(value); setCustomBudget('') }} />
              <input type="number" min="1" value={customBudget} onChange={(e) => setCustomBudget(e.target.value)} placeholder="anderer Betrag" aria-label="Eigenes Budget in Euro" className="text-input is-short" />
            </div>
          </div>
          <div>
            <span className="setup-label">Thema, bis zu {MAX_THEMES}</span>
            {edhrec === null ? (
              <p className="setup-hint">Lade Themen …</p>
            ) : !edhrec?.themes?.length ? (
              <p className="setup-hint">Für diesen Commander hat EDHREC keine Themen.</p>
            ) : (
              <div className="toggles">
                {edhrec.themes.map(theme => {
                  const on = themes.some(t => t.slug === theme.slug)
                  return (
                    <button key={theme.slug} type="button" onClick={() => toggleTheme(theme)} aria-pressed={on} disabled={!on && themes.length >= MAX_THEMES} className="toggle is-small" title={`${formatNumber(theme.count)} Decks auf EDHREC`}>{theme.name}</button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </Part>

      <div className="acts page-end">
        <button type="button" onClick={buildWithAi} className="btn-primary">Deck bauen lassen</button>
        <button type="button" onClick={buildByHand} className="btn-secondary" title="Öffnet den Editor mit deinen Pflichtkarten">Selbst zusammenstellen</button>
      </div>
    </div>
  )
}
