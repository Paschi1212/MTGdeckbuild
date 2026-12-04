# Design – MTG Commander Deck Builder

Verbindliche Gestaltungsregeln für neue und überarbeitete Seiten. Ziel: ein ruhiges Werkzeug für
Commander-Spieler – die Karten und ihre Daten sind der Inhalt, die Oberfläche tritt zurück.

## Grundsätze

1. **Die Hauptaufgabe zuerst.** Eine Seite öffnet mit dem, wofür man sie aufruft (im Editor: die
   Deckliste), nicht mit Statistik-Kacheln. Kennzahlen gehören in eine kompakte Leiste, Details in
   Reiter oder eine Seitenleiste.
2. **Wie eine Deckliste auf Papier.** Dichte Textzeilen statt Karten-Kacheln: Anzahl · Name ·
   Manakosten · Preis. Das Kartenbild gibt es auf Wunsch (Hover-Vorschau, Klick zum Vergrößern).
3. **Echte Begriffe.** Deutsche Kartentypen wie auf deutschen Karten (Kreaturen, Spontanzauber,
   Hexereien, Artefakte, Verzauberungen, Länder), Buttons sagen, was passiert („Hinzufügen“,
   „Entfernen“, „Speichern & analysieren“).
4. **Aktionen immer erreichbar.** Speichern & Co. stehen in einer mitlaufenden Leiste (Desktop oben,
   Handy unten), nie am Ende einer langen Seite.
5. **Beide Farbschemata.** Nur Tokens verwenden. Schrift: Tailwind-Klassen `text-fg`,
   `text-fg-2`, `text-fg-muted` (bzw. `var(--color-text…)`), **nie** `text-white` / `text-gray-*` –
   die bleiben im hellen Modus hell (weiß auf weiß). Ausnahme: Text auf fest dunklem Overlay
   (Kartenzoom-Pfeile, Live Tester) oder auf farbiger Fläche (`--g`-Button). Auf `--color-accent`
   gehört `var(--color-bg)` als Schriftfarbe, nicht Weiß – der Akzent ist im dunklen Modus hell.
6. **Kontrast prüfen.** Text mindestens 4,5:1, große Schrift/Icons mindestens 3:1 – in beiden
   Schemata. Gedämpfte Töne (`--color-text-muted`, `--gold`, `--u`, `--r`) sind darauf abgestimmt.

## Tokens (src/index.css)

| Rolle | Token | Herkunft |
|---|---|---|
| Hintergrund / Fläche / Linie | `--color-bg`, `--color-surface`, `--color-border` | neutral, hell + dunkel |
| Text / sekundär / leise | `--color-text`, `--color-text-secondary`, `--color-text-muted` | neutral |
| Akzent (Primärbutton, aktiver Reiter) | `--color-accent` | invertiert je Schema |
| Bedeutung: vorhanden/hinzufügen, Zukauf/streichen, Freunde | `--g`, `--r`, `--u` | MTG-Farben, im dunklen Modus aufgehellt |
| Gold (Hinweis „zu wenig“, Akzent-Überschriften) | `--gold` (Tailwind `mtg-gold`) | MTG-Gold, im hellen Modus abgedunkelt |
| Manasymbole | `--pip-w/u/b/r/g/c`, `--pip-ink` | Tönung der gedruckten Manasymbole |
| Höhe der Seitennavigation | `--nav-h` | für Sticky-Elemente darunter |

Radien in zwei Stufen: `--radius-sm` (2 px, Bedienelemente), `--radius-md` (4 px, Flächen).
Zahlen in Tabellen und Leisten mit `tabular-nums`.

## Stile und Spieltisch (Einstellungen, src/themes.css, src/lib/appearance.js)

**Standard bleibt der Auslieferungszustand** – alles Folgende greift nur, wenn es unter
**Einstellungen** (`/einstellungen`, Zahnrad in der Navigation, am Handy im Menü) gewählt wurde,
pro Gerät gespeichert (`mtg_style`, `mtg_table_look`). Die Stile definieren nur die Tokens neu
(hell + dunkel je Stil), Seiten brauchen dafür keine eigenen Änderungen – deshalb weiter **nur
Tokens** verwenden.

| Stil | Farbe (hell / dunkel) | Schrift | Form |
|---|---|---|---|
| **Kartenstube** (`data-style="tavern"`) | Pergament #efe4cb, Leder #5b3a1d, Gold #85601c / Nachtholz #1b130c, Gold #d8b166 | Cinzel (Überschriften, Navigation) + Crimson Pro (Text, Plantin-artig wie Regeltext) | Papierkorn im Hintergrund, Karten mit innerer Rahmenlinie, Lederknöpfe, Goldlinie mit ◆ unter Seitentiteln, Kartenspiel-Symbole an den Navigationspunkten (`.style-icon`) |
| **Modern** (`data-style="modern"`) | Schiefer #f3f5f8, Akzent Blau-Mana #2a5ccc / #0e1116, #7aa2ff | Manrope, Tabellenziffern | Radien 8/14 px, weiche zweistufige Schatten, dünne Kopflinie |

Webfonts werden nur für den gewählten Stil geladen. Mit Stil verschwindet der Schriftzug neben dem
Logo unter 1536 px (breitere Schrift + Symbole), in der Kartenstube zwischen 1024 und 1279 px auch die
Symbole.

**Spieltisch** (`data-table` direkt an `.game-table` in TableRoomPage, gilt auch im Live Tester):
- *Holztisch:* Nussbaumplatte (Maserung aus gestrecktem SVG-Rauschen), jeder Spielbereich eine
  dunkelgrüne Filzmatte (`.play-mat`) mit Steppnaht und Schatten.
