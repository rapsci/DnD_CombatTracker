# DnD CombatTracker

Combat-Tracker für DnD im Browser, für den Spielleiter (DM). Muss am Handy und am PC gut funktionieren.

## Entscheidungen
- Nur der DM benutzt die App. Keine Spieleransicht.
- Daten liegen lokal pro Gerät (localStorage). Kein Server, kein Login. Übertragen per Export/Import.
- Regelstand: DnD 2024 (SRD 5.2).
- App-Sprache: Englisch.
- Gewürfelt wird am Tisch, die App würfelt nicht.
- Monsterdaten: nur Name, AC, HP, Initiative-Bonus. In der Oberfläche steht AC immer vor HP.
- Mitgeliefert wird nur das SRD 5.2. Nicht frei lizenzierte Monster (z. B. Beholder) nie ins öffentliche Repository aufnehmen, der DM speichert sie als eigene Monster lokal.
- Conditions: Textfeld mit Vorschlägen. Neben den offiziellen Conditions sind Buffs (nur SRD-Namen in der Liste) und freier Text erlaubt.
- Verlauf: nur Undo, kein Kampfprotokoll.

## Nicht in Version 1
Sync zwischen Geräten, Spieleransicht, Statblocks, Würfeln.

## Struktur
- `src/domain/` – reine Kampflogik ohne UI, mit Tests
- `src/storage/` – localStorage, Export/Import (Format hat eine Versionsnummer)
- `src/components/` – React-Oberfläche
- `src/data/monsters.json` – generiert, nicht von Hand ändern
- `scripts/fetch-monsters.mjs` – erzeugt die Monsterdaten aus Open5e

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
