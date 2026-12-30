import PlayerPanel from './PlayerPanel'
import { useDialog } from '../../hooks/useDialog'

/** Everything about one player (life ±5, counters, commander damage …) as a window over the table. */
export default function PlayerDetails({ onClose, ...panel }) {
  const box = useDialog(onClose)
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{ background: 'rgba(8,8,10,0.8)' }} onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={`Details zu ${panel.seat.name}`} tabIndex={-1} className="w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <PlayerPanel {...panel} />
        <button type="button" onClick={onClose} className="btn-secondary w-full mt-2 min-h-[44px]">Schließen</button>
      </div>
    </div>
  )
}