- *Grüner Filz:* ein bespannter Kartentisch mit Holzbande; Spielbereiche als markierte Zonen.
- In `.play-mat` schalten die Tokens auf hell-auf-dunkel um – Beschriftungen, Stapel und Menüs
  in der Matte folgen automatisch. Die Vorschauen auf der Einstellungsseite nutzen dieselben Klassen.

## Kartensprache (Einstellungen, src/lib/cardLanguage.js, src/components/CardImage.jsx)

- Englisch (Standard) oder Deutsch, pro Gerät. Nur die Bilder wechseln (und der gedruckte deutsche
  Name als alt-Text); intern bleiben die englischen Namen – Suche, Decklisten, EDHREC, Importe, Spieltisch.
- Jedes Kartenbild läuft über `<CardImage name src>`: bei Deutsch sammelt es die Namen der gerade
  gezeigten Karten (120 ms), fragt sie gebündelt bei `/.netlify/functions/german-cards` an (Scryfall
  `lang:de (!"A" or !"B")`, ganze Kartennamen vor Seitennamen) und merkt sich die Antworten 30 Tage
  (IndexedDB `mtg-card-de`). Kein deutscher Druck oder Ladefehler → englisches Bild.
- Am Spieltisch sieht jeder seine eigene Wahl (übertragen werden die englischen Bilder). Spielmarken
  und Commander-Artcrops in Kopfleisten bleiben englisch.

## Signaturelement

**Manakosten als Pips** (`src/components/ManaCost.jsx`): jede Karte zeigt ihre Kosten wie gedruckt –
ein Kreis pro Symbol in der Tönung des echten Manasymbols, X- und Hybridkosten inklusive. Einziges
farbiges Element in Listen; alles andere bleibt ruhig.

## Muster: Editor (src/pages/EditDeckPage.jsx)

- **Deck-Leiste** (sticky unter der Navigation): Commander, Karten x/99 (grün = 99, gold `--gold` = zu wenig,
  rot = zu viel), Wert, Zukauf, alle Aktionen.
- **Desktop:** links die Deckliste in fließenden Spalten (`columns`), rechts eine Seitenleiste mit
  Reitern *Vorschläge* (Streichen/Ergänzen mit einem Klick), *Einkauf*, *Statistik*.
- **Handy:** dieselben Reiter, „Deck“ zuerst; Aktionen in einer festen Leiste unten.
- Bedienelemente einer Zeile (−, +, ✕) erscheinen bei Hover/Fokus über dem Zeilenende (sie nehmen dem
  Namen keinen Platz weg), auf Touch-Geräten stehen sie fest in der Zeile.
- **Kartennamen werden nie abgeschnitten** – sie brechen um.
- **Speicherstatus sichtbar** in der Deck-Leiste („Nicht gespeichert“ in Gold / „Gespeichert hh:mm“
  in Grün); Speichern lässt den Editor offen. ManaBox-Decks werden nie überschrieben – sie werden
  „Als Entwurf gespeichert“ (Kopie „Name (bearbeitet)“).
- **Ablageort 📍**: Bei Karten aus der eigenen Sammlung steht der ManaBox-Ordner mit freien Exemplaren
  (Analyse „Aus deiner Sammlung“, Vorschläge, Tabelle, Excel-Export) – verbaute Deck-Exemplare zählen nicht.
- **Exportieren ▾** am Ende der Werkzeugleiste: CSV für ManaBox (Komma, ManaBox-Spaltennamen), CSV
  für Excel (Semikolon, Dezimalkomma, BOM), Deckliste .txt, PDF „nur Kartennamen“ und PDF „nur Zukauf“
  (A4, zwei Spalten, eine Karte pro Zeile, „4 Forest“ bei mehreren – z. B. für Cardmarket).
- **Drei Ansichten** (Umschalter in der Werkzeugleiste, pro Gerät gemerkt): *Liste* (dichte
  Deckliste, Standard), *Bilder* (Kartenbilder mit Namen und Preis darunter, Streichkandidaten rot
  umrandet), *Tabelle* (Anzahl, Name, vollständiger Kartentyp, Kosten, Preis, Status).
- **Selbst bauen** (ohne KI): Einstieg über „Deck bauen → Selbst bauen“, „Meine Decks → Neues Deck selbst
  bauen“ oder „Selbst bauen“ auf der Strategieseite. Der Editor startet leer; ohne Commander fragt er
  zuerst danach („ändern“ neben dem Namen, Farbsymbole daneben).
- **Reiter „Karten finden“** (Standard, solange ein Entwurf unter 99 Karten hat): *Beliebt bei EDHREC*
  (Synergie, Top-Karten, je Kartentyp, mit Synergie-Wert) und *Scryfall-Suche* (Scryfall-Syntax,
  automatisch `id<=` Farbidentität + `legal:commander`, nach EDHREC-Rang). „Nur Karten, die ich frei habe“
  filtert auf die Sammlung; „+“ legt die Karte ins Deck, Klick auf den Namen zeigt sie groß.
- **Sideboard** (Entwürfe): Bereich unter der Deckliste, „zählen nicht zu den 99“. ⇄ an jeder Karte
  schiebt sie zwischen Deck und Sideboard; eine Karte aus dem Sideboard, die über Suche/Vorschläge
  hinzugefügt wird, wandert ins Deck statt doppelt. Sideboard zählt nicht zu Kartenzahl, Wert, Zukauf,
  Statistik, Analyse, Live Tester und Spieltisch. Gespeichert als `side: true` an der Karte; Export mit
  eigenem Abschnitt „Sideboard“ (Text, CSV, PDF Kartennamen). Import übernimmt Sideboard/Maybeboard/
  Companion (Archidekt {noDeck}), ein Draft-Pool landet mit dem Rest im Sideboard.
