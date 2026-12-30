import { useEffect, useState } from 'react'
import Icon from '../components/Icon'
import Segmented from '../components/Segmented'
import { useAiMode } from '../hooks/useAiMode'
import {
  checkBridge, setClaudeFeatureEnabled, setPreferredMode, setClaudeModel, CLAUDE_MODELS,
  setBridgeTarget, setRemoteBridgeUrl
} from '../lib/aiMode'

// ok: true · false · null (still checking) · 'info' (optional, nothing wrong)
function StatusRow({ ok, label, detail, children }) {
  const state = ok === 'info' || ok === null ? 'is-idle' : ok ? 'is-ok' : 'is-bad'
  return (
    <li className={state}>
      <Icon name={ok === null ? 'clock' : ok === 'info' ? 'more' : ok ? 'check' : 'close'} size={19} />
      <div>
        <strong>{label}</strong>
        {detail && <p>{detail}</p>}
        {children}
      </div>
    </li>
  )
}

const Code = ({ children }) => <code className="code">{children}</code>

const formatStamp = (iso) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// The PC bridge's Tailscale share, as the bridge reports it on /health.
function tailscaleRow(remote) {
  if (!remote || remote.state === 'checking') return { ok: null, detail: 'Wird geprüft …' }
  if (remote.state === 'ready') return { ok: true, detail: `Freigegeben unter ${remote.url}. Auf dem Tablet „Über Tailscale“ wählen.` }
  if (remote.state === 'not-installed' || remote.state === 'off') return { ok: 'info', detail: remote.hint }
  return { ok: false, detail: remote.hint, link: remote.link }
}

