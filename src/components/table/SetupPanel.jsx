import Icon from '../Icon'

/**
 * Before the game, in place of your still empty battlefield: keep the opening hand (right below)
 * or take a mulligan, and settle who starts (`children`).
 */
export default function SetupPanel({ kept, mulligans = 0, onKeep, onUndoKeep, onMulligan, name, children }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col lg:flex-row lg:items-center lg:justify-center gap-x-12 gap-y-4 px-4 py-3">
      <div className="max-w-md">
        <h2 className="text-xl font-bold m-0 mb-1">{name ? `Starthand von ${name}` : 'Deine Starthand'}{mulligans ? ` nach ${mulligans === 1 ? 'einem Mulligan' : `${mulligans} Mulligans`}` : ''}</h2>
        {kept ? (
          <p className="m-0 text-sm flex flex-wrap items-center gap-x-3 gap-y-1" style={{ color: 'var(--color-text-secondary)' }}>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--color-text)' }}><Icon name="check" size={16} />Behalten</span>
            {mulligans > 1 && <span>Lege noch {mulligans - 1 === 1 ? 'eine Karte' : `${mulligans - 1} Karten`} unter die Bibliothek: Karte anklicken, „Unter die Bibliothek“.</span>}
            <button type="button" onClick={onUndoKeep} className="underline min-h-[32px]">Doch nicht behalten</button>
          </p>
        ) : (
          <>
            <p className="m-0 mb-3 text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
              Der erste Mulligan ist frei. Ab dem zweiten legst du für jeden weiteren eine Karte unter die Bibliothek.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onKeep} className="btn-primary text-sm px-6 min-h-[44px]">Behalten</button>
              <button type="button" onClick={onMulligan} className="btn-secondary text-sm px-5 min-h-[44px]">Mulligan</button>
            </div>
          </>
        )}
      </div>
      {children && <div className="w-full lg:max-w-md">{children}</div>}
    </div>
  )
}
