import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AdventureView } from './components/AdventureView'
import { Backdrop } from './components/Backdrop'
import { MainMenu } from './components/MainMenu'
import { useAppUpdate } from './components/useAppUpdate'
import { addAdventure, newAdventure } from './domain/adventures'
import type { AppData } from './domain/types'
import { load, readForeign, save, storedText } from './storage/storage'

/** Offenes Adventure im Browserverlauf, damit "Zurück" am Handy ins Menü führt statt aus der App. */
const adventureInHistory = (): string | null => window.history.state?.adventure ?? null

export function App() {
  const [initial] = useState(() => load(localStorage))
  const [data, setData] = useState(initial.data)
  const [saved, setSaved] = useState(true)
  const [openId, setOpenId] = useState<string | null>(null)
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

  useEffect(() => {
    // Die App startet immer im Menü, auch nach dem Neuladen in einem Adventure
    window.history.replaceState(null, '')
    window.history.scrollRestoration = 'manual'
    const onPopState = () => setOpenId(adventureInHistory())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useLayoutEffect(() => {
    // Klammern nötig: neue Browser geben hier ein Promise zurück, React hielte es für die Aufräumfunktion
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [openId])

  const open = (id: string) => {
    // Bittet den Browser, die Daten bei Platzmangel nicht von sich aus zu löschen
    void navigator.storage?.persist?.().catch(() => {})
    window.history.pushState({ adventure: id }, '')
    setOpenId(id)
  }

  const create = (name: string) => {
    const adventure = newAdventure(name)
    setData((d) => addAdventure(d, adventure))
    open(adventure.id)
  }

  const warnings = (
    <>
      {initial.warning && <p className="warning" role="alert">{initial.warning}</p>}
      {!saved && <p className="warning" role="alert">Could not save. Export a backup before closing this page.</p>}
    </>
  )

  // Ein gelöschtes Adventure kann noch im Browserverlauf stehen, dann bleibt das Menü
  const adventure = data.adventures.find((a) => a.id === openId)
  useEffect(() => {
    // Sonst spränge es ungefragt auf, sobald ein Import es wiederherstellt
    if (openId && !adventure) setOpenId(null)
  }, [openId, adventure])

  return (
    <>
      <Backdrop />
      {adventure ? (
        <AdventureView
          key={adventure.id}
          adventure={adventure}
          data={data}
          setData={setData}
          onClose={() => window.history.back()}
        >
          {warnings}
        </AdventureView>
      ) : (
        <MainMenu data={data} setData={setData} onOpen={open} onCreate={create}>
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
