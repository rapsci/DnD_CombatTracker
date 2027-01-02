import { useLayoutEffect, useRef, useState } from 'react'
import type { Monster } from '../domain/monsters'
import type { Ref } from '../domain/srd'
import { DialogFrame } from './DialogFrame'
import { EntryView } from './EntryView'
import { Lookup } from './Lookup'

interface Props {
  start: Ref
  ownMonsters: Monster[]
  onClose: () => void
}

/** Schlägt etwas nach, ohne die Stelle zu verlassen, an der man gerade ist. Verweise darin öffnen sich im selben Fenster. */
export function EntryDialog({ start, ownMonsters, onClose }: Props) {
  const body = useRef<HTMLDivElement>(null)
  const [path, setPath] = useState([start])
  const entry = path[path.length - 1]

  useLayoutEffect(() => {
    body.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [entry])

  return (
    <DialogFrame
      label={entry.name}
      bodyRef={body}
      onClose={onClose}
      back={path.length > 1 && (
        <button onClick={() => setPath(path.slice(0, -1))}><span aria-hidden="true">‹</span> {path[path.length - 2].name}</button>
      )}
    >
      <Lookup.Provider value={(ref) => setPath([...path, ref])}>
        <EntryView entry={entry} ownMonsters={ownMonsters} />
      </Lookup.Provider>
    </DialogFrame>
  )
}