- **„Sammlung durchsuchen“** (Knopf neben der Kartensuche und oben in „Karten finden“): großer Dialog,
  links Filter (Kartentext mit Wörtern/„Phrase“, Kartentyp-Chips + „Typzeile enthält“, Farben,
  „Nur Farben des Commanders“, Manawert 0–7+, Seltenheit, Ordner, „Nur freie Exemplare“, „Karten im
  Deck ausblenden“), rechts Kartenbilder je Name mit „2 frei · Ordner“ und rundem grünen „+“
  (✓ wenn schon im Deck). Sortieren nach Name/Manawert/Preis, 60 Karten pro Seite, Esc schließt.
  Handy: Filter hinter einem Knopf „Filter (n)“.
- **„Mögliche Commander“** (Chip im Dialog, Umschalter mit Anzahl in „Meine Sammlung“): legendäre Kreaturen,
  legendäre Vehicles/Spacecraft (seit Edge of Eternities 2025), „can be your commander“, Backgrounds –
  `canBeCommander()` in lib/cardType.js, nach Vorderseite der Typzeile.
- **Standardländer ±** für die Farben des Commanders (Ödnis bei farblos) über der Werkzeugleiste.
- **Farbprüfung:** Karten, deren Farben der Commander nicht hat, stehen in einem rot umrandeten Hinweis
  mit „entfernen“.

## Muster: Deck-Fragebogen (src/pages/StrategyPage.jsx)

- Keine festen Kategorien mehr (Win Condition, Mechaniken, Spielstil) – Deckbau ist zu individuell.
  Kopf: Commander-Bild, Name, Farbsymbole + Kombinationsname. Vier nummerierte Abschnitte:
  1. **Was soll das Deck tun?** – freier Text, geht wörtlich an den Bau.
  2. **Diese Karten müssen rein** – Kartensuche (Sammlung + Scryfall) als grüne Chips; darunter
     EDHREC-High-Synergy-Karten zum Antippen. Werden vom Server fest gesetzt.
  3. **Diese Karten nicht** – rote Chips; aus jeder KI-Runde, dem Auffüllen und dem Budget-Tausch gefiltert.
  4. **Rahmen** – Spielstärke (4 Stufen mit Kurzbeschreibung), Zukaufsbudget (Kein Limit/50/100/250/500
     oder eigener Betrag), EDHREC-Thema (bis 2, mit Deckzahl) → Kartenlisten genau dieser Decks.
- „Deck bauen lassen“ schickt `buildSpec` mit: der Server baut direkt (ohne Chat-Zwischenschritt),
  meldet „📌 Pflichtkarten x von y“, „🚫 Ausgeschlossen“, „🏷️ EDHREC-Thema“. „Selbst bauen“ öffnet den
  Editor mit den Pflichtkarten.
- Der Plan wird beim ersten Speichern als **verbindlicher Spielplan** (vom Spieler gesetzt) am Entwurf
  hinterlegt; spätere Analysen bauen darauf auf.

## Muster: Analyse – Bei Freunden suchen (src/components/FriendCardSearch.jsx)

- Karte unter den Vorschlägen (auch ohne gelaufene Analyse): Freundes-Sammlungen als Häkchen mit
  Kartenzahl, „Sammlung durchsuchen“ / „Alle Freunde durchsuchen“.
- Vorfilter im Browser: Standardländer, Karten im Deck und Karten, die man selbst frei hat, fallen weg;
  Karten mit fremden Farben ebenfalls. Dann check-cards (wie „Neue Karten prüfen“) mit nur diesem Deck,
  in Teilen à 400 Karten (höchstens 3 Teile, wertvollste zuerst).
- Ergebnis: Kartenbild, Preis, **„bei Max (2×)“ in Gold**, Begründung, „statt X“ in Rot; „Im Editor
  ausprobieren“ übergibt Rein/Raus an die Vorschläge des Editors. Letztes Ergebnis je Deck gemerkt.

## Tablet & Handy

- **Navigation:** volle Linkzeile erst ab 1024 px (`lg:` – iPad quer, Desktop); darunter (iPad hoch,
  Handy) das Menü-Symbol. Die Zeile darf nie umbrechen oder das Logo überdecken.
- **Touch-Ziele mindestens 40 px:** kleine Bedienelemente (−, +, ✕, Listeneinträge) bekommen mit
  `[@media(pointer:coarse)]:…` Fingergröße; mit Maus bleiben sie kompakt.
- **KI-Schalter** sagt, warum Gemini antwortet, wenn Claude gewählt ist („· PC nicht erreichbar“,
  „· Claude nicht bereit“) – ab `sm:` als Text, darunter nur der graue Punkt.
- **Lange Claude-Läufe** zeigen, wo sie laufen und wie lange schon („Läuft auf deinem PC · 1:42“) und
  dass man das Gerät sperren darf. Nach einem Neuladen öffnet die Seite den Reiter, in dem der
  Auftrag lief, und holt das Ergebnis ab. Darunter eine Zeile, was Claude gerade tut („Claude prüft
  Kartentexte bei Scryfall · 3 Abfragen“, „denkt nach“, „schreibt das Ergebnis“) – so sieht man,
  dass ein langer Lauf lebt. Hing ein Lauf und wurde neu gestartet: „· 2. Versuch – der erste hing“.
- **Zwei Geräte:** Hat ein anderes Gerät gespeichert, erscheint oben ein Hinweis (`SyncBanner`) mit
  Akzent-Kante links: „Neu laden“ bzw. bei einem Konflikt die Wahl „Stand von … laden“ / „Meinen Stand
  behalten“. Nie still überschreiben.

