// Public, unauthenticated page — required by Google's OAuth consent screen to publish the
// app to "In Produktion" (lets anyone with a Google account log in, not just explicitly
// added test users). Describes what this app actually does with data, honestly and in plain
// language — this is a small hobby project, not a reviewed legal document.
// Changed with the text, not with the calendar.
const UPDATED = '30. Dezember 2026'
// Where people reach the operator. While empty the page says so instead of showing a made-up address.
const CONTACT = ''

export default function PrivacyPage() {
  return (
    <div className="page is-text prose">
      <h1>Datenschutzerklärung</h1>
      <p className="page-sub">Stand: {UPDATED}</p>

      <section className="page-part">
        <h2>Über dieses Projekt</h2>
        <p>
          MTG Commander Deck Builder ist ein privates, nicht-kommerzielles Hobby-Projekt zur Verwaltung
          einer Magic: The Gathering-Sammlung und zum Bauen von Commander-Decks. Es gibt keine Werbung,
          keinen Verkauf von Daten an Dritte und keine kommerzielle Nutzung der Daten.
        </p>
      </section>

      <section className="page-part">
        <h2>Verantwortlicher</h2>
        <p>
          Diese App wird von einer Privatperson betrieben.{' '}
          {CONTACT
            ? <>Bei Fragen zum Datenschutz oder zur Löschung deiner Daten erreichst du den Betreiber unter <a href={`mailto:${CONTACT}`} className="underline">{CONTACT}</a>.</>
            : 'Die Kontaktadresse für Fragen zum Datenschutz und zur Löschung deiner Daten wird hier noch ergänzt.'}
        </p>
      </section>

      <section className="page-part">
        <h2>Welche Daten werden erhoben</h2>
        <ul>
          <li>
            <strong>Beim Google-Login:</strong> E-Mail-Adresse und Name deines Google-Kontos, um dich
            anzumelden und deine Daten geräteübergreifend zuzuordnen. Es werden keine weiteren
            Google-Berechtigungen (z.B. Google Drive, Kontakte) angefragt.
          </li>
          <li>
            <strong>Sammlungsdaten, die du selbst hochlädst:</strong> Kartennamen, Mengen, Kaufpreise und
            weitere Angaben aus deinem ManaBox-CSV-Export (und optional CSV-Exporten anderer Personen,
            die du als separate "Freundes-Sammlung" hochlädst).
          </li>
          <li>
            <strong>Von dir erstellte Inhalte:</strong> gebaute/entworfene Decks, Chat-Nachrichten an den
            KI-Assistenten, Strategie-Notizen und KI-Analyseergebnisse zu deinen Decks.
          </li>
          <li>
            <strong>Ein Session-Cookie</strong> (<code>mtg_session</code>), technisch notwendig für den
            Login, gültig für 30 Tage, nur vom Server lesbar (HttpOnly).
          </li>
        </ul>
      </section>

      <section className="page-part">
        <h2>Wie und wo werden die Daten gespeichert</h2>
        <p>
          Deine Daten werden bei Netlify (Hosting-Anbieter dieser App, "Netlify Blobs") gespeichert,
          verknüpft mit deiner Google-E-Mail-Adresse — das ermöglicht den Zugriff von mehreren Geräten aus.
          Zusätzlich hält dein Browser eine lokale Kopie (localStorage) für schnellen Zugriff.
        </p>
      </section>

      <section className="page-part">
        <h2>Weitergabe an Dritte</h2>
        <p>
          Für die Kernfunktionen der App werden Daten an folgende externe Dienste übermittelt — in der
          Regel Kartennamen und Decklisten, keine personenbezogenen Daten außer dem, was du selbst in den
          Chat eingibst:
        </p>
        <ul>
          <li><strong>Scryfall</strong> — Kartenbilder, Preise und Metadaten.</li>
          <li><strong>EDHREC</strong> — Community-Daten zu Commandern und Decks.</li>
          <li>
            <strong>Google Gemini (KI)</strong> — für Deckbau-Vorschläge, Analysen und den Chat-Assistenten
            werden Decklisten, Chat-Nachrichten und ähnliche Eingaben an Googles Gemini-API gesendet.
          </li>
          <li><strong>Google (Login)</strong> — zur Authentifizierung über Google OAuth.</li>
        </ul>
      </section>

      <section className="page-part">
        <h2>Speicherdauer und Löschung</h2>
        <p>
          Deine Daten bleiben gespeichert, bis du ihre Löschung beantragst. Es gibt aktuell keine
          automatische Selbstbedienungs-Löschfunktion — schreib einfach eine E-Mail an die oben genannte
          Adresse, dann werden deine Daten gelöscht.
        </p>
      </section>

      <section className="page-part">
        <h2>Deine Rechte</h2>
        <p>
          Du kannst jederzeit Auskunft über die zu dir gespeicherten Daten verlangen, ihre Berichtigung
          oder Löschung verlangen, oder der Verarbeitung widersprechen — formlos per E-Mail an die oben
          genannte Adresse.
        </p>
      </section>
    </div>
  )
}
