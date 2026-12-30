import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { rememberHosting } from '../../lib/table/lobby'
import { randomId } from '../../lib/table/realtime'
import { MODES, SPECIALS } from '../../lib/draft/packs'
import Segmented from '../Segmented'

const PLAYER_CHOICES = [2, 3, 4, 5, 6, 7, 8]
const TYPE_LABEL = { expansion: 'Edition', core: 'Grundset', masters: 'Masters', draft_innovation: 'Draft-Set', funny: 'Un-Set' }

// "Draft öffnen" on the game-table page: mode, a set per round (any edition), players, timer.
export default function DraftSetup({ me, disabled }) {
  const navigate = useNavigate()
  const [sets, setSets] = useState(null)
  const [error, setError] = useState(null)
  const [mode, setMode] = useState('normal')
  const [rounds, setRounds] = useState(['', '', ''])
  const [sameForAll, setSameForAll] = useState(true)
  const [maxPlayers, setMaxPlayers] = useState(8)
  const [timer, setTimer] = useState(true)
  // Fill free seats with bots up to this many (0 = no bots).
  const [botsTo, setBotsTo] = useState(0)
  // Borderless, showcase, extended art, full art — and the odd serialized card.
  const [specials, setSpecials] = useState('off')
  const [isPrivate, setIsPrivate] = useState(false)
  const [name, setName] = useState(`Draft von ${me.name}`)

  useEffect(() => {
    fetch('/.netlify/functions/draft-data?sets=1')
      .then(response => (response.ok ? response.json() : Promise.reject(new Error('Sets nicht verfügbar'))))
      .then(data => {
        setSets(data.sets)
        const latest = data.sets.find(set => set.type === 'expansion')?.code || data.sets[0]?.code || ''
        setRounds([latest, latest, latest])
      })
      .catch(err => setError(err.message))
  }, [])

  const setName_ = (code) => sets?.find(set => set.code === code)?.name || code.toUpperCase()
  const grouped = useMemo(() => {
    const groups = {}
    for (const set of sets || []) (groups[set.released.slice(0, 4)] ||= []).push(set)
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
  }, [sets])

  const chooseRound = (index, code) => setRounds(prev => (sameForAll ? [code, code, code] : prev.map((c, i) => (i === index ? code : c))))

  const create = (event) => {
    event.preventDefault()
    if (!rounds.every(Boolean)) return
    const draftId = randomId()
    rememberHosting(draftId, {
      kind: 'draft',
      name: name.trim() || `Draft von ${me.name}`,
      maxPlayers,
      private: isPrivate,
      createdAt: Date.now(),
      mode,
      sets: rounds,
      setNames: rounds.map(setName_),
      setIcons: rounds.map(code => sets?.find(set => set.code === code)?.icon || null),
      timer,
      botsTo,
      specials
    })
    navigate(`/draft/${draftId}`)
  }

  const select = (index) => (
    <select
      value={rounds[index]}
      onChange={(e) => chooseRound(index, e.target.value)}
      className="text-input"
      aria-label={sameForAll ? 'Set für alle Runden' : `Set für Booster ${index + 1}`}
    >
      {grouped.map(([year, list]) => (
        <optgroup key={year} label={year}>
          {list.map(set => <option key={set.code} value={set.code}>{set.name} ({set.code.toUpperCase()}) · {TYPE_LABEL[set.type] || set.type}</option>)}
        </optgroup>
      ))}
    </select>
  )

  return (
    <form onSubmit={create} className="setup-form">
      <h3>Draft öffnen</h3>
      <div>
        <Segmented label="Art des Drafts" value={mode} options={Object.entries(MODES).map(([key, info]) => [key, key === 'normal' ? 'Normal' : info.label])} onChange={setMode} />
        <p className="setup-hint">
          {mode === 'commander'
            ? 'Wie Commander Legends: 20 Karten je Booster mit zwei Legenden, zwei Karten pro Pick. Das Deck hat mindestens 60 Karten mit Commander und 40 Leben.'
            : '15 Karten je Booster, eine Karte pro Pick. Das Deck hat mindestens 40 Karten und 20 Leben.'}
        </p>
      </div>

      <div>
        <span className="setup-label">{sameForAll ? 'Edition für alle drei Booster' : 'Edition je Booster'}</span>
        {error && <p className="job-error" role="alert">{error}</p>}
        {!sets && !error && <p className="setup-hint">Lade Editionen …</p>}
        {sets && (sameForAll ? select(0) : <div className="setup-stack">{[0, 1, 2].map(index => <div key={index}>{select(index)}</div>)}</div>)}
        <label className="check">
          <input type="checkbox" checked={sameForAll} onChange={(e) => { setSameForAll(e.target.checked); if (e.target.checked) setRounds([rounds[0], rounds[0], rounds[0]]) }} />
          <span>Alle Booster aus derselben Edition</span>
        </label>
      </div>

      <div>
        <span className="setup-label">Höchstens so viele Spieler</span>
        <Segmented label="Höchstens so viele Spieler" value={maxPlayers} options={PLAYER_CHOICES.map(n => [n, n])} onChange={setMaxPlayers} />
      </div>

      <button type="submit" className="btn-primary" disabled={disabled || !sets || !rounds.every(Boolean)}>Draft öffnen</button>

      <details className="plan">
        <summary>Bots, Sonderdrucke, Timer <span>{[botsTo ? `Bots bis ${botsTo}` : 'ohne Bots', timer ? 'mit Timer' : 'ohne Timer', isPrivate && 'privat'].filter(Boolean).join(', ')}</span></summary>
        <div className="setup-stack">
          <div>
            <span className="setup-label">Freie Plätze mit Bots auffüllen</span>
            <Segmented label="Freie Plätze mit Bots auffüllen" value={botsTo} options={[[0, 'Keine'], [4, 'auf 4'], [6, 'auf 6'], [8, 'auf 8']]} onChange={setBotsTo} />
            <p className="setup-hint">
              {botsTo ? `Fehlen beim Start Spieler, picken Bots bis zum ${botsTo}. Platz mit. So geht ein Draft auch allein. An den Spieltisch kommen sie nicht mit.` : 'Nur echte Spieler.'}
            </p>
          </div>
          <div>
            <span className="setup-label">Sonderdrucke in den Boostern</span>
            <Segmented label="Sonderdrucke in den Boostern" value={specials} options={Object.entries(SPECIALS).map(([key, info]) => [key, info.label])} onChange={setSpecials} />
            <p className="setup-hint">
              {SPECIALS[specials].hint}{specials !== 'off' ? ' Dieselben Karten mit anderem Bild. Die Quoten sind eigene dieser App, nicht die echter Booster.' : ''}
            </p>
          </div>
          <label className="check">
            <input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} />
            <span>Pick-Timer: {mode === 'commander' ? '80' : '60'} Sekunden für den ersten Pick, danach weniger. Läuft er ab, wird für dich gepickt.</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
            <span>Privat: nur wer den Link hat, findet den Draft</span>
          </label>
          <label>
            <span className="setup-label">Name des Drafts</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="text-input" />
          </label>
        </div>
      </details>
    </form>
  )
}
