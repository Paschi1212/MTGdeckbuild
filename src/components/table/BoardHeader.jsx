import ManaCost from '../ManaCost'
import Icon from '../Icon'
import { artCrop } from '../../lib/table/decks'
import { PLAYER_COUNTERS, COMMANDER_DAMAGE_LETHAL, lethalReason } from '../../lib/table/game'

// The strip on top of every board: who sits there (commander art), life with quick ±, the
// counters and commander damage that matter right now. Everything else: "Details".
// Always dark (art behind it), so the white text reads in both color schemes.

function LifeButton({ label, onClick, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="life-step w-8 h-8 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 flex items-center justify-center font-bold text-base flex-shrink-0"
      style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.18)' }}
    >
      {label}
    </button>
  )
}

// Commander tax (rule 903.8): {2} more for each earlier cast from the command zone. Counts up by
// itself when the commander is cast from there; − / + for everything else (e.g. cast another way).
function TaxCounter({ tax, name, onChange }) {
  const step = { width: 28, height: 28, lineHeight: '26px', background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.22)', borderRadius: 4, color: '#fff', fontWeight: 700 }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" title="Commander-Steuer: zählt beim Wirken aus der Commandzone von selbst +2">
      <button type="button" onClick={() => onChange(-2)} disabled={tax <= 0} style={{ ...step, opacity: tax <= 0 ? 0.35 : 1 }} aria-label={`${name}: Commander-Steuer −2`}>−</button>
      <span className="font-semibold tabular-nums" style={{ color: tax > 0 ? '#f2cc60' : 'rgba(255,255,255,0.78)' }}>Steuer +{tax}</span>
      <button type="button" onClick={() => onChange(2)} style={step} aria-label={`${name}: Commander-Steuer +2`}>+</button>
    </span>
  )
}

export default function BoardHeader({ seat, seats, player, isMe, isMonarch, online, dispatch, onDetails, dense = false }) {
  if (!player) return null
  const deck = seat.deck || {}
  const art = artCrop(deck.commanderImage)
  const lethal = lethalReason(player)
  const counters = PLAYER_COUNTERS.filter(counter => (player.counters[counter.key] || 0) > 0)
  const damage = Object.entries(player.commanderDamage).filter(([, value]) => value > 0)
  const nameOf = (playerId) => seats.find(s => s.playerId === playerId)?.deck?.commander?.split(',')[0] || seats.find(s => s.playerId === playerId)?.name || '?'
  const life = (delta) => dispatch('life', { target: seat.playerId, delta })

  return (
    <div className="relative flex items-center gap-2 px-3 py-1.5 overflow-hidden flex-shrink-0" style={{ background: '#1d1f24', color: '#fff', opacity: player.out ? 0.6 : 1 }}>
      {art && <img src={art} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ opacity: 0.38, objectPosition: 'center 30%' }} />}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(20,21,25,0.92) 0%, rgba(20,21,25,0.55) 100%)' }} />

      <div className="relative min-w-0 flex-1">
        <div className="flex items-center gap-1.5 font-bold leading-tight">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: online ? '#3fb950' : 'rgba(255,255,255,0.35)' }} title={online ? 'online' : 'nicht verbunden'} />
          <span className="truncate">{seat.name}{isMe && <span className="font-normal" style={{ color: 'rgba(255,255,255,0.7)' }}> (du)</span>}</span>
          {!dense && deck.colorIdentity?.length > 0 && <ManaCost cost={deck.colorIdentity.map(c => `{${c}}`).join('')} size={13} />}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.78)' }}>
          <span className="truncate max-w-[14rem]">{deck.commander || 'ohne Commander'}</span>
          {(isMe || player.tax > 0) && <TaxCounter tax={player.tax} name={seat.name} onChange={(delta) => dispatch('tax', { target: seat.playerId, delta })} />}
          {counters.map(counter => (
            <span key={counter.key} style={{ color: counter.lethal && player.counters[counter.key] >= counter.lethal ? '#ff7b72' : '#fff' }}>
              {counter.label} {player.counters[counter.key]}
            </span>
          ))}
          {damage.map(([source, value]) => (
            <span key={source} style={{ color: value >= COMMANDER_DAMAGE_LETHAL ? '#ff7b72' : '#fff' }} className="inline-flex items-center gap-1" title={`Commander-Schaden von ${nameOf(source)}`}><Icon name="swords" size={12} />{nameOf(source)} {value}</span>
          ))}
          {lethal && !player.out && <span style={{ color: '#ff7b72', fontWeight: 700 }}>{lethal}!</span>}
          {player.out && <span style={{ fontWeight: 700 }}>ausgeschieden</span>}
        </div>
      </div>

      <div className="relative flex items-center gap-1.5 flex-shrink-0">
        <LifeButton label="−" onClick={() => life(-1)} title={`${seat.name}: 1 Leben weniger`} />
        <span className="w-11 text-center text-2xl leading-none font-bold tabular-nums" style={{ color: player.life <= 0 ? '#ff7b72' : '#fff' }} title="Leben">{player.life}</span>
        <LifeButton label="+" onClick={() => life(1)} title={`${seat.name}: 1 Leben mehr`} />
        <button
          type="button"
          onClick={() => dispatch('monarch', { target: isMonarch ? null : seat.playerId })}
          className={`life-step w-8 h-8 items-center justify-center ${dense && !isMonarch ? 'hidden' : 'flex'}`}
          style={{ color: isMonarch ? '#f2cc60' : 'rgba(255,255,255,0.6)', borderRadius: 'var(--radius-sm)' }}
          aria-label={isMonarch ? `${seat.name} ist Monarch` : `${seat.name} zum Monarchen machen`}
          title={isMonarch ? 'Monarch – antippen zum Entfernen' : 'Zum Monarchen machen'}
          aria-pressed={isMonarch}
        >
          <Icon name="crown" size={18} />
        </button>
        <button
          type="button"
          onClick={onDetails}
          className="life-step w-8 h-8 flex items-center justify-center"
          style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.18)' }}
          title="Details: Leben ±5, Zähler, Commander-Schaden, Steuer"
          aria-label={`Details zu ${seat.name}`}
        >
          <Icon name="more" size={18} />
        </button>
      </div>
    </div>
  )
}
