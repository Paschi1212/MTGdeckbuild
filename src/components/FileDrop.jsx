import { useRef, useState } from 'react'
import Icon from './Icon'

/** A button that also takes a CSV file dropped on it. `children`: shown instead of the button. */
export default function FileDrop({ onFile, busy = false, primary = false, label, area = false, children }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)
  return (
    <div
      className={`csv-drop ${area ? 'csv-area' : ''} ${over ? 'is-over' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(false) }}
      onDrop={(event) => { event.preventDefault(); setOver(false); if (!busy) onFile(event.dataTransfer.files[0]) }}
    >
      <input ref={input} type="file" accept=".csv" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { onFile(event.target.files[0]); event.target.value = '' }} />
      {children || (
        <>
          <button type="button" className={`${primary ? 'btn-primary' : 'btn-secondary'} csv-button`} disabled={busy} onClick={() => input.current.click()}>
            <Icon name="upload" size={18} className="icon-up" />{busy ? 'Lese die Datei …' : over ? 'Hier loslassen' : label}
          </button>
          {area && <p>oder die Datei hierher ziehen</p>}
        </>
      )}
    </div>
  )
}
