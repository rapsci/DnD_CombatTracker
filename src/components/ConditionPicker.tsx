import { useId, useState } from 'react'
import { expiryRound, isConcentrating, type Duration } from '../domain/combat'
import { conditionName, searchConditions } from '../domain/conditions'
import type { Combat, Combatant } from '../domain/types'
import { ABILITIES, type Ability } from '../domain/srd'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'

interface Props {
  state: Combat
  /** fehlt, wenn mehrere Ziele gewählt sind */
  target?: Combatant
  onPick: (name: string, duration: Duration) => void
}

export function ConditionPicker({ state, target, onPick }: Props) {
  const [rounds, setRounds] = useState('')
  const [moment, setMoment] = useState<'start' | 'end'>('end')
  /** ID, leer = der eigene Zug des Ziels */
  const [by, setBy] = useState('')
  /** ID dessen, an dessen Concentration der Effekt hängt, leer = an keiner */
  const [heldBy, setHeldBy] = useState('')
  /** Save, der den Effekt in jedem Zug beenden kann, leer = keiner */
  const [ability, setAbility] = useState<Ability | ''>('')
  const [dc, setDc] = useState('')
  const [saveAt, setSaveAt] = useState<'start' | 'end'>('end')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  // -1 = nichts gewählt, damit Enter im leeren Feld nichts setzt
  const [cursor, setCursor] = useState(-1)
  const listId = useId()

  const active = target ? target.conditions.map((k) => k.name) : []
  const hits = searchConditions(text, active)
  const own = conditionName(text, active)
  const options = open ? (own && !hits.includes(own) ? [...hits, own] : hits) : []

  const count = Math.floor(Number(rounds))
  const caster = state.combatants.find((c) => c.id === by)
  const concentrating = state.combatants.filter(isConcentrating)
  const holder = concentrating.find((c) => c.id === heldBy)
  const owner = caster ?? target
  const ends = owner ? expiryRound(state, owner.id, moment, count) : null
  const whose = owner ? `${owner.name}'s` : "each target's"

  const apply = (name: string) => {
    onPick(name, {
      rounds: count,
      ...(caster ? { by } : {}),
      ...(moment === 'start' ? { at: moment } : {}),
      ...(holder ? { heldBy } : {}),
      ...(ability
        ? { save: { ability, ...(Number(dc) > 0 ? { dc: Math.trunc(Number(dc)) } : {}), ...(saveAt === 'start' ? { at: saveAt } : {}) } }
        : {}),
    })
    setAbility('')
    setDc('')
    setSaveAt('end')
    setText('')
    setHeldBy('')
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
      {count > 0 && (
        <div className="row">
          <label className="field">
            <span>Counts at the</span>
            <select value={moment} onChange={(e) => setMoment(e.target.value as 'start' | 'end')}>
              <option value="end">End</option>
              <option value="start">Start</option>
            </select>
          </label>
          <label className="field">
            <span>of the turn of</span>
            <select value={caster ? by : ''} onChange={(e) => setBy(e.target.value)}>
              <option value="">{target ? target.name : 'Each target'}</option>
              {state.combatants.filter((c) => c !== target).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {concentrating.length > 0 && (
        <label className="field">
          <span>Ends with the concentration of</span>
          <select value={holder ? heldBy : ''} onChange={(e) => setHeldBy(e.target.value)}>
            <option value="">Nobody</option>
            {concentrating.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <div className="row">
        <SelectField label="Repeat save" value={ability} onChange={setAbility} options={ABILITIES} none="None" />
        {ability && (
          <>
            <NumberField label="DC" value={dc} onChange={setDc} placeholder="Optional" />
            <label className="field">
              <span>Each turn at the</span>
              <select value={saveAt} onChange={(e) => setSaveAt(e.target.value as 'start' | 'end')}>
                <option value="end">End</option>
                <option value="start">Start</option>
              </select>
            </label>
          </>
        )}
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
      {count > 0 && (
        <small className="hint">
          {ends === null ? 'Counts down' : `Ends in round ${ends},`} at the {moment} of {whose} turn.
        </small>
      )}
    </div>
  )
}
