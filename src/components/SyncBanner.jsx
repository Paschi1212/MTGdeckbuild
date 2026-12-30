import { useEffect, useState } from 'react'
import { subscribeSync, getSyncState, reloadFromCloud, keepLocalVersion } from '../lib/cloudSync'

const deviceText = (device) => (device ? `deinem ${device}` : 'einem anderen Gerät')
const timeText = (iso) => (iso
  ? ` (${new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})`
  : '')

// Two devices (PC + tablet): shown when the other one saved something since this page
// loaded (stale) — or when this page's own save was refused because of that (conflict).
// See lib/cloudSync.js.
export default function SyncBanner() {
  const [state, setState] = useState(getSyncState)
  const [busy, setBusy] = useState(false)
  useEffect(() => subscribeSync(() => setState(getSyncState())), [])

  const { stale, conflict } = state
  if (!stale && !conflict) return null

  const reload = () => { setBusy(true); reloadFromCloud() }
  const keepMine = async () => {
    setBusy(true)
    await keepLocalVersion()
    setBusy(false)
  }

  return (
    <div
      role="alert"
      className="sync-banner notice"
    >
      <div>
        {conflict ? (
          <>
            <strong>Deine letzte Änderung hier ist noch nicht gespeichert:</strong> Auf {deviceText(conflict.device)} wurde
            inzwischen etwas geändert{timeText(conflict.updatedAt)}. Welcher Stand soll gelten?
          </>
        ) : (
          <>
            Auf {deviceText(stale.device)} wurde etwas geändert{timeText(stale.updatedAt)}. Lade neu, bevor du hier weiterarbeitest.
          </>
        )}
      </div>
      <div className="acts">
        <button onClick={reload} disabled={busy} className="btn-primary">
          {conflict ? `Stand von ${conflict.device || 'dort'} laden` : 'Neu laden'}
        </button>
        {conflict && (
          <button
            onClick={keepMine}
            disabled={busy}
            className="btn-secondary"
            title={`Speichert den Stand dieses Geräts. Die Änderung auf ${deviceText(conflict.device)} geht dabei verloren.`}
          >
            Meinen Stand behalten
          </button>
        )}
      </div>
    </div>
  )
}
