import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AdventureOverview } from './components/AdventureOverview'
import { Backdrop } from './components/Backdrop'
import { EncounterView } from './components/EncounterView'
import { MainMenu } from './components/MainMenu'
import { useAppUpdate } from './components/useAppUpdate'
import { addAdventure, newAdventure, updateAdventure } from './domain/adventures'
import { openEncounter } from './domain/encounters'
import type { Adventure, AppData } from './domain/types'
import { load, readForeign, save, storedText } from './storage/storage'

/** Was offen ist; null = Main Menu, ohne encounter die Übersicht des Adventures */
type Place = { adventure: string; encounter?: string } | null

/** Liegt im Browserverlauf, damit "Zurück" am Handy eine Ebene höher führt statt aus der App. */
const placeInHistory = (): Place => (window.history.state?.adventure ? window.history.state : null)

export function App() {
  const [initial] = useState(() => load(localStorage))
  const [data, setData] = useState(initial.data)
  const [saved, setSaved] = useState(true)
  const [place, setPlace] = useState<Place>(null)
  /** gerade beendeter Encounter, für den die Übersicht die XP anbietet */
  const [ended, setEnded] = useState<string | null>(null)
  const update = useAppUpdate()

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
    if (!next || encounter) setEnded(null)
    setPlace(next)
  }

  useEffect(() => {
    // Die App startet immer im Menü, auch nach dem Neuladen in einem Adventure
    window.history.replaceState(null, '')
    window.history.scrollRestoration = 'manual'
    const onPopState = () => show(placeInHistory())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useLayoutEffect(() => {
    // Klammern nötig: neue Browser geben hier ein Promise zurück, React hielte es für die Aufräumfunktion
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [place?.adventure, place?.encounter])

  const open = (next: NonNullable<Place>) => {
    // Bittet den Browser, die Daten bei Platzmangel nicht von sich aus zu löschen
    void navigator.storage?.persist?.().catch(() => {})
    window.history.pushState(next, '')
    show(next)
  }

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
    if (place && !adventure) setPlace(null)
    else if (place?.encounter && !encounter) setPlace({ adventure: place.adventure })
  }, [place, adventure, encounter])

  return (
    <>
      <Backdrop />
      {adventure && encounter ? (
        <EncounterView
          key={encounter.id}
          adventure={adventure}
          encounter={encounter}
          data={data}
          setData={setData}
          onEnd={() => setEnded(encounter.id)}
          onClose={() => window.history.back()}
        >
          {warnings}
        </EncounterView>
      ) : adventure ? (
        <AdventureOverview
          key={adventure.id}
          adventure={adventure}
          setAdventure={(fn: (a: Adventure) => Adventure) => setData((d) => updateAdventure(d, adventure.id, fn))}
          data={data}
          setData={setData}
          ended={adventure.encounters.find((e) => e.id === ended)}
          onOpen={(id) => open({ adventure: adventure.id, encounter: id })}
          onClose={() => window.history.back()}
        >
          {warnings}
        </AdventureOverview>
      ) : (
        <MainMenu data={data} setData={setData} onOpen={(id) => open({ adventure: id })} onCreate={create}>
          {warnings}
          {/* nur hier, im Kampf soll nichts dazwischenkommen */}
          {update && (
            <p className="update" role="status">
              A new version is ready. <button onClick={update}>Reload</button>
            </p>
          )}
        </MainMenu>
      )}
    </>
  )
}
