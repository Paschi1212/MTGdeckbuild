import { useId, useRef, useState } from 'react'
import Icon from '../Icon'
import { useCollectionFile } from '../../hooks/useCollectionFile'

/** Button and drop area for the ManaBox export, with everything that can go wrong. */
export default function CollectionDrop({ onSaved, primary = false, label = 'ManaBox-CSV wählen' }) {
  const id = useId()
  const input = useRef(null)
  const [over, setOver] = useState(false)
  const { busy, error, held, read, confirm, cancel } = useCollectionFile(onSaved)
  return (
    <div
      className={`csv-drop ${over ? 'is-over' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false) }}
      onDrop={(event) => { event.preventDefault(); setOver(false); if (!busy) read(event.dataTransfer.files[0]) }}
    >
      <input ref={input} id={id} type="file" accept=".csv" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { read(event.target.files[0]); event.target.value = '' }} />
      {held ? (
        <div role="alert" className="csv-held">
          <p>Diese Datei enthält {held.cards}, deine Sammlung {held.before}. Sie ersetzt die ganze Sammlung, auch die Decks darin.</p>
          <div className="pair">
            <button type="button" className="btn-secondary" onClick={cancel}>Abbrechen</button>
            <button type="button" className="btn-secondary" onClick={confirm}>Ersetzen</button>
          </div>
        </div>
      ) : (
        <button type="button" className={`${primary ? 'btn-primary' : 'btn-secondary'} csv-button`} disabled={busy} onClick={() => input.current.click()}>
          <Icon name="upload" size={18} className="icon-up" />{busy ? 'Lese die Datei …' : over ? 'Hier loslassen' : label}
        </button>
      )}
      {error && <p role="alert" className="job-error">{error}</p>}
    </div>
  )
}