## Muster: Spieltisch (src/pages/TablePage.jsx, TableRoomPage.jsx)

- **Küchentisch, keine Regel-Engine:** Jeder darf jede Zahl ändern; der **Spielverlauf** rechts (Handy:
  unten) macht sichtbar, wer was getan hat. Schnelles Tippen auf dieselbe Zahl wird zu einer Zeile
  zusammengefasst („Leben −6 → 34“).
- **Spielertafel:** oben ein **dunkler Streifen mit dem Art-Crop des Commanders** (immer dunkel, damit die
  weiße Schrift in beiden Schemata trägt), darunter Leben groß in der Mitte (±1, ±5), Zähler nur wenn > 0
  („+ Zähler“ fügt hinzu), Commander-Schaden je gegnerischem Commander (zieht auch Leben ab), Steuer in
  2er-Schritten. Wer am Zug ist, bekommt den goldenen Rahmen (`--gold`); Tödliches (0 Leben, 10 Gift,
  21 Commander-Schaden) wird rot markiert, ausscheiden entscheidet der Tisch.
- **Eigene Tafel zuerst**, danach die anderen in Sitzreihenfolge; die Zug-Leiste („Am Zug: …“ / „Zug
  beenden“) bleibt unter der Navigation stehen.
- **Kartentisch (Schritt 2):** oben die Boards der Mitspieler (Kopfzeile + Spielfeld exakt wie gelegt,
  skaliert, darunter Hand-/Bibliotheks-/Friedhofs-/Exil-Zähler), unten das eigene Board groß: Spielfeld,
  daneben in einer Zeile Commandzone, Bibliothek, Friedhof, Exil und die eigene Hand. Spielfelder sind
  in der Höhe begrenzt (eigenes 38vh, Gegner 30vh/22vh), damit der ganze Tisch auf einen Bildschirm passt.
- **Bedienung, Maus und Finger gleich:** ziehen = verschieben/Zone wechseln, antippen = tappen
  (Spielfeld) bzw. Menü (Hand, Stapel), lange drücken oder Rechtsklick = Menü. Kartenbild groß per Hover.
- **Kontrolle wechseln (Ereignis `control`, `applyTransfer` in lib/table/board.js):** Rechtsklick (in der
  großen Board-Ansicht auch Antippen) auf eine fremde Karte → „Kontrolle übernehmen“ / „Kontrolle
  zurückholen“ (eigene Karte) / „Kopie auf mein Spielfeld (Spielmarke)“; im fremden Friedhof/Exil „Auf
  mein Spielfeld“ (Reanimieren). Eigene Karten: „Kontrolle geben an …“ (zweites Menü mit den Spielern),
  geliehene: „Zurückgeben an X“. Geliehene Karten haben einen **blauen Rahmen** (`#3a6db3`) und oben links
  „↪ Besitzer“; verlassen sie das Spielfeld, landen sie beim Besitzer (Menü: „Auf den Friedhof von X“ …,
  Regel 400.3), Spielmarken verschwinden. Getappt-Status und Marken bleiben beim Wechsel; Commander-Schaden
  eines geliehenen Commanders zählt für den Besitzer. Das Board des Besitzers merkt sich die Karte
  (`lent`), damit sie vollständig zurückkommt.
- **Kaskade (Regel 702.85, Aktionen `cascade` / `cascadeResolve` in lib/table/board.js):** Karten mit
  Kaskade (Anzahl aus dem Regeltext, z. B. Maelstrom Wanderer 2×) haben auf der Hand und in der
  Commandzone „Mit Kaskade wirken (2×) – Manawert 8“; für verliehene Kaskade (Yidris …) im
  Bibliotheksmenü „Kaskade …“ mit Manawert-Eingabe. Die Karten gehen offen ins Exil, bis eine
  Nichtland-Karte mit kleinerem Manawert kommt; Fenster mit Goldrahmen (Treffer gold, Rest gedimmt):
  „X kostenlos wirken“ / „Nicht wirken“, der Rest zufällig unter die Bibliothek, weitere Kaskaden
  laufen von selbst. Für Ausnahmen (Averna: Land getappt aufs Spielfeld, Wirken einer anderen
  Karte …) hat jede Karte eine Auswahl: Gratis wirken (nur eine, nicht bei Ländern) · Spielfeld ·
  Spielfeld getappt · Hand · Friedhof · Im Exil lassen · Unter Bibliothek (`picks` an
  `cascadeResolve`; alte Clients mit `cast` gehen weiter); gewählte Karten weiß umrandet, Knopf
  wird zu „Auswahl übernehmen“. Das Fenster bleibt bis zur Entscheidung (auch nach Neuladen, `board.cascade`).
  Manawert kommt von Scryfall (`card.mv`); unbekannt = Treffer mit Hinweis „selbst prüfen“. Im
  Arena-Modus geht der kostenlose Zauber auf den Stapel.
- **Extra-Züge und zusätzliche Kampfphasen (Regeln 500.7 / 500.8, Events `extraTurn`,
  `extraTurnCancel`, `extraCombat` in lib/table/game.js):** Knopf „Extra“ in der Zugleiste (mit
  Zähler offener Extra-Züge). Extra-Zug „für X“: kommt direkt nach dem laufenden Zug, mehrere = der
  zuletzt hinzugefügte zuerst; die Runde zählt nicht weiter, danach geht die Reihenfolge ab dem
  letzten normalen Zug weiter (`turn.base`). Offene Extra-Züge stehen in der Liste mit „streichen“,
  im Kopf „danach Extra-Zug: X“, während des Zugs „· Extra-Zug“; wer ausscheidet, verliert seine.
  Zusätzliche Kampfphase: wird direkt nach dem aktuellen Schritt in `turn.steps` eingefügt
  (`combat:<id>`, optional `main:<id>`), Phasenleiste zählt mit („Kampf 2“, „Hauptphase 3“);
  Häkchen „alle eigenen Kreaturen enttappen“ (Board-Aktion `untapCreatures`). Im Arena-Modus hat
  jede Kampfphase ihren eigenen Kampf (`combatKeyOf`). Alte Spielstände ohne `steps` laufen weiter.
