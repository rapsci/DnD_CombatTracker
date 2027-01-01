import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Monster } from '../domain/monsters'
import type { Ref } from '../domain/srd'
import { EntryView } from './EntryView'
import { Lookup } from './Lookup'

interface Props {
  start: Ref
  ownMonsters: Monster[]
  onClose: () => void
}

/** Schlägt etwas nach, ohne die Stelle zu verlassen, an der man gerade ist. Verweise darin öffnen sich im selben Fenster. */
export function EntryDialog({ start, ownMonsters, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [path, setPath] = useState([start])
  const entry = path[path.length - 1]

  useEffect(() => dialog.current?.showModal(), [])
  useLayoutEffect(() => {
    body.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [entry])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={entry.name}
      onClose={onClose}
      // Der Inhalt füllt den Dialog, ein Klick auf ihn selbst trifft also nur die Fläche daneben
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div>
        <div className="sheet-head">
          {path.length > 1 && (
            <button onClick={() => setPath(path.slice(0, -1))}><span aria-hidden="true">‹</span> {path[path.length - 2].name}</button>
          )}
          <button className="close" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div ref={body} className="sheet-body">
          <Lookup.Provider value={(ref) => setPath([...path, ref])}>
            <EntryView entry={entry} ownMonsters={ownMonsters} />
          </Lookup.Provider>
        </div>
      </div>
    </dialog>
  )
}
