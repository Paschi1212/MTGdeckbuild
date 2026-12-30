import FileDrop from '../FileDrop'
import { useCollectionFile } from '../../hooks/useCollectionFile'

/** Button and drop area for the ManaBox export, with everything that can go wrong. */
export default function CollectionDrop({ onSaved, primary = false, area = false, label = 'ManaBox-CSV wählen' }) {
  const { busy, error, held, read, confirm, cancel } = useCollectionFile(onSaved)
  return (
    <>
      <FileDrop onFile={read} busy={busy} primary={primary} area={area} label={label}>
        {held && (
          <div role="alert" className="csv-held">
            <p>Diese Datei enthält {held.cards}, deine Sammlung {held.before}. Sie ersetzt die ganze Sammlung, auch die Decks darin.</p>
            <div className="pair">
              <button type="button" className="btn-secondary" onClick={cancel}>Abbrechen</button>
              <button type="button" className="btn-secondary" onClick={confirm}>Ersetzen</button>
            </div>
          </div>
        )}
      </FileDrop>
      {error && <p role="alert" className="job-error">{error}</p>}
    </>
  )
}
