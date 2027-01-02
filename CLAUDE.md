# DnD CombatTracker

Combat-Tracker für DnD im Browser, für den Spielleiter (DM). Muss am Handy und am PC gut funktionieren.

## Entscheidungen
- Nur der DM benutzt die App. Keine Spieleransicht.
- Der DM leitet zum ersten Mal DnD, mit dem Starter-Set „Heroes of the Borderlands“ (Level 1 bis 3). Alles muss ohne Regelwissen verständlich sein: vom Blatt abschreiben statt Regeln kennen, Begriffe antippbar erklären.
- Start immer im Main Menu mit allen Adventures. Jedes Adventure ist getrennt: eigene Encounters, beliebig viele Party-Gruppen, eigener Loot, Quests, NPCs und Notizen. Eigene Monster und das Backup gelten für alle Adventures und haben eigene Seiten.
- Ein Adventure öffnet sich mit der Übersicht (`AdventureHub`): laufende Kämpfe mit „Continue“, der Anfang der letzten Sitzungsnotiz und eine Kachel je Bereich mit ihrem Stand. Bereiche (`AREAS`): Combats (In progress, Prepared, Finished), Party, Loot, Quests, NPCs, Notes. Am PC stehen alle in der Kopfzeile, am Handy unten nur Overview, Combats, Party, Loot und Quests (`PHONE_TABS`), die anderen öffnet man über die Kacheln. Ein neuer Bereich braucht einen Eintrag in `AREAS`, `AREA_INFO` und den Zeilen der Kachel.
- Hauptleiste (`MainBar`): am PC immer oben, auch über der Kopfzeile des Kampfes. Adventures (mit Aufklappmenü, das auch laufende Kämpfe nennt), Monsters, Rules, Backup. Am Handy oben nur Name und Lupe, dieselben vier als Reiter unten, kein Hamburger-Menü. Im Adventure und im Kampf hat das Handy stattdessen deren eigene Kopfzeile und Reiter.
- Suche (Ctrl+K oder Lupe, im Kampf am Handy „Look up“ unten): findet Adventures, Encounters, Charaktere, Loot (mit Besitzer), Quests, NPCs, Notizen, eigene Monster und danach alles aus dem SRD (`srd-index.json`, ab zwei Zeichen). Im Adventure und im Kampf öffnet sich Nachgeschlagenes als Dialog, sonst springt sie hin.
- Rules: DM screen, Rules, Spells, Magic items, Equipment, Hazards. Der DM screen ist nur eine Auswahl aus den SRD-Texten (`screen.ts`), nichts davon selbst formulieren. Die Kästen sind immer erst zugeklappt, damit man alle sieht, am PC in zwei getrennten Spalten: Aufklappen sortiert nichts um.
- „Rules“ neben den Conditions einer Kampfkarte erklärt die aktiven. Antippen einer Condition entfernt sie weiterhin.
- Navigation: „Zurück“ führt immer eine Ebene höher: Kampf, Combats, Übersicht, Main Menu. Im Browserverlauf müssen immer genau die Ebenen aus `pathTo` stehen, auch nach „Continue“ direkt in den Kampf, sonst landen spätere Sprünge falsch. Sprünge (Leiste, Suche, Bereichswechsel) gehen deshalb über `go` in `App`, das den Browserverlauf ab dem Main Menu neu anlegt.
- Loot: gemeinsamer Vorrat („To hand out“) und je Charakter Münzen und Gegenstände. Er liegt am Adventure (`adventure.loot`), nie am Charakter: Sonst käme er mit in den Kampf und in alle Undo-Stände, und `saveMember` verlöre ihn. Löscht man einen Charakter, geht sein Besitz in den Vorrat. Werte stehen als ganze Zahl in Kupfer.
- Münzen: „Spend“ wechselt, wenn die passenden fehlen. „Split coins“ wechselt große Münzen, nur einzelne Kupferstücke bleiben im Vorrat. Electrum gibt die App nie heraus. Preise kennt sie nur bei Equipment, bei Magic items rät sie keinen.
- Vorbereitete Schätze (`treasures`) gehören auf Wunsch zu einem Encounter oder einer Quest. „Found“ legt den Inhalt einmalig in den Vorrat, der Schatz bleibt als Erinnerung. Nach „End combat“ kommt das Angebot nach den XP. „Resume“ und „Reopen“ holen Loot nicht zurück, er kann längst verteilt sein.
- „Undo“ unter Loot nimmt nur die letzte Loot-Änderung zurück, sie wird nicht gespeichert. Mehr als 3 Attunements zeigt die App rot, verbietet sie aber nicht.
- Quests: „Complete“ vergibt XP an die gewählten Charaktere und die Schätze der Quest, „Reopen“ nimmt die XP zurück (`awarded`). Der Auftraggeber ist ein freier Name, ein umbenannter NPC heißt dort mit um.
- Notizen: mit Datum eine Sitzung, ohne eine freie Notiz. Sie speichern sich selbst (`useDraft`): nach einer Pause, beim Verlassen und wenn die App in den Hintergrund geht, nicht bei jedem Buchstaben, weil jedes Speichern alle Adventures schreibt.
- Löschen fragt nicht nach, sondern bietet 10 Sekunden lang „Undo“ an (`Remove` in `App`). Es gilt nur, solange sich sonst nichts geändert hat, deshalb müssen Änderungen ohne Wirkung dasselbe Objekt zurückgeben (`updateAdventure`, `updateNote`). Nur Adventure, Gruppe und „Replace everything“ fragen vorher.
- NPCs können ein Monster als Grundlage haben (`monster`, nur der Name). Sie kämpfen unter ihrem eigenen Namen, `basedOn` führt zur Karte. In einen Encounter kommen sie über `addToEncounter`, nie über `applyCombat`: Das übertrüge die alten HP aus einem pausierten Kampf in die Party.
- Passive Scores und Spell Save DC gehören dem Charakter in der Party (`passive`, `spellDc`) und gehen nicht in den Kampf. Die Übersicht zeigt sie als „Party at a glance“, sobald etwas eingetragen ist.
- Bogen (`sheet`): Unter Party klappt der Name eines Charakters seinen Bogen auf: oben die wichtigsten Werte als Kästchen, dann Power tokens, Abilities, Attacks, Spells, Features. Ab 900px eigener Breite (Container Query, im Kampf steht er schmal) zwei Spalten, links die Zahlen. Ein offener Bogen nimmt unter Party am PC die volle Breite ein. Abilities sind immer direkt änderbar, so will es der DM, alle anderen Abschnitte haben ein „Edit“. Klasse, Level, HP und XP bleiben im Formular. Im Kampf öffnet „Sheet“ denselben Bogen, am PC im Reiter „Stat block“ (beim Zugwechsel folgt er nur den Monstern, beim Klick auch den Charakteren), am Handy als Dialog. Das Undo nach dem Löschen steht im Abschnitt, weil der allgemeine Hinweis hinter dem Dialog läge.
- Power tokens (Zauberplätze und begrenzte Fähigkeiten, der Name stammt vom Starter-Set „Heroes of the Borderlands“) und Heroic Inspiration (`inspired`) liegen nur am Charakter in der Party. Die Kampfkarte zeigt und ändert genau diesen Stand, kopiert wird er nie. Undo im Kampf nimmt sie deshalb nicht zurück, ein zweiter Tipp genügt. Auf der Karte stehen sie ohne Angriffe und Zauber, die machen sie zu lang.
- Die Anzahl der Tokens kommt aus Klasse und Level (`classes.ts`, Tabellen des SRD 5.2.1) und steigt von selbst, gespeichert ist nur das Verbrauchte (`spent`). Eigene Angaben (`uses`) mit gleichem Namen ersetzen sie, andere sind eigene Tokens. Subklassen, Spezies und Multiclass trägt der DM so ein. Beim Level-up sagt das Formular, was dazukommt (`gainsAt`).
- Rasten und Tokens: „Long rest“ füllt alle auf, auch die Hit Point Dice, Inspiration bleibt. „Short rest“ füllt nach der Regel jeder Fähigkeit auf (`short`: alle oder einer) und geht auch ohne Verletzte.
- Saves, Skills, passive Scores und Spell DC rechnet `sheet.ts` aus dem Bogen. Was der DM selbst einträgt, geht bei passiven Scores und Spell DC vor.
- Abilities (`Abilities.tsx`): je Ability ein Kreis mit − und +, darunter Save und zugehörige Skills als Textzeilen, keine Knöpfe mit Füllfarbe. Vorgabe sind Modifikatoren (+3), auf den Blättern des Starter-Sets stehen keine Scores. Gespeichert wird immer `abilities`, mit `byModifier` zeigt der Bogen keinen Score, weil er erfunden wäre. Saves und Skills werden immer gerechnet, man tippt die Zeile an (geübt, Expertise), bis sie zum Blatt passt. Nach dem Anlegen eines Charakters klappt sein Bogen auf.
- „HP regained on a short rest“ (`restHp`): feste Zahl wie im Starter-Set. Ist sie gesetzt, steht sie schon im Short rest, und Hit Point Dice sind überall ausgeblendet. Arcane Recovery bietet das Formular des Short rest an (freiwillig, Grenze in `recoveryOf`).
- Klassenfähigkeiten sind Regeleinträge aus dem SRD (`CLASS_FEATURES`, Gruppe „Wizard features“). „Features“ zeigt von selbst die der Klasse bis zum Level, nie gespeichert. Subklassen, Spezies und Feats trägt der DM ein, mit Vorschlägen. Der Name eines Tokens öffnet seine Erklärung (`ruleOf`).
- „Prepared 4 of 4“: Die Grenze kommt aus der Klassentabelle (`PREPARED`). Zu viele zeigt die App rot, verbietet sie aber nicht.
- Texte und Karten aus dem Starter-Set nie übernehmen, sie sind nicht frei lizenziert.
- Importierte Dateien sind nicht vertrauenswürdig: Jedes Feld wird in `storage.ts` geprüft, Mengen nur als ganze Zahl von 0 bis `MAX_AMOUNT`. IDs aus Dateien nie als Objektschlüssel verwenden, Texte nie als HTML ausgeben.
- Ist das Backup überfällig (`backupOverdue`, 14 Tage) oder sind Daten unlesbar, zeigt Backup einen Punkt, im Main Menu steht ein Hinweis.
- Daten liegen lokal pro Gerät (localStorage). Kein Server, kein Login. Übertragen per Export/Import.
- Regelstand: DnD 2024 (SRD 5.2.1).
- App-Sprache: Englisch.
- Gewürfelt wird am Tisch, die App würfelt nicht.
- Monsterdaten: Die Kampfwerte (`monsters.json`: Name, AC, HP, Initiative-Bonus, Kreaturentyp für das Icon, Challenge Rating, Einsätze von Legendary Resistance und Legendary Actions, `limits`, `defenses`) sind immer geladen. Die vollen Karten und alle anderen SRD-Texte (`src/data/srd/`) lädt die App erst beim Öffnen. In der Oberfläche steht AC immer vor HP.
- Stat Block: nie in den Kampf kopieren, er läge sonst in allen Undo-Ständen. `cardOf` findet ihn über den Namen, bei umbenannten Monstern über `basedOn`. Im Kampf am PC ein dritter Reiter, der dem Monster am Zug folgt (ist ein Charakter dran, bleibt das letzte stehen) und jedem Klick auf eine Karte, bei Charakteren mit dem Bogen. Den Reiter wechselt das nicht. Am Handy ein Dialog, nur über „Stats“ oder „Sheet“.
- „Add monster“ nimmt einen eingefügten Stat Block an (`statblock.ts`, Aufbau 2024 und 2014) und sagt, was fehlt oder unklar ist, statt zu raten (auch Einträge ohne Beschreibung, manche Quellen nennen nur die Namen). „Edit“ zeigt die Karte wieder als Text (`statBlockText`), so lässt sie sich ergänzen. Die Karte liegt dann als `stats` beim eigenen Monster und gilt vor der aus dem SRD. Der Parser ist daran geprüft, dass er alle SRD-Karten aus reinem Text wieder genauso liest. Beispiele für Tests nur erfinden, nie echte nicht freie Monster.
- Nachschlagen: Monsters ist eine Liste mit Suche und Filter, am PC mit dem Eintrag daneben, am Handy ist der Eintrag eine eigene Ebene. Zauber, Conditions und Items im Text sind antippbar und öffnen sich in `EntryDialog`, ohne die Seite zu verlassen.
- CR steht bei allen Nicht-Spielern auf der Karte und in den Suchvorschlägen. XP leitet die App aus der CR ab (Tabelle aus dem SRD 5.2.1 in `challenge.ts`), ein eigener XP-Wert geht vor (z. B. im Lair). Das XP-Feld von Open5e nicht übernehmen, es ist bei CR 0 oft falsch.
- Mitgeliefert wird nur das SRD 5.2.1. Nicht frei lizenzierte Monster (z. B. Beholder) nie ins öffentliche Repository aufnehmen, der DM speichert sie als eigene Monster lokal.
- Conditions: Textfeld mit Vorschlägen. Neben den offiziellen Conditions sind Buffs (nur SRD-Namen in der Liste) und freier Text erlaubt.
- Verlauf: Undo und Redo, kein Kampfprotokoll. Nur der zuletzt geöffnete Encounter behält sein Undo (30 Stände sind rund 30-mal so groß wie der Kampf selbst), alle anderen nur den letzten Stand. Nach Undo sagt ein Hinweis kurz, was zurückgenommen wurde, und bietet Redo an. Den Text leitet `describeChange` aus zwei Ständen ab, gespeichert wird er nicht.
- Stil „Dunkles Grimoire“: Lederbraun, Knochenweiß, Blutrot für Aktionen, Gold für „am Zug“ und „gewählt“. Zierrat sparsam und nur per CSS, dazu ein sehr dunkles, abstraktes Skelett an der unteren Kante (`Backdrop`: Drachenschädel, Wirbelstacheln, Rippen), das mit dem Boden zu einer Masse verschmilzt. Keine erzählte Szene, keine verteilten Icons, keine Menschenschädel. Buttons und Felder ohne Outline, sie heben sich über die Füllfarbe ab. Schriften werden mitgeliefert, kein Google-Aufruf.
- Combatants erkennt man am runden Token: Icon = Kreaturentyp oder Klasse, Ringfarbe und Streifen am linken Kartenrand = Seite, Nummer bei gleichen Monstern. Typ und Seite stehen immer auch als Text da.
- Kampfliste: Wer dran ist, ist groß und offen, alle anderen sind kompakt und klappen beim Antippen auf, immer nur einer: Der vorige klappt dabei zu, und die angetippte Karte bleibt beim Scrollen stehen. Das Initiative-Feld bleibt immer sichtbar.
- Mehrere Ziele: Die feste Leiste „Affect several targets“ am unteren Rand ist ab zwei Combatants immer sichtbar. Antippen schaltet die Kampfliste in den Zielmodus (pro Karte Full, Half oder Double, „All enemies“ und „All allies“ wählen eine ganze Seite), die Leiste wendet dann Damage, Heal oder Condition auf alle an. Ein Undo nimmt alles zurück.
- Resistances, Immunities und Vulnerabilities stehen auf der Karte beim Schaden (`defensesOf`), sie kommen immer vom Stat Block und liegen nie im Kampf. Die App rechnet sie nicht von selbst ein, weil sie die Schadensart nicht kennt: „Half“ und „Double“ erscheinen, sobald ein Betrag im Feld steht.
- Recharge und X/Day: `limitedUses` liest sie aus den Titeln des Stat Blocks, Zauberlisten bekommen keinen Zähler. Ist eine Recharge-Fähigkeit verbraucht, fragt die Karte am Anfang jedes Zuges nach dem Wurf (Recharged/Not yet), auch zugeklappt.
- Wiederholte Saves: Ein Effekt kann einen Save haben (`save`, DC freiwillig). Die Frage (Saved/Failed) steht ab dem Anfang des Zuges des Ziels da, auch wenn der Save erst am Ende kommt, und bleibt bis zur Antwort.
- Reaction: abhaken auf der Karte, zugeklappt als „Reaction used“, am Anfang des eigenen Zuges ist sie wieder da.
- Concentration: Jeder Treffer erzeugt einen offenen CON save mit DC auf der Karte (Kept/Lost). Bei 0 HP, Incapacitated, Paralyzed, Petrified, Stunned und Unconscious endet sie von selbst. Effekte können an der Concentration eines Wirkers hängen (`heldBy`), dann enden sie mit ihr auf allen Zielen. Concentration neu setzen heißt neuer Zauber.
- Party-HP: HP, Temp HP, Exhaustion und Death Saves der Charaktere bleiben nach dem Kampf erhalten (`syncParty`, gilt auch für Undo und Redo). Beim Öffnen eines Encounters bringen sie ihren aktuellen Stand mit (`openEncounter`), neue Max HP und AC gelten auch in pausierten Kämpfen. Zwischen den Kämpfen ändert man HP und Exhaustion unter Party, „Long rest“ füllt die ganze Gruppe auf und senkt Exhaustion um 1, Tote bleiben tot (`isDead`). Wiederbeleben geht über Heal im Kampf oder „HP now“. Bei 0 HP steht dort „Unconscious, dying“, „Unconscious, stable“ oder „Dead“ (`downState`), ohne bekannte Death Saves „Down“.
- Exhaustion 6 ist tödlich (`exhaust`): Charaktere sind dann tot, Monster besiegt. Wer wiederbelebt wird, hat nach dem SRD eine Stufe weniger.
- Short rest: Der DM trägt die am Tisch erwürfelten HP und die Zahl der Hit Point Dice je Charakter ein, wer 0 HP hat, ist ausgenommen.
- Death Saves: bei 0 HP Dying, Stable oder Dead. Tote werden übersprungen, „Crit“ zählt zwei Fehlschläge, Restschaden ab Max HP tötet sofort.
- Dauer von Effekten: zählt ohne Angabe am Ende des Zuges des Ziels, wahlweise am Anfang oder Ende des Zuges eines anderen (`by`, `at`). Die App zeigt vorher, in welcher Runde der Effekt endet.
- Kampf starten und beenden: „Start“ geht erst, wenn alle eine Initiative haben, sonst springt der Klick ins erste leere Feld. Verstärkung im laufenden Kampf blockiert nicht. „End combat“ legt den Encounter als Finished unter Combats ab, ohne Rückfrage, weil „Resume“ dort alles zurückholt. Es steht bei den Zug-Buttons, am Handy in der Zeile darüber. Vor dem Start leert „Clear list“ die Liste. Sind alle Gegner besiegt, sagt das ein schwebender Hinweis mit XP und bietet „End combat“ an. Von selbst endet der Kampf nie.
- Initiative: Beim Tippen bietet die Karte an, den Wurf für alle gleichen Monster derselben Seite zu übernehmen. Enter gilt nur für das eine.
- Notizen und Zähler hängen am Combatant und gehen beim Duplizieren eines Encounters mit, nicht bei eigenen Monstern. Zähler für Legendary Resistance und Legendary Actions legt die App beim Hinzufügen selbst an, mit den Werten außerhalb des Lairs.
- Ein Encounter ist ein Kampf von der Vorbereitung bis zum Ende. Vorbereiten heißt: öffnen, Monster hinzufügen, nicht starten. „Duplicate“ übernimmt nur die Monster, mit vollen HP.
- XP eines Encounters: besiegte Gegner, geteilt durch alle Spielercharaktere im Kampf, abgerundet. Übrige Gegner (geflohen, ergeben) zählen auf Wunsch mit (`xpForAll`).
- Level und XP der Party: Charaktere haben `level` und `totalXp` (nicht `xp`, das gehört den Monstern). Ohne eigenen Wert gelten die Mindest-XP des Levels. XP kommen nie von selbst an: Nach „End combat“ bietet das Adventure „Award XP“ oder „Not now“ an, am beendeten Encounter geht es auch später. „Take back XP“ und „Resume“ nehmen sie zurück (`awarded`). Von Hand ändert man XP im Party-Reiter, dort gibt es auch XP für die ganze Gruppe (jeder oder geteilt, mit „Take back“).
- XP ohne Lücken: Besiegte Gegner zählen auch, wenn sie aus der Liste entfernt wurden (`Combat.defeated`). Ohne Level zählt `totalXp` nur das seitdem Verdiente, beim Eintragen des Levels kommen dessen Mindest-XP dazu (`xpAtLevel`). „Edit“ hängt an der ID, ein neuer Name benennt also um.
- Das Level steht im Party-Reiter und auf der Karte im Kampf. Es gehört dem Charakter in der Party und wird nicht in den Kampf kopiert (`memberOf`). Fehlt es, steht im Party-Reiter „No level yet“.
- Level-up: Reichen die XP, wird aus „Edit“ beim Charakter „Level up“. Das Level steigt erst beim Speichern, die neuen Max HP trägt der DM ein.
- Schwierigkeit: vor dem Start über der Kampfliste und auf der Karte unter Combats (Low, Moderate, High, Above High nach dem „XP Budget per Character“ des SRD 5.2.1, `levels.ts`). Anders als in den Regeln wiegen die XP mehr, wenn die Gegner in der Überzahl sind: mal (Gegner pro Charakter) hoch 0,7, schwache Gegner neben einem Boss zählen etwa halb. Der Faktor ist an simulierten Kämpfen geeicht. Die vergebenen XP ändert er nicht. Es zählen die Charaktere im Encounter, sonst die erste Gruppe mit Charakteren. Fehlt ein Level, sagt die App, bei wem, statt zu schätzen.
- „Fits the party“ im Reiter Add schlägt vor dem Start Monster vor, die noch in das gewählte Budget passen (`fitting`). Es rechnet mit demselben Faktor wie die Schwierigkeit, deshalb kann trotz übriger XP nichts mehr passen.
- Import fragt nach: „Add“ ergänzt (gleiche ID überschreibt das Adventure, die App nennt es vorher), „Replace everything“ ersetzt alles. Einzelne Adventures haben einen eigenen Export im selben Dateiformat.
- Mehrere Fenster: Ändert ein anderes Fenster die Daten, übernimmt die App dessen Stand (`readForeign`), statt ihn zu überschreiben. Unlesbare Daten legt sie beiseite und bietet sie im Backup-Panel zum Download an.
- Wer als Nächstes dran ist, steht als „Up next“ auf der Karte (nicht in Gold), am PC auch in der Kopfzeile.
- Tasten am PC: N Next turn, P Previous, Ctrl+Z Undo, Ctrl+Y oder Ctrl+Shift+Z Redo, Ctrl+K Suche. In Eingabefeldern und bei offener Suche wirken sie nicht, außer Ctrl+K.
- Offline: Der Build ist als App installierbar und startet ohne Netz (Service Worker). Eine neue Version wird nur im Main Menu angeboten und erst mit „Reload“ aktiv, nie mitten im Kampf. Das Display bleibt an, solange ein Kampf läuft.
- Kopfzeile im Kampf: am PC eine feste Zeile (Navigation links, Runde und wer dran ist in der Mitte, Zug-Buttons rechts), rechts daneben Reiter für Add, Party, Stat block und Loot. Am Handy zwei Zeilen, beim Scrollen bleibt nur die Zug-Zeile, Reiter unten.

