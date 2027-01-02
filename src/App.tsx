import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { AdventureView } from './components/AdventureView'
import { Backdrop } from './components/Backdrop'
import { DialogFrame } from './components/DialogFrame'
import { DiceRoller } from './components/DiceRoller'
import { EncounterView } from './components/EncounterView'
import { EntryDialog } from './components/EntryDialog'
import { Lookup } from './components/Lookup'
import { MainBar } from './components/MainBar'
import { MainMenu } from './components/MainMenu'
import { MonstersPage } from './components/MonstersPage'
import { BackupPage, DicePage } from './components/Pages'
import { Remove } from './components/Remove'
import { RulesPage } from './components/RulesPage'
import { SearchDialog } from './components/SearchDialog'
import { useAppUpdate } from './components/useAppUpdate'
import { useShortcuts } from './components/useShortcuts'
import { useWide } from './components/useWide'
import { addAdventure, newAdventure, updateAdventure } from './domain/adventures'
import { startPool } from './domain/dice'
import { openEncounter } from './domain/encounters'
import type { Hit } from './domain/find'
import { depthOf, pathTo, type Place } from './domain/places'
import type { Ref } from './domain/srd'
import type { Adventure, AppData } from './domain/types'
import { backupOverdue, load, readForeign, save, storedText, unreadableText } from './storage/storage'

/** Liegt im Browserverlauf, damit "Zurück" am Handy eine Ebene höher führt statt aus der App. */
const placeInHistory = (): Place => {
  const state = window.history.state
  return state?.adventure || state?.page ? state : null
}

/** So lange lässt sich Gelöschtes zurückholen, in Millisekunden */
const REMOVED_TIME = 10_000

