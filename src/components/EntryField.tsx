import { useId, useState } from 'react'
import { searchByName } from '../domain/search'
import type { Ref } from '../domain/srd'
import { Icon } from './Icon'

export interface KnownEntry extends Ref {
  kind: 'item' | 'gear' | 'spell' | 'rule'
  info: string
}

const MAX_HITS = 8

interface Props<T extends KnownEntry> {
  label: string
  value: string
  /** jeder getippte Buchstabe */
  onText: (text: string) => void
  onPick: (entry: T) => void
  known: readonly T[]
  placeholder: string
  maxLength: number
}

/** Textfeld, das Einträge aus dem SRD vorschlägt. Freier Text bleibt möglich. */
export function EntryField<T extends KnownEntry>({ label, value, onText, onPick, known, placeholder, maxLength }: Props<T>) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const hits = open && value.trim().length > 1 ? searchByName(known, value).slice(0, MAX_HITS) : []

  const pick = (hit: T) => {
    onPick(hit)
    setOpen(false)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits.length) return
    if (e.key === 'ArrowDown') setCursor((cursor + 1) % hits.length)
    else if (e.key === 'ArrowUp') setCursor((cursor - 1 + hits.length) % hits.length)
    else if (e.key === 'Enter') pick(hits[cursor] ?? hits[0])
    else if (e.key === 'Escape') setOpen(false)
    else return
    e.preventDefault()
  }

  return (
    <label className="field combobox">
      <span>{label}</span>
      <input
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={hits.length > 0}
        aria-controls={listId}
        onChange={(e) => {
          onText(e.target.value)
          setOpen(true)
          setCursor(0)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {hits.length > 0 && (
        <ul className="dropdown" id={listId} role="listbox">
          {hits.map((hit, i) => (
            <li
              key={`${hit.kind}/${hit.name}`}
              role="option"
              aria-selected={i === cursor}
              // verhindert, dass onBlur die Liste vor dem Klick schließt
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault()
                pick(hit)
              }}
            >
              <span className="symbol"><Icon name={hit.kind === 'rule' ? 'rules' : hit.kind} /></span>
              <span className="entry"><strong>{hit.name}</strong><small>{hit.info}</small></span>
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}
