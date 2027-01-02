import { useState } from 'react'
import { addCounter, MAX_USES, removeCounter, setNote } from '../domain/combat'
import type { Combat, Combatant, Counter } from '../domain/types'
import { NumberField } from './NumberField'

const REFILLS: Record<'never' | 'turn' | 'four' | 'five' | 'six', [label: string, part: Partial<Counter>]> = {
  never: ['Not in this combat', {}],
  turn: ['Each turn', { eachTurn: true }],
  four: ['Recharge 4–6', { recharge: 4 }],
  five: ['Recharge 5–6', { recharge: 5 }],
  six: ['Recharge 6', { recharge: 6 }],
}

interface Props {
  c: Combatant
  change: (fn: (c: Combat) => Combat) => void
  /** Charaktere der Party haben ihre Tokens auf dem Bogen, eine zweite Art im Kampf wäre verwirrend */
  noteOnly?: boolean
}

/** Notiz und Zähler anlegen; abgehakt werden die Zähler auf der Karte. */
export function NotesPanel({ c, change, noteOnly }: Props) {
  const [note, setText] = useState(c.note ?? '')
  const [name, setName] = useState('')
  const [uses, setUses] = useState('3')
  const [refill, setRefill] = useState<keyof typeof REFILLS>('never')
  const max = Math.trunc(Number(uses))
  const ready = name.trim() !== '' && max > 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    change((s) => addCounter(s, c.id, { name: name.trim(), max, ...REFILLS[refill][1] }))
    setName('')
    setRefill('never')
  }

  return (
    <div className="panel-inline">
      <label className="field">
        <span>Note</span>
        <input
          value={note}
          maxLength={120}
          placeholder="e.g. Flees at 10 HP"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => change((s) => setNote(s, c.id, note))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {!noteOnly && <form className="form" onSubmit={submit}>
        <div className="row counter-fields">
          <label className="field">
            <span>Limited uses</span>
            <input
              value={name}
              maxLength={40}
              placeholder="e.g. Legendary Resistance"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <NumberField label={`Uses (1–${MAX_USES})`} value={uses} onChange={setUses} />
        </div>
        <div className="row">
          <label className="field">
            <span>Refills</span>
            <select value={refill} onChange={(e) => setRefill(e.target.value as keyof typeof REFILLS)}>
              {Object.entries(REFILLS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!ready}>Add uses</button>
        </div>
      </form>}
      {c.counters && (
        <div className="chips">
          {c.counters.map((k) => (
            <button key={k.name} className="chip" title="Remove" onClick={() => change((s) => removeCounter(s, c.id, k.name))}>
              {k.name} ✕
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
