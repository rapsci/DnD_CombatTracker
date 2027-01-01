import { useState } from 'react'
import { addCounter, MAX_USES, removeCounter, setNote } from '../domain/combat'
import type { Combat, Combatant } from '../domain/types'
import { NumberField } from './NumberField'

interface Props {
  c: Combatant
  change: (fn: (c: Combat) => Combat) => void
}

/** Notiz und Zähler anlegen; abgehakt werden die Zähler auf der Karte. */
export function NotesPanel({ c, change }: Props) {
  const [note, setText] = useState(c.note ?? '')
  const [name, setName] = useState('')
  const [uses, setUses] = useState('3')
  const [eachTurn, setEachTurn] = useState(false)
  const max = Math.trunc(Number(uses))
  const ready = name.trim() !== '' && max > 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    change((s) => addCounter(s, c.id, { name: name.trim(), max, ...(eachTurn ? { eachTurn } : {}) }))
    setName('')
    setEachTurn(false)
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
      <form className="form" onSubmit={submit}>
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
          <label className="check">
            <input type="checkbox" checked={eachTurn} onChange={(e) => setEachTurn(e.target.checked)} />
            Refills each turn
          </label>
          <button type="submit" disabled={!ready}>Add uses</button>
        </div>
      </form>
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
