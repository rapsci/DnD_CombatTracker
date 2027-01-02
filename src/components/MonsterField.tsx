import { useId, useState, type Ref } from 'react'
import { crOf } from '../domain/challenge'
import { mergeMonsters, searchMonsters, SRD_MONSTERS, type Monster } from '../domain/monsters'
import type { Side } from '../domain/types'
import { Token } from './Token'

interface Props {
  label: string
  value: string
  /** jeder getippte Buchstabe */
  onText: (text: string) => void
  onPick: (monster: Monster) => void
  ownMonsters: Monster[]
  placeholder?: string
  /** färbt die Tokens in der Liste */
  side?: Side
  /** false = nur ein Textfeld, z. B. für den Namen eines Charakters */
  search?: boolean
  inputRef?: Ref<HTMLInputElement>
}

/** Textfeld, das Monster vorschlägt, eigene zuerst. Freier Text bleibt möglich. */
export function MonsterField({
  label, value, onText, onPick, ownMonsters, placeholder, side = 'enemy', search = true, inputRef,
}: Props) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const hits = open && search ? searchMonsters(mergeMonsters(SRD_MONSTERS, ownMonsters), value) : []

  const pick = (m: Monster) => {
    onPick(m)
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
        ref={inputRef}
        value={value}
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
        // Lostippen ersetzt das zuletzt gewählte Monster
        onFocus={(e) => e.target.select()}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {hits.length > 0 && (
        <ul className="dropdown" id={listId} role="listbox">
          {hits.map((m, i) => (
            <li
              key={m.name}
              role="option"
              aria-selected={i === cursor}
              ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
              // verhindert, dass onBlur die Liste vor dem Klick schließt
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault()
                pick(m)
              }}
            >
              <Token c={{ ...m, kind: 'monster', side }} />
              <span>{m.name}</span>
              <small>{ownMonsters.includes(m) && 'Own · '}AC {m.ac} · HP {m.hp}{crOf(m) && ` · CR ${crOf(m)}`}</small>
            </li>
          ))}
        </ul>
      )}
    </label>
  )
}