- **Vorbereitung vor Runde 1:** goldumrandetes Feld mit der Zugreihenfolge (↑/↓, wer oben steht, fängt
  an) und dem Starthand-Status je Spieler; im eigenen Board „Behalten“ / „Mulligan“. „Spiel starten“ ist
  Hauptknopf, sobald alle behalten haben, sonst „Trotzdem starten“.
- **Phasen:** Reihe unter der Zuginfo (Enttappen · Versorgung · Ziehen · Hauptphase 1 · Kampf ·
  Hauptphase 2 · Ende), aktuelle Phase in Gold; der Aktive klickt „Weiter: …“ (im Endsegment „Zug
  abgeben“) oder springt per Klick auf eine Phase. Enttappen und Ziehen passieren automatisch – es gibt
  dafür keine eigenen Knöpfe (Ziehen für Effekte: Bibliotheksmenü). Betäubungsmarken: Karte bleibt
  getappt, eine Marke fällt weg.
- **Zugbeginn wie MTG Arena:** Enttappen → Versorgung → Ziehen laufen von selbst durch (je 0,7 s
  sichtbar, die Goldmarke gleitet mit) und halten in Hauptphase 1. Schalter **„Manuell“** (unten in
  der Phasenleiste, auf Tablet/Handy neben der Phasenreihe; pro Gerät gespeichert): hält an jeder
  Phase – Enttappen und Ziehen passieren trotzdem automatisch.
- **Handkartenlimit (Regel 514.1):** Hat der Aktive mehr als 7 Handkarten, steht über seiner Hand in
  Gold „mehr als 7: am Zugende wirfst du auf 7 ab“. „Zug abgeben“ öffnet dann das Aufräumen-Fenster
  (Goldrahmen): Karten antippen → rot „wird abgeworfen“, Knopf „N abwerfen & Zug abgeben“ erst bei
  genau N; „Zurück zum Zug“; klein „Kein Handkartenlimit … ohne Abwerfen abgeben“. Beides steht im
  Verlauf. Nicht-aktive Spieler werfen nie ab.
- **Timer (optional):** „⏱ Timer“ in der Zugleiste → Minuten pro Zug (1/2/3/5, startet mit jedem Zug neu)
  oder für die Partie (45/60/90/120, ab „Spiel starten“). Gilt für alle (Ereignis `timer`, im Verlauf).
  Anzeige als Countdown „⏱ 1:42 Zug“; letzte 30 s (Zug) bzw. 5 min (Partie) gold, danach rot „Zeit um
  −0:10“ – nur Erinnerung, keine erzwungene Aktion.

## Muster: Draft (src/pages/DraftPage.jsx, lib/draft/)

- **Eigener Reiter „Draft“** (/draft, DraftHubPage): offene Drafts live + „Draft öffnen“. Der Spieltisch zeigt
  nur noch Partie-Lobbys. Navigation zwischen 1024 und 1280 px enger (Abstände, Logo ohne Schriftzug).
- **Anlegen** („Draft öffnen“): Modus *Draft* (15er-Booster: 1 Rare/Mythic, 3 Uncommons,
  10 Commons, 1 Standardland; 1 Pick) oder *Commander-Draft* (wie Commander Legends: 20er-Booster mit
  2 Legenden, 2 Picks, Deck ≥ 60 mit Commander, 40 Leben). Edition frei wählbar (jede Runde eine eigene
  möglich), 2–8 Spieler, Pick-Timer optional, privat. In der Lobbyliste mit goldenem Modus-Etikett.
- **Bots (wählbar):** „Freie Plätze mit Bots auffüllen“ – Keine / auf 4 / 6 / 8. Start dann auch allein
  („Draft mit 1 Spieler + 3 Bots starten“). Bots heißen „Urza (Bot)“ usw., picken nach 0,7–2 s (Seltenheit,
  ab Pick 5 zwei Hauptfarben, im Commander-Draft früh eine Legende und deren Farben), draften nur –
  beim Deckbau „spielt nicht mit“, an den Spieltisch kommen nur echte Spieler.
- **Signatur „Drafttisch“ (DraftPod):** Sitzkreis von oben, du unten (Akzentfarbe). Jeder Platz zeigt die
  wartenden Booster als Zahl; ab 2 Gold-Rand – da staut es sich. In der Mitte der Pfeil ↻/↺ mit
  „Runde X / nach links|rechts“. Bots mit ⚙ und gedimmt, freie Plätze gestrichelt. In der Lobby groß mit
  Booster-Kacheln (Set-Symbol per CSS-Mask, Scryfall-SVG), beim Draften in der Seitenleiste.
- **Draften:** mitlaufende Leiste: Modus + Booster-Fortschritt (3 kleine Booster: offen/aktiv gold/zu),
  „Booster X · Pick Y von Z“, Timer als ablaufender Goldbalken (letzte 10 s rot), Pick-Knopf mit
  konkretem Text („Karte wählen“, „Noch 1 wählen“, „2 Karten picken“). Auswahl mit Goldrahmen und
  Plakette „Pick“ bzw. „Pick 1/2“, die übrigen Karten werden blass. Warten: „Teferi pickt noch.“