// Which AI answers on this device: status, choice, setup of the Claude bridge (src/lib/aiMode.js). Switching the feature on
// here is per device — it is what allows the site to look for the bridge at all.
export default function ClaudeModePage() {
  const { enabled, preferred, model, bridge, claudeActive, target, remoteBridge } = useAiMode()
  const [manualUrl, setManualUrl] = useState('')

  useEffect(() => {
    if (enabled) checkBridge()
  }, [enabled])

  const remote = target === 'remote'
  const bridgeDetail = !bridge.checked
    ? 'Noch nicht geprüft'
    : bridge.reachable
      ? remote
        ? `Dein PC antwortet über Tailscale (Modell: ${bridge.model || '?'})`
        : `Läuft auf diesem Computer (Modell: ${bridge.model || '?'})`
      : remote
        ? bridge.error || 'Nicht erreichbar. Ist Tailscale auf diesem Gerät eingeschaltet? Ist der PC wach und läuft dort die Claude-Brücke?'
        : 'Nicht gefunden. Starte die Claude-Brücke auf diesem PC (Doppelklick auf „Claude-Bridge-starten“). Fragt der Browser nach dem Zugriff auf lokale Geräte: zulassen.'
  const tailscale = tailscaleRow(bridge.remote)

  const saveManualUrl = (event) => {
    event.preventDefault()
    if (!/^https:\/\/\S+$/.test(manualUrl.trim())) return
    setRemoteBridgeUrl(manualUrl)
    setManualUrl('')
    checkBridge()
  }

  const modelLabel = CLAUDE_MODELS.find(option => option.id === model)?.label || ''
  return (
    <div className="page is-text">
      <h1>KI-Modus</h1>
      <p className="page-lead">
        {claudeActive
          ? <>Auf diesem Gerät antwortet <strong>Claude {modelLabel}</strong> über deinen PC.</>
          : <>Auf diesem Gerät antwortet <strong>Gemini</strong>.{enabled ? '' : ' Mit eigenem Claude-Abo kannst du stattdessen Claude nutzen: gründlicher und ohne Zeitlimit.'}</>}
      </p>

      <section className="panel" aria-labelledby="ai-status">
        <div className="panel-head">
          <h2 id="ai-status">{enabled ? 'Wer antwortet' : 'Claude nutzen'}</h2>
          {enabled && <button type="button" onClick={checkBridge} className="text-link" disabled={bridge.checking}>{bridge.checking ? 'Prüfe …' : 'Erneut prüfen'}</button>}
        </div>
        {!enabled ? (
          <>
            <p>Dafür läuft auf deinem PC ein kleines Programm, die Claude-Brücke. Schalte Claude hier frei, dann sucht die Seite danach.</p>
            <div className="acts"><button type="button" onClick={() => { setClaudeFeatureEnabled(true); setPreferredMode('claude') }} className="btn-primary">Auf diesem Gerät freischalten</button></div>
          </>
        ) : (
          <>
            {bridge.ready && <Segmented label="Wer antwortet" value={preferred} options={[['claude', 'Claude'], ['gemini', 'Gemini']]} onChange={setPreferredMode} />}
            <ul className="status-list">
              <StatusRow ok={bridge.checked ? bridge.reachable : null} label={remote ? 'Dein PC über Tailscale' : 'Claude-Brücke'} detail={bridgeDetail} />
              {bridge.reachable && (
                <StatusRow
                  ok={bridge.ready ? true : bridge.error === 'Selbsttest läuft noch …' ? null : false}
                  label="Anmeldung bei Claude"
                  detail={bridge.ready ? 'Selbsttest erfolgreich' : bridge.error || 'Am PC: Terminal öffnen, „claude“ starten, „/login“ eingeben und danach die Brücke neu starten.'}
                />
              )}
              {!remote && bridge.reachable && (
                <StatusRow ok={tailscale.ok} label="Tablet und Handy (Tailscale)" detail={tailscale.detail}>
                  {tailscale.link && <a href={tailscale.link} target="_blank" rel="noreferrer" className="text-link">Tailscale-Verwaltung öffnen</a>}
                </StatusRow>
              )}
            </ul>
            <button type="button" onClick={() => setClaudeFeatureEnabled(false)} className="text-link">Claude auf diesem Gerät ausschalten</button>
          </>
        )}
      </section>

      {enabled && (
        <>
          <fieldset className="setting">
            <legend>Modell</legend>
            <p>Gilt ab der nächsten Anfrage, immer in der neuesten Version.</p>
            {CLAUDE_MODELS.map(option => (
              <label key={option.id} className="choice">
                <input type="radio" name="claude-model" checked={option.id === model} onChange={() => setClaudeModel(option.id)} />
                <span><strong>{option.label}{option.id === 'opus' ? ' (Standard)' : ''}</strong>{option.description}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="setting">
            <legend>Wo läuft die Brücke für dieses Gerät?</legend>
            <label className="choice">
              <input type="radio" name="bridge-target" checked={!remote} onChange={() => setBridgeTarget('local')} />
              <span><strong>Auf diesem PC</strong>Die Brücke läuft auf diesem Computer.</span>
            </label>
            <label className="choice">
              <input type="radio" name="bridge-target" checked={remote} onChange={() => setBridgeTarget('remote')} />
              <span><strong>Über Tailscale</strong>Tablet, Handy oder ein anderer Rechner verbindet sich mit der Brücke auf deinem PC.</span>
            </label>
            {remote && (
              <div className="setup-stack">
                <p>
                  {remoteBridge
                    ? <>Adresse deines PCs: <strong className="break-all">{remoteBridge.url}</strong>, gemeldet am {formatStamp(remoteBridge.updatedAt)}</>
                    : 'Noch keine Adresse bekannt. Starte die Claude-Brücke am PC (mit laufendem Tailscale) und öffne diese Seite dort einmal, dann kommt die Adresse automatisch hierher.'}
                </p>
                <form onSubmit={saveManualUrl} className="setting-row">
                  <div>
                    <input value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://dein-pc.tail1234.ts.net" aria-label="Adresse von Hand eintragen" className="text-input" inputMode="url" autoCapitalize="off" autoCorrect="off" />
                  </div>
                  <button type="submit" className="btn-secondary" disabled={!/^https:\/\/\S+$/.test(manualUrl.trim())}>Adresse übernehmen</button>
                </form>
              </div>
            )}
          </fieldset>
        </>
      )}

      <section className="setting" aria-labelledby="ai-setup">
        <h3 id="ai-setup">Einrichten</h3>
        <p>
          Die Brücke läuft unter Windows, macOS und Linux. Du brauchst ein eigenes Claude-Abo (Pro oder Max); die Anfragen
          zählen gegen dessen Limits.
        </p>
        <div className="acts"><a href="/downloads/mtg-claude-bridge.zip" download className="btn-secondary">Brücke herunterladen (ZIP)</a></div>

        <details className="plan" open={!enabled || undefined}>
          <summary>Anleitung für den PC</summary>
          <ol className="steps">
            <li>
              <strong>Einmalig installieren:</strong> <a href="https://nodejs.org" target="_blank" rel="noreferrer">Node.js</a> (LTS) und{' '}
              <a href="https://claude.com/claude-code" target="_blank" rel="noreferrer">Claude Code</a>. Öffne ein Terminal, gib <Code>claude</Code> ein,
              dort <Code>/login</Code>, und melde dich an. Entpacke die heruntergeladene Brücke an einen festen Platz, z. B. unter Dokumente.
            </li>
            <li>
              <strong>Jedes Mal starten:</strong> Doppelklick auf <strong>Claude-Bridge-starten</strong> (macOS: <strong>claude-bridge-starten.command</strong>).
              Warte auf die Meldung „Claude-Modus bereit“ und lass das Fenster offen, minimieren geht.
            </li>
            <li>
              <strong>Einmalig freischalten:</strong> Klick oben auf dieser Seite auf „Auf diesem Gerät freischalten“. Fragt der Browser nach dem
              Zugriff auf Geräte im lokalen Netzwerk, wähle <strong>Zulassen</strong>.
            </li>
            <li><strong>Umschalten:</strong> Der Schalter oben in der Leiste zeigt, welche KI antwortet. Ein Klick wechselt zwischen Claude und Gemini.</li>
            <li><strong>Beenden:</strong> Schließ das Fenster der Brücke. Danach antwortet automatisch wieder Gemini.</li>
          </ol>
        </details>

        <details className="plan">
          <summary>Anleitung für Tablet und Handy</summary>
          <ol className="steps">
            <li>
              <strong>Einmalig Tailscale:</strong> Installiere Tailscale auf PC und Tablet und melde beide mit demselben Konto an. Schalte in der
              Tailscale-Verwaltung unter <strong>DNS</strong> „MagicDNS“ und „HTTPS Certificates“ ein.
            </li>
            <li>
              <strong>Einmalig die Adresse:</strong> Starte die Brücke am PC und öffne diese Seite dort einmal. Bei „Tablet und Handy (Tailscale)“ muss
              ein Haken stehen.
            </li>
            <li><strong>Einmalig am Tablet:</strong> Öffne diese Seite, klick auf „Auf diesem Gerät freischalten“ und wähle „Über Tailscale“.</li>
            <li>
              <strong>Jedes Mal:</strong> Der PC ist wach, die Brücke läuft, Tailscale ist am Tablet an. Analysen laufen auf dem PC weiter, auch wenn du das
              Tablet sperrst.
            </li>
            <li><strong>PC aus?</strong> Oben steht dann „PC nicht erreichbar“, und Gemini antwortet, bis der PC wieder da ist.</li>
          </ol>
        </details>
      </section>
    </div>
  )
}
