import { useEffect, useState } from 'react'
import Icon from '../Icon'
import {
  ownKeyPair, sameKey, dealIdentities, readOwnIdentity, verifyUnveil, knownIdentities, treacheryOutcome,
  identityById, identityImage, unveilCost, isUndercover, textLines, roleCounts, ROLE_LABEL, ROLE_COLOR, MIN_PLAYERS, MAX_PLAYERS
} from '../../lib/table/treachery'

const ROLE_ORDER = ['Leader', 'Guardian', 'Assassin', 'Traitor']

function RoleBadge({ role }) {
  return (
    <span className="inline-block text-[11px] font-bold px-1.5 py-px whitespace-nowrap" style={{ background: ROLE_COLOR[role], color: '#fff', borderRadius: 3 }}>
      {ROLE_LABEL[role]}
    </span>
  )
}

/**
 * Treachery (mode 'treachery'): keys, dealing, your secret identity with "Enthüllen", who is
 * known as what, and the winner once it's decided. `me`: your seat (online); `send(type, fields)`
 * an event as you; `onShow(card)`: a card big.
 */
export default function TreacheryPanel({ state, seats, me, gameId, send, nameOf, onShow }) {
  const treachery = state.treachery
  const deal = treachery.deal
  const setup = state.phase === 'setup'
  const ids = seats.map(seat => seat.playerId)
  const counts = roleCounts(ids.length)
  const [own, setOwn] = useState(null) // { identity, key }
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [verified, setVerified] = useState({}) // player → true/false

  // Announce your public key — again if the table has a different one for you (e.g. from another
  // browser of yours): only the key kept in this browser opens your identity.
  const announced = me ? treachery.keys[me] : null
  useEffect(() => {
    if (!me || deal) return
    ownKeyPair(gameId, me)
      .then(({ publicJwk }) => { if (!sameKey(announced, publicJwk)) send('tkey', { player: me, jwk: publicJwk }) })
      .catch(err => setError(err.message))
  }, [me, gameId, deal, announced?.x]) // eslint-disable-line react-hooks/exhaustive-deps

  // Open your own sealed identity.
  useEffect(() => {
    setOwn(null)
    setVerified({})
    setError(null)
    if (!deal || !me) return
    readOwnIdentity(deal, gameId, me).then(setOwn).catch(() => setError('Deine Identität ließ sich in diesem Browser nicht öffnen (anderer Browser oder Gerät als beim Verteilen?).'))
  }, [deal, gameId, me])

  // Check every unveil against the sealed identity.
  const unveiledKey = Object.keys(treachery.unveiled).join('|')
  useEffect(() => {
    if (!deal) return
    for (const [player, unveil] of Object.entries(treachery.unveiled)) {
      if (verified[player] !== undefined) continue
      verifyUnveil(deal, player, unveil).then(ok => setVerified(prev => ({ ...prev, [player]: ok })))
    }
  }, [deal, unveiledKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving the game reveals your identity (702.TR01f).
  const iAmOut = Boolean(me && state.players[me]?.out)
  useEffect(() => {
    if (iAmOut && own && !treachery.unveiled[me] && deal?.leader?.player !== me) send('unveil', { player: me, identity: own.identity, key: own.key, reason: 'out' })
  }, [iAmOut, own]) // eslint-disable-line react-hooks/exhaustive-deps

  const deal_ = async () => {
    setBusy(true)
    setError(null)
    try {
      send('tdeal', await dealIdentities(Object.fromEntries(ids.map(id => [id, treachery.keys[id]]))))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const ownCard = own ? identityById(own.identity) : null
  const known = knownIdentities(treachery)
  const outcome = treacheryOutcome(state)
  const isLeader = deal?.leader?.player === me
  const unveiled = me && treachery.unveiled[me]
  const unveil = () => {
    if (!ownCard) return
    if (!window.confirm(`${ownCard.name} enthüllen?\n\n${unveilCost(ownCard) || ''}${isUndercover(ownCard) ? '\nUndercover: nur, wenn schon eine andere Nicht-Leader-Identität aufgedeckt ist oder ein anderer Spieler einen Leader angegriffen hat.' : ''}\n\nBezahle die Kosten am Tisch – dann für alle aufdecken.`)) return
    send('unveil', { player: me, identity: own.identity, key: own.key })
  }

  return (
    <section className="mb-3 px-4 py-3" style={{ background: 'var(--color-surface)', border: `2px solid ${ROLE_COLOR.Traitor}`, borderRadius: 'var(--radius-md)' }} aria-label="Treachery">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h3 className="text-sm font-bold m-0" style={{ color: ROLE_COLOR.Traitor }}>Treachery</h3>
        {counts && (
          <span className="text-xs flex flex-wrap gap-1.5 items-center" style={{ color: 'var(--color-text-muted)' }}>
            Im Spiel: {ROLE_ORDER.filter(role => counts[role]).map(role => <span key={role}>{counts[role]}× <RoleBadge role={role} /></span>)}
          </span>
        )}
      </div>

      {outcome && (
        <p className="text-sm font-bold m-0 mb-2 px-3 py-2" style={{ background: 'var(--color-bg)', border: '1px solid var(--gold)', borderRadius: 'var(--radius-sm)', color: 'var(--gold)' }}>{outcome.text}</p>
      )}
      {error && <p className="text-sm m-0 mb-2" style={{ color: 'var(--r)' }}>{error}</p>}

      {!deal ? (
        <div className="text-sm">
          {!counts ? (
            <p className="m-0" style={{ color: 'var(--r)' }}>Treachery braucht {MIN_PLAYERS} bis {MAX_PLAYERS} Spieler – am Tisch sind {ids.length}.</p>
          ) : (
            <>
              <p className="m-0 mb-2" style={{ color: 'var(--color-text-secondary)' }}>
                Jeder Browser legt einen eigenen Schlüssel an; nur damit lässt sich die eigene Identität öffnen. Sind alle bereit, verteilt einer die Identitäten.
              </p>
              <ul className="flex flex-wrap gap-2 m-0 mb-3 p-0 list-none">
                {ids.map(id => (
                  <li key={id} className="text-xs px-2 py-1" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', color: treachery.keys[id] ? 'var(--g)' : 'var(--color-text-muted)' }}>
                    {nameOf(id)} {treachery.keys[id] ? 'bereit' : 'verbindet …'}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={deal_} disabled={busy || !setup || ids.some(id => !treachery.keys[id])} className="btn-primary text-sm px-4 min-h-[40px]">
                {busy ? 'Verteile …' : 'Identitäten verteilen'}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-[auto_1fr] items-start">
          {me && (
            <div className="flex gap-3 items-start">
              {ownCard ? (
                <button type="button" onClick={() => onShow({ name: ownCard.name, image: identityImage(ownCard) })} title="Groß anzeigen" className="flex-shrink-0">
                  <img src={identityImage(ownCard)} alt={ownCard.name} className="block w-24" style={{ borderRadius: 6, boxShadow: 'var(--shadow-md)' }} />
                </button>
              ) : <div className="w-24 aspect-[5/7]" style={{ background: 'var(--color-bg)', borderRadius: 6 }} />}
              <div className="text-sm min-w-0 max-w-[280px]">
                <p className="m-0 text-xs" style={{ color: 'var(--color-text-muted)' }}>Deine Identität {unveiled || isLeader ? '· offen' : '· nur du siehst sie'}</p>
                {ownCard && (
                  <>
                    <p className="m-0 font-bold text-fg">{ownCard.name}</p>
                    <p className="m-0 mt-0.5"><RoleBadge role={ownCard.role} /></p>
                    <p className="m-0 mt-1 text-xs leading-snug" style={{ color: 'var(--color-text-secondary)' }}>{textLines(ownCard).filter(line => !/^Unveil\b/i.test(line)).join(' ')}</p>
                    {!unveiled && !isLeader && !outcome && unveilCost(ownCard) && (
                      <button type="button" onClick={unveil} className="btn-secondary text-xs px-3 min-h-[34px] mt-2" style={{ borderColor: ROLE_COLOR[ownCard.role] }}>
                        Enthüllen · {unveilCost(ownCard).replace(/^Unveil\s*/i, '')}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          <ul className="m-0 p-0 list-none grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {ids.map(id => {
              const card = known[id]
              return (
                <li key={id} className="flex items-center gap-2 text-sm px-2 py-1.5" style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', opacity: state.players[id]?.out ? 0.55 : 1 }}>
                  {card
                    ? <button type="button" onClick={() => onShow({ name: card.name, image: identityImage(card) })} className="flex-shrink-0"><img src={identityImage(card)} alt="" className="w-8 block" style={{ borderRadius: 3 }} /></button>
                    : <span className="w-8 h-11 flex-shrink-0 flex items-center justify-center text-xs font-bold" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 3, color: 'var(--color-text-muted)' }}>?</span>}
                  <span className="min-w-0">
                    <span className="block font-semibold text-fg truncate">{nameOf(id)}{state.players[id]?.out ? ' · raus' : ''}</span>
                    {card ? (
                      <span className="flex items-center gap-1.5 text-xs">
                        <RoleBadge role={card.role} />
                        <span className="truncate" style={{ color: 'var(--color-text-muted)' }}>{card.name}</span>
                        {treachery.unveiled[id] && verified[id] === true && <span title="Mit dem verschlüsselten Austeilen geprüft" style={{ color: 'var(--g)' }}><Icon name="check" size={15} /></span>}
                        {treachery.unveiled[id] && verified[id] === false && <span title="Passt nicht zur ausgeteilten Identität!" style={{ color: 'var(--r)' }}>falsch</span>}
                      </span>
                    ) : <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>verdeckt</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {deal && (
        <p className="text-[11px] m-0 mt-2" style={{ color: 'var(--color-text-muted)' }}>
          Verteilt von {nameOf(deal.by)}.
          {setup && me && (
            <> <button type="button" className="underline" onClick={() => window.confirm('Alle Identitäten neu verteilen? Jeder bekommt eine neue.') && send('treset', {})}>Neu verteilen</button> – geht nur vor dem Spielstart.</>
          )}
          {' '}Identitäten: Treachery-Projekt (mtgtreachery.net, Fan-Content).
        </p>
      )}
    </section>
  )
}