- **Sonderdrucke** (Option beim Anlegen: Aus / Gelegentlich / Collector-Feeling, `SPECIALS` in
  lib/draft/packs.js): Karten im Booster werden mit eigener Quote durch ihre Borderless-, Showcase-,
  Extended-Art- oder Full-Art-Drucke ersetzt (gleiche Karte, anderes Bild), Standardländer als
  Full-Art; Jackpot: eine Serialized-Karte des Sets im Rare-Slot. Daten: draft-data `?variants=<set>`
  (Scryfall, alle Drucke, 30 Tage zwischengespeichert). Etikett (VariantBadge) auf dem Kartenbild
  unter der Titelzeile, Serialized mit Folien-Verlauf; im Pool hinter dem Namen. Die Quoten sind
  eigene, nicht Wizards' Booster-Quoten – das steht auch in der Option.
- **Pool-Auswertung (PoolStats):** Farbbalken nach Karten je Farbe (Pip-Farben), Kurve 0–1 … 6+,
  Kreaturen/andere Zauber/Länder. Gleiche Komponente im Deckbau als „Dein Deck – Farben & Kurve“.
- **Deckbau:** Commander-Wahl (gedraftete Legenden oder The Prismatic Piper), Standardländer ±,
  **„Länder verteilen“** (füllt bis zur Mindestgröße, verteilt nach Manasymbolen, im Commander-Draft nur
  innerhalb der Farbidentität), Karten zwischen „Im Deck“ und „Pool“ per Klick; Farbfremdes rot umrandet;
  „Als Entwurf speichern“ (ganzer Pool), „Bereit“; der Gastgeber schickt alle Bereiten an den Spieltisch
  (20 bzw. 40 Leben).
- Technik: Der Browser des Gastgebers führt den Draft (Zustand in localStorage, Reload setzt fort), Karten
  von Scryfall über draft-data (Netlify Blobs zwischengespeichert, 30 Tage).

## Muster: Sammlung

- **Kartenansicht** zeigt, wo jedes Exemplar liegt: „3 von 5 frei · 2 in Decks verbaut“, darunter die
  Ordner (📍, frei) und Decks (verbaut) mit Anzahl; die angeklickte Zeile ist als „diese Karte“ markiert.
- **Reserved List:** Umschalter „Nur Reserved List (N)“ bei den Filtern (Scryfall-Feld `reserved`); in der
  Kartenansicht der goldene Hinweis „Reserved List – wird nie nachgedruckt“.
- **Kartentext-Suche** neben der Namenssuche (englischer Oracle-Text, Wörter einzeln oder „in Anführungszeichen“).

## Muster: Deck-Übersicht

- **In meine Decks übernehmen** (Knopf unter jedem Entwurf, `lib/appDecks.js`): Rückfrage nennt
  „x von y Karten hast du frei“, was fehlt und dass das Sideboard nicht mitkommt; danach ist der Entwurf
  ein Deck unter „Meine Decks“ (Kachel: „Aus Entwurf übernommen · n fehlen noch“). Gespeichert getrennt
  vom ManaBox-Upload (`mtg_app_decks`, synchronisiert), beim Laden über die Sammlung gelegt: freie
  Exemplare wandern aus den Ordnern ins Deck (Summen bleiben gleich), Fehlendes erscheint blass mit
  „fehlt“. Commander, Spielplan und Analyse kommen mit. Deckseite: Hinweis + „Wieder zum Entwurf
  machen“. Existiert in ManaBox ein Deck gleichen Namens, gilt dieses. Verleih am Spieltisch inklusive.
- **Deck importieren** (Knopf neben „Neues Deck selbst bauen“, `DeckImportDialog`): Reiter *Datei*
  (Ziehen oder wählen: Archidekt .txt/.csv, Moxfield-Export, ManaBox-CSV – bei mehreren Ordnern wird
  einer gewählt –, MTG-Arena-Liste, MTGO .dek), *Text* (einfügen) und *Link* (Archidekt über
  `import-deck`; Moxfield sperrt automatische Abrufe → Hinweis auf dessen Export). Vorschau vor dem
  Speichern: Name, Commander (erkannt, sonst die legendären Karten der Liste zum Antippen oder Suche),
  Karten x/100, „Hast du frei“, „Fehlen“, Zukauf ca. €, nicht gefundene Namen. Ergebnis: ein Entwurf,
  direkt im Editor. Parser in `lib/deckListImport.js` (Archidekt-Kategorien `[Commander{top}]`,
  `{noDeck}`, Arena-„About/Name“, CSV-Spalten nach Namen).
- **Commander-Farben** unter dem Commander-Feld (`CommanderColors`): Manasymbole der Farbidentität
  plus Name der Kombination („Grixis · Blau, Schwarz, Rot“, „Mono-Grün“, „Farblos“).
- **Probetisch-Platzwechsel** wird unten kurz angesagt („Du sitzt jetzt bei …“), damit es nicht so
  aussieht, als wären die eigenen Karten verschwunden.
- **Phasenleiste am linken Rand** (ab 1024 px, mitlaufend): oben wer am Zug ist (Commander-Art dahinter),
  darunter die Phasen untereinander mit einer goldenen Markierung, die zur nächsten Phase gleitet
  (`.phase-rail-marker`, ohne Animation bei `prefers-reduced-motion`), unten „Weiter“ / „Zug abgeben“.
  Darunter (Tablet hoch, Handy) bleibt die waagerechte Phasenreihe in der Zugleiste.