export function App() {
  const [initial] = useState(() => load(localStorage))
  const [data, setData] = useState(initial.data)
  const [saved, setSaved] = useState(true)
  const [place, setPlace] = useState<Place>(null)
  /** gerade beendeter Encounter, für den das Adventure die XP anbietet */
  const [ended, setEnded] = useState<string | null>(null)
  const update = useAppUpdate()
  const wide = useWide()
  const [searching, setSearching] = useState(false)
  const search = () => setSearching(true)
  /** nachgeschlagen, ohne die Seite zu verlassen */
  const [lookup, setLookup] = useState<Ref | null>(null)
  /** Die Auswahl der Würfel bleibt, bis die App neu lädt */
  const [pool, setPool] = useState(startPool)
  const [dicing, setDicing] = useState(false)
  useShortcuts({ 'ctrl+k': search })
  /** Das letzte Backup steht nicht in den Daten, ein Export zeichnet die App deshalb eigens neu */
  const [, onBackup] = useReducer((n: number) => n + 1, 0)
  /** Stand vor und nach dem letzten Löschen. Hat sich seitdem etwas geändert, lässt es sich nicht mehr zurücknehmen. */
  const [removed, setRemoved] = useState<{ name: string; hint?: string; before: AppData; after: AppData } | null>(null)
  const latest = useRef(data)
  useLayoutEffect(() => {
    latest.current = data
  })
  const remove = useCallback((name: string, fn: (d: AppData) => AppData, hint?: string) => {
    const before = latest.current
    const after = fn(before)
    setData(after)
    setRemoved({ name, hint, before, after })
  }, [])
  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), REMOVED_TIME)
    return () => clearTimeout(timer)
  }, [removed])
  const restore = () => {
    // Kopie: Kam der alte Stand aus einem anderen Fenster, hielte die App ihn sonst für schon gespeichert
    if (removed) setData({ ...removed.before })
    setRemoved(null)
  }
  const attention = backupOverdue(localStorage, data, Date.now()) || unreadableText(localStorage) !== null

  /** Text im Speicher, den dieses Fenster kennt. Weicht er ab, hat ein anderes Fenster geschrieben. */
  const known = useRef<string | null>(null)
  /** Stand aus einem anderen Fenster; zurückschreiben würde die Fenster gegenseitig anstoßen */
  const adopted = useRef<AppData | null>(null)

  useEffect(() => {
    const text = data === adopted.current ? known.current : save(localStorage, data)
    // Schlägt es fehl, bleibt der alte Text bekannt, sonst sähe er aus wie der eines anderen Fensters
    known.current = text ?? known.current ?? storedText(localStorage)
    setSaved(text !== null)
  }, [data])

  useEffect(() => {
    const sync = () => {
      const foreign = readForeign(localStorage, known.current)
      if (!foreign) return
      known.current = foreign.text
      adopted.current = foreign.data
      setData(foreign.data)
    }
    // Am Handy gehen die Meldungen verloren, solange die App im Hintergrund liegt
    const onVisible = () => document.visibilityState === 'visible' && sync()
    window.addEventListener('storage', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  /** Auch "Vorwärts" im Browser öffnet einen Encounter, dann gilt ebenso der aktuelle Stand der Party. */
  const show = (next: Place) => {
    const { adventure, encounter } = next ?? {}
    if (adventure && encounter) setData((d) => updateAdventure(d, adventure, (a) => openEncounter(a, encounter)))
    if (!adventure || encounter) setEnded(null)
    setLookup(null)
    setDicing(false)
    setPlace(next)
  }

  /** Zählt die Sprünge, damit auch derselbe Bereich neu aufgeht, z. B. bei einem anderen Charakter */
  const [jumps, setJumps] = useState(0)
  /** Ziel eines Sprungs, solange der Browser noch ins Main Menu zurückgeht */
  const jump = useRef<{ to: Place } | null>(null)
  const arrive = (to: Place) => {
    for (const level of pathTo(to)) window.history.pushState(level, '')
    setJumps((n) => n + 1)
    show(to)
  }
  /** Springt von überall überallhin. Der Verlauf beginnt dabei neu, damit "Zurück" auch danach eine Ebene höher führt. */
  const go = (to: Place) => {
    const depth = depthOf(placeInHistory())
    if (!depth) return arrive(to)
    jump.current = { to }
    window.history.go(-depth)
  }

  useEffect(() => {
    // Die App startet immer im Menü, auch nach dem Neuladen in einem Adventure
    window.history.replaceState(null, '')
    window.history.scrollRestoration = 'manual'
    const onPopState = () => {
      const target = jump.current
      jump.current = null
      if (target) arrive(target.to)
      else show(placeInHistory())
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useLayoutEffect(() => {
    // Klammern nötig: neue Browser geben hier ein Promise zurück, React hielte es für die Aufräumfunktion
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [place?.page, place?.section, place?.adventure, place?.area, place?.encounter])

  const open = (next: NonNullable<Place>) => {
    // Bittet den Browser, die Daten bei Platzmangel nicht von sich aus zu löschen
    void navigator.storage?.persist?.().catch(() => {})
    // Aus der Übersicht direkt in einen Kampf: Auch die Combats dazwischen kommen in den Verlauf, sonst stimmt depthOf nicht
    for (const level of pathTo(next).slice(depthOf(placeInHistory()))) window.history.pushState(level, '')
    show(next)
  }

  /** Öffnet einen Eintrag der Seite. Der nächste ersetzt ihn, "Zurück" führt also immer zur Liste. */
  const select = (entry: string) => {
    if (!place?.page) return
    const next = { ...place, entry }
    if (place.entry) window.history.replaceState(next, '')
    else window.history.pushState(next, '')
    show(next)
  }
  const back = () => window.history.back()

  /** Im Adventure und im Kampf öffnet sich Nachgeschlagenes darüber, damit man seine Stelle nicht verliert. */
  const pick = (hit: Hit) => ('entry' in hit && place?.adventure ? setLookup(hit.entry) : go(hit.place))

  /** Ebenso die Würfel */
  const goOrDice = (to: Place) => (to?.page === 'dice' && place?.adventure ? setDicing(true) : go(to))

  const create = (name: string) => {
    const adventure = newAdventure(name)
    setData((d) => addAdventure(d, adventure))
    open({ adventure: adventure.id })
  }

  const warnings = (
    <>
      {initial.warning && <p className="warning" role="alert">{initial.warning}</p>}
      {!saved && <p className="warning" role="alert">Could not save. Export a backup before closing this page.</p>}
    </>
  )

  // Gelöschtes oder Beendetes kann noch im Browserverlauf stehen, dann bleibt die Ebene darüber
  const adventure = data.adventures.find((a) => a.id === place?.adventure)
  const encounter = adventure?.encounters.find((e) => e.id === place?.encounter && !e.finished)
  useEffect(() => {
    // Sonst spränge es ungefragt auf, sobald ein Import es wiederherstellt
    if (place?.adventure && !adventure) setPlace(null)
    else if (place?.adventure && place.encounter && !encounter) setPlace({ adventure: place.adventure, area: 'combats' })
  }, [place, adventure, encounter])

  return (
    <Lookup.Provider value={setLookup}>
    <Remove.Provider value={remove}>
      <Backdrop />
      {/* Am Handy haben Adventure und Kampf ihre eigene Kopfzeile und eigene Reiter */}
      {(wide || !adventure) && (
        <MainBar place={place} adventures={data.adventures} attention={attention} onGo={goOrDice} onSearch={search} />
      )}
      {dicing && (
        <DialogFrame label="Dice" back={<h2>Dice</h2>} onClose={() => setDicing(false)}>
          <DiceRoller pool={pool} setPool={setPool} />
        </DialogFrame>
      )}
      {searching && <SearchDialog data={data} onPick={pick} onClose={() => setSearching(false)} />}
      {lookup && (
        <EntryDialog
          key={`${lookup.kind}/${lookup.name}`}
          start={lookup}
          ownMonsters={data.monsters}
          onClose={() => setLookup(null)}
        />
      )}
      {adventure && encounter ? (
        <EncounterView
          key={encounter.id}
          adventure={adventure}
          encounter={encounter}
          data={data}
          setData={setData}
          onEnd={() => setEnded(encounter.id)}
          onSearch={search}
          onDice={() => setDicing(true)}
          onClose={back}
        >
          {warnings}
        </EncounterView>
      ) : adventure ? (
        <AdventureView
          key={adventure.id}
          adventure={adventure}
          ownMonsters={data.monsters}
          area={place?.area}
          focus={place?.focus}
          jumps={jumps}
          setAdventure={(fn: (a: Adventure) => Adventure) => setData((d) => updateAdventure(d, adventure.id, fn))}
          ended={adventure.encounters.find((e) => e.id === ended)}
          onEnded={() => setEnded(null)}
          onArea={(area, id) => go({ adventure: adventure.id, area, focus: id })}
          onOpen={(id) => open({ adventure: adventure.id, encounter: id })}
          onSearch={search}
          onDice={() => setDicing(true)}
          onClose={back}
        >
          {warnings}
        </AdventureView>
      ) : place?.page === 'monsters' ? (
        <MonstersPage data={data} setData={setData} entry={place.entry} onSelect={select} onBack={back}>{warnings}</MonstersPage>
      ) : place?.page === 'rules' ? (
        <RulesPage
          section={place.section}
          onSection={(section) => go({ page: 'rules', section })}
          ownMonsters={data.monsters}
          entry={place.entry}
          onSelect={select}
          onBack={back}
        >
          {warnings}
        </RulesPage>
      ) : place?.page === 'dice' ? (
        <DicePage pool={pool} setPool={setPool}>{warnings}</DicePage>
      ) : place?.page === 'backup' ? (
        <BackupPage data={data} setData={setData} onBackup={onBackup}>{warnings}</BackupPage>
      ) : (
        <MainMenu
          data={data}
          setData={setData}
          onOpen={(id) => open({ adventure: id })}
          onCreate={create}
          onBackup={attention ? () => go({ page: 'backup' }) : undefined}
        >
          {warnings}
          {/* nur hier, im Kampf soll nichts dazwischenkommen */}
          {update && (
            <p className="update" role="status">
              A new version is ready. <button onClick={update}>Reload</button>
            </p>
          )}
        </MainMenu>
      )}
      <div className="toast removed" role="status">
        {removed?.after === data && (
          <>
            <span>Deleted: <strong>{removed.name}</strong>{removed.hint && <small>{removed.hint}</small>}</span>
            <button onClick={restore}>Undo</button>
          </>
        )}
      </div>
    </Remove.Provider>
    </Lookup.Provider>
  )
}
