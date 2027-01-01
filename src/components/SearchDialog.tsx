import { useEffect, useId, useRef, useState } from 'react'
import { findAnything, type Hit } from '../domain/find'
import type { Place } from '../domain/places'
import type { AppData } from '../domain/types'
import { Icon } from './Icon'
import { Token } from './Token'

interface Props {
  data: AppData
  onGo: (place: Place) => void
  onClose: () => void
}

const KINDS = { adventure: 'Adventure', encounter: 'Encounter', character: 'Character', monster: 'My monster' }

const symbol = (hit: Hit) =>
  hit.kind === 'character' ? <Token c={hit.member} />
  : hit.kind === 'monster' ? <Token c={{ ...hit.monster, kind: 'monster' }} />
  : <span className="symbol"><Icon name={hit.kind === 'adventure' ? 'book' : 'fighter'} /></span>

/** Springt zu allem, was der DM angelegt hat. Am Handy füllt sie den Schirm. */
export function SearchDialog({ data, onGo, onClose }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const hits = findAnything(data, query)

  useEffect(() => {
    dialog.current?.showModal()
    input.current?.focus()
  }, [])

  const pick = (hit: Hit) => {
    dialog.current?.close()
    onGo(hit.place)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits.length) return
    if (e.key === 'ArrowDown') setCursor((cursor + 1) % hits.length)
    else if (e.key === 'ArrowUp') setCursor((cursor - 1 + hits.length) % hits.length)
    else if (e.key === 'Enter') pick(hits[cursor] ?? hits[0])
    else return
    e.preventDefault()
  }

  return (
    <dialog
      ref={dialog}
      className="search"
      aria-label="Search"
      onClose={onClose}
      // Der Inhalt füllt den Dialog, ein Klick auf ihn selbst trifft also nur die Fläche daneben
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div>
        <div className="row">
          <input
            ref={input}
            value={query}
            placeholder="Search…"
            aria-label="Search"
            autoComplete="off"
            enterKeyHint="go"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={id}
            aria-activedescendant={hits.length ? `${id}-${cursor}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(0)
            }}
            onKeyDown={onKeyDown}
          />
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {hits.length > 0 ? (
          <ul className="dropdown" id={id} role="listbox">
            {hits.map((hit, i) => (
              <li
                key={hit.key}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === cursor}
                ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
                onClick={() => pick(hit)}
              >
                {symbol(hit)}
                <span className="entry">
                  <strong>{hit.name}</strong>
                  <small>{KINDS[hit.kind]}{'adventure' in hit && ` · ${hit.adventure}`}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint" role="status">
            {query.trim()
              ? 'Nothing found. The bundled SRD monsters are in the search under "Add" in an encounter.'
              : 'Finds your adventures, encounters, characters and monsters.'}
          </p>
        )}
      </div>
    </dialog>
  )
}