- **Aufdecken:** Handkarte → „Allen zeigen“, über der Hand „Hand zeigen“; Bibliothek ▾ → „Oberste Karte
  aufdecken“, „Oberste … aufdecken“, „Mit offener oberster Karte spielen“ (Stapel zeigt die Karte, „oben
  offen ▾“ in Gold); beim Durchsuchen „Zeigen“. Eigene Leiste „Alle sehen: … · Wieder verdecken“ (Gold-
  Rahmen); bei Mitspielern „Zeigt“ mit den Karten und „Bibliothek oben offen“. Gezeigtes verschwindet,
  sobald die Karte die Zone verlässt oder gemischt wird (board.revealed / topOpen).
- **Vollbild** (Knopf in der Spielleiste): Browser-Vollbild, ohne Seitenkopf, Sync-Hinweis und Seiten-
  ränder (`html.table-focus`); Esc oder „Vollbild beenden“.
- **Schließen/Neuladen** einer laufenden Partie fragt nach (nicht im Live Tester); verloren geht nichts:
  „Deine Partien“ oben auf der Spieltisch-Seite führt mit „Weiterspielen“ zurück, Verpasstes kommt von
  den Mitspielern.
- **Spielmodus** wird vor dem Start gewählt (`ModePicker`, Standard | Arena | Treachery, Hinweis zum
  gewählten Modus darunter): beim „Lobby öffnen“ (Treachery stellt die Spielerzahl auf 4–8 um), in der
  Lobby kann der Gastgeber ihn noch ändern (Gäste sehen ihn gesperrt, die Lobbyliste nennt Arena/
  Treachery), am Probetisch Standard oder Arena. Er steht im Spielstand (`record.mode`, auch per
  sync-reply für Zuschauer); am Tisch nur noch als Anzeige (`ModeBadge`). Ältere Partien schalteten
  per Ereignis `mode`/`arena` um – das wird weiter verstanden. Standard = alles von Hand.
- **Treachery** (`TreacheryPanel`, lila umrandet über den Brettern; lib/table/treachery.js; Daten und
  Bilder aus der Rise1-App: src/data/treachery-identities.json, public/treachery/): nur online, 4–8
  Spieler (der Lobby-Start ist sonst gesperrt).
  - *Geheim über den offenen Kanal:* jeder Browser erzeugt einmal pro Partie ein ECDH-Schlüsselpaar
    (localStorage `mtg_treachery_key:<partie>:<spieler>`) und sendet den öffentlichen Teil (`tkey`,
    nicht im Verlauf); passt der veröffentlichte nicht zum gespeicherten, sendet er neu. „Identitäten
    verteilen“ versiegelt je Spieler eine Identität (AES-GCM, `tdeal`, das erste zählt) – der
    Verteilende kennt sie (wie ein Freund, der austeilt). „Neu verteilen“ (`treset`) nur vor dem Start.
  - *Ablauf:* Rollenzahl nach 907.3c; Leader offen, er beginnt („Spiel starten“ ist bis zum Austeilen
    gesperrt). „Enthüllen · {Kosten}“ fragt nach (Undercover-Hinweis) und veröffentlicht den Schlüssel
    (`unveil`) – alle prüfen ihn gegen das Versiegelte: ✓ oder „✗ falsch“. Wer ausscheidet, deckt
    automatisch auf. Siegbanner aus öffentlichen Fakten (Assassinen / Leader+Guardians / Verräter).
  - Fan-Content-Hinweis unten im Panel (mtgtreachery.net).
- **Reaktionen** („Reaktion“ in der Spielleiste, nur online mit eigenem Platz; `ReactionPicker`,
  `ReactionLayer`, lib/table/reactions.js): Reiter *Schnell* (8 feste Sätze), *GIF* (GIPHY über
  `/.netlify/functions/gif-search`, braucht die Netlify-Umgebungsvariable `GIPHY_API_KEY`, sonst ein
  ruhiger Hinweis; pg-13, deutsche Suche, „Powered by GIPHY“) und *Sticker* (eigenes Bild → 256 px
  WebP ≤ 60 KB, bis 12 Stück, mit dem Konto synchronisiert: `mtg_table_stickers`). Erscheint 4,5 s über
  dem Brett des Absenders (sonst oben), Pop-Animation, bei reduzierter Bewegung nur Einblenden. Nur
  Broadcast `react`, nie im Verlauf; Eingehendes wird geprüft (GIFs nur von GIPHY-Servern, Sticker nur
  als kleines PNG/JPG/WebP), höchstens eine Reaktion je 2 s pro Spieler. „Reaktionen der anderen
  ausblenden“ pro Gerät.
- **Arena-Modus** (Spielmodus „Arena“, Ereignis `mode`):
  - *Kampf* (Schritt „Kampf“, `ArenaCombat`, rot umrandetes Panel über den Brettern): der Aktive tippt
    Angreifer an (Ziel je Angreifer, „alle → X“), „Mit n angreifen“ tappt sie (nicht mit Wachsamkeit);
    jeder Angegriffene ordnet seine ungetappten Kreaturen als Blocker zu (Hinweise Fliegend/Reichweite,
    Bedrohlich) und bestätigt; „Schaden verrechnen“ (lib/table/combat.js: Erstschlag, Doppelschlag,
    Trampelschaden, Todesberührung, Lebensverknüpfung, Unzerstörbar) → Leben/Commander-Schaden als
    Ereignisse, Tote legt jeder Browser von seinem Brett ab (Commander in die Commandzone). Stärke/
    Widerstand von Scryfall + Marken, im Panel per ± anpassbar (Pump-Zauber). „Nicht angreifen“ und
    „Weiter zu Hauptphase 2“ springen weiter.
  - *Antwortfenster* (online, `SpellStack`, unten rechts): Ausspielen aus Hand/Commandzone (keine
    Länder) und „Wirken (Spontanzauber/Hexerei)“ öffnen bei allen anderen „X wirkt Y – Antworten /
    Passen“ (15 s, dann automatisch passen); Stapel mit „wartet auf …“, der Wirkende kann
    „neutralisiert“ setzen (Karte auf den Friedhof). Kartentexte führen die Spieler weiter selbst aus.
