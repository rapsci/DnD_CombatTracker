import { useId, useState } from 'react'
import { conditionName, searchConditions } from '../domain/conditions'
import { NumberField } from './NumberField'

interface Props {
  /** Namen, die schon gesetzt sind */
  active?: string[]
  onPick: (name: string, rounds: number) => void
}

export function ConditionPicker({ active = [], onPick }: Props) {
  const [rounds, setRounds] = useState('')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  // -1 = nichts gewählt, damit Enter im leeren Feld nichts setzt
  const [cursor, setCursor] = useState(-1)
  const listId = useId()

  const hits = searchConditions(text, active)
  const own = conditionName(text, active)
  const options = open ? (own && !hits.includes(own) ? [...hits, own] : hits) : []

  const apply = (name: string) => {
    onPick(name, Math.floor(Number(rounds)))
    setText('')
    setRounds('')
    setCursor(-1)
    setOpen(false)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' && !open) setOpen(true)
    else if (!options.length) return
    else if (e.key === 'ArrowDown') setCursor((cursor + 1) % options.length)
    else if (e.key === 'ArrowUp') setCursor(cursor <= 0 ? options.length - 1 : cursor - 1)
    else if (e.key === 'Enter' && options[cursor]) apply(options[cursor])
    else if (e.key === 'Escape') setOpen(false)
    else return
    e.preventDefault()
  }

  return (
    <div className="panel-inline">
      <div className="row">
        <NumberField label="Rounds" value={rounds} onChange={setRounds} placeholder="No entry = ∞" />
        <label className="field">
          <span>Condition or effect</span>
          <input
            value={text}
            placeholder="Type to search"
            maxLength={40}
            autoComplete="off"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-activedescendant={options[cursor] ? `${listId}-${cursor}` : undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value)
              setOpen(true)
              setCursor(e.target.value.trim() ? 0 : -1)
            }}
            onBlur={() => {
              setOpen(false)
              setCursor(text.trim() ? 0 : -1)
            }}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>
      {options.length > 0 && (
        <ul className="dropdown inline" id={listId} role="listbox">
          {options.map((name, i) => (
            <li
              key={name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === cursor}
              ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
              // verhindert, dass onBlur die Liste vor dem Klick schließt
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(name)}
            >
              <span>{hits.includes(name) ? name : `Add "${name}"`}</span>
              {active.includes(name) && <small>active</small>}
            </li>
          ))}
        </ul>
      )}
      <small className="hint">Counts down at the end of the affected creature's turn.</small>
    </div>
  )
}