## Nicht in Version 1
Sync zwischen Geräten, Spieleransicht, Würfeln.

## Struktur
- `src/domain/` – reine Kampflogik ohne UI, mit Tests
- `src/storage/` – localStorage, Export/Import (Format hat eine Versionsnummer), `srd.ts` lädt die SRD-Texte
- `src/components/` – React-Oberfläche
- `src/data/monsters.json`, `src/data/srd-index.json`, `src/data/srd/` – generiert, nicht von Hand ändern
- `src/data/icons.json` – generiert, nicht von Hand ändern
- `public/` – App-Icons und Manifest
- `scripts/sw.js` – Vorlage des Service Workers; `vite.config.ts` setzt beim Build Version und Dateiliste ein. Im Dev-Server ist er aus.
- `scripts/fetch-srd.mjs` – erzeugt alle SRD-Daten (`npm run fetch-srd`). Es lädt `src/domain/limits.ts`, die Datei darf deshalb zur Laufzeit nichts importieren. Quelle ist das SRD 5.2.1 als Markdown (`downfallx/dnd-5e-srd-markdown`, fester Commit, wortgetreu zum PDF), geprüft gegen Open5e. Bei jeder Abweichung bricht es ab, Ausnahmen stehen mit Begründung im Skript. Nicht `oldmanumby/dnd.srd.5.2.1` nehmen: vertauschte Werte und fremder Text im Glossar.
- `scripts/fetch-icons.mjs` – holt die Icons von game-icons.net (`npm run fetch-icons`). Neue Urheber im README und im Backup-Panel nennen (CC BY 3.0)

## Befehle
- Doppelklick: `start.bat` startet lokal am PC (nur auf diesem Rechner erreichbar). Am Handy die Online-Version nutzen; nie den Dev-Server ins WLAN stellen.
- `npm run dev` – lokal starten
- `npm test` – Tests
- `npm run build` – Typprüfung und Build

Hinweis Windows: Befehle aus `F:\...` (großer Laufwerksbuchstabe) starten, mit `f:\` bricht Vitest ab.

## Regeln
- Antworten an den Nutzer auf Deutsch.
- Kampflogik gehört nach `src/domain/` und bekommt Tests.
- UI-Änderungen in Handy- und Desktop-Breite prüfen.
- IDs über `newId()` erzeugen: `crypto.randomUUID` gibt es über http im WLAN nicht.
- Änderungen am gespeicherten Format müssen alte Daten weiter laden können.
- Online: https://rapsci.github.io/DnD_CombatTracker/ (öffentliches Repository). Jeder Push auf `main` veröffentlicht automatisch, daher nur mit ausdrücklichem OK pushen.