- **Gegner-Board groß:** „⤢ Groß“ oder Klick aufs Spielfeld öffnet es bildschirmfüllend; Reiter bzw.
  ← → wechseln zwischen den Mitspielern, Esc schließt.
- **Zugreihenfolge im Spiel ändern** nur über das kleine ⇅ neben „Runde“ – bewusst unauffällig.
- **Spielmarken:** Knopf „Spielmarke“ am eigenen Board → Schnellwahl (deutsche Namen, sucht exakt den
  englischen Token-Namen), Scryfall-Suche mit echten Bildern, eigene Spielmarke ohne Bild. Auf dem
  Tisch tragen sie oben links das Etikett „Spielmarke“; verlassen sie das Spielfeld, verschwinden sie.
- **Commander-Steuer:** sichtbarer Zähler in der Kopfleiste jedes Bretts (eigenes immer, andere ab +2): − Steuer +N +, gold sobald > 0. Zählt beim Wirken aus der Commandzone von selbst +2; unter der Commandzone „Commandzone · +N“, im Kartenmenü „Wirken (aufs Spielfeld) – Steuer +N“.
- **Doppelseitige Karten** (Transform, modale Karten, Schlachten; Kamigawa-Flipkarten als um 180°
  gedrehtes Bild): Kartenmenü „Umdrehen (Rückseite/Vorderseite)“ auf Spielfeld, Hand und Commandzone;
  kleines ⇄ oben rechts auf der Karte, gold = Rückseite oben (bewusst kein „1/2“ – liest sich wie
  Stärke/Widerstand). Name/Bild/Typ der Karte sind immer die obere Seite, `back` die andere – ältere
  Tisch-Versionen bei Mitspielern zeigen so einfach die obere Seite. Außerhalb des Spielfelds wieder
  Vorderseite oben (711.8). Im Kampf zählen die Werte der oberen Seite (`faceStats`). Großansicht:
  „Andere Seite ansehen“, auch bei Karten der Mitspieler. Server liefert `back` (scryfall-api.cjs
  `backFace`); der Browser-Kartencache lädt Einträge ohne `back` einmal neu, laufende Spielstände
  werden beim nächsten Laden ergänzt.
- **Marken auf Karten:** als Plaketten unten auf der Karte – +N/+N grün, −N/−N rot, Loyalität ◆ lila,
  alles andere grau mit Namen. +1/+1 und −1/−1 heben sich auf; beim Verlassen des Spielfelds fallen
  Marken ab.
- **Sagas (Regel 714):** erkannt am Kartentyp, Kapitelzahl aus dem Kartentext. Kommt mit Kapitelmarke ins
  Spiel („spielt … – Kapitel I“), zu Beginn der ersten Hauptphase automatisch +1 (einmal pro Zug), Plakette
  „Kap. II/III“, beim letzten Kapitel gold + Verlauf „letztes Kapitel – danach opfern“ (geopfert wird von Hand).
  Menü einer Saga: „Kapitelmarke +1“ (z. B. für Read ahead).
- **Volle Breite:** eine laufende Partie (`/spieltisch/:id`) nutzt die ganze Bildschirmbreite (`PageFrame`
  in App.jsx); alle anderen Seiten behalten die Lesebreite.
- **Hand immer ganz sichtbar** (`HandRow`): nebeneinander, solange es passt, sonst überlappend
  aufgefächert (mind. 26 px je Karte sichtbar, notfalls kleiner) – nie scrollen; die Karte unter der
  Maus kommt nach vorn.
- **Live Tester = Spieltisch für einen** (lib/table/solo.js): „Live Tester“ im Editor öffnet einen Solo-Tisch
  im neuen Tab (der Editor bleibt mit ungespeicherten Änderungen offen). Ohne Platzwahl und Zugreihenfolge;
  „Live Tester schließen“ schließt den Tab. Wer allein spielt, zieht im ersten Zug (nur im Zweierspiel nicht).
- **Karte groß:** Rechtsklick auf eigene Karte → „Groß anzeigen“ (erster Menüpunkt), auf Karten der
  Mitspieler direkt per Rechtsklick. Großes Scryfall-Bild, darunter Name, Marken, getappt; Klick/Esc schließt.
- **Probetisch:** eigene Decks (und die der Mitspieler) an einem Tisch, man sitzt immer an einem Platz
  („Du sitzt bei …“, folgt standardmäßig dem Zug) — die anderen Plätze sieht man wie Gegner.
- **Decks der Mitspieler:** standardmäßig frei für alle, mit denen man schon an einem Tisch war; man
  sperrt nur. Sperren auf der Deckseite („Am Spieltisch: frei für Mitspieler“ · „Deck sperren“) und
  gesammelt auf /spieltisch („Deine Decks für Mitspieler“, eingeklappt, Zähler „N frei · M gesperrt“).
  Deckauswahl gruppiert nach Besitzer: „Deine Decks“, „Deine Entwürfe“, dann „Decks von …“ – wer in
  der Lobby sitzt zuerst, sonst alphabetisch.

## Bewegung

Nur zur Orientierung, nie als Deko: Hover-Vorschau, Einblenden der Zeilen-Bedienelemente. Keine
Einflug-Animationen, keine Hover-Lifts in Listen.
