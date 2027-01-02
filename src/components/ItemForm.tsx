import { useState } from 'react'
import { newId } from '../domain/id'
import { clampAmount, countOf, readCost } from '../domain/loot'
import { refOf, SRD_INDEX } from '../domain/srd'
import type { LootItem } from '../domain/types'
import { EntryField, type KnownEntry } from './EntryField'
import { NumberField } from './NumberField'
import { useSrd } from './useSrd'

export const MAX_NAME = 80
export const MAX_NOTE = 500

type Entry = NonNullable<LootItem['entry']>

/** Alles, was es im SRD zu finden oder zu kaufen gibt */
const KNOWN: (KnownEntry & Entry)[] = [
  ...SRD_INDEX.items.map(([name, info]) => ({ kind: 'item' as const, name, info })),
  ...SRD_INDEX.gear.map(([name, info]) => ({ kind: 'gear' as const, name, info })),
]

interface Props {
  /** zum Bearbeiten, fehlt beim Anlegen */
  start?: LootItem
  onSave: (item: LootItem) => void
  onCancel?: () => void
  /** Teil eines größeren Formulars: meldet, ob noch etwas ungespeichert dasteht */
  onDraft?: (pending: boolean) => void
}

/** Ein Gegenstand: aus dem SRD gewählt oder frei benannt */
export function ItemForm({ start, onSave, onCancel, onDraft }: Props) {
  const [name, setName] = useState(start?.name ?? '')
  const [entry, setEntry] = useState(start?.entry)
  const [count, setCount] = useState(start ? String(countOf(start)) : '1')
  const [worth, setWorth] = useState(start?.worth === undefined ? '' : String(start.worth / 100))
  const [note, setNote] = useState(start?.note ?? '')
  const gear = useSrd('gear')

  /** Preis in Kupfer, nur Ausrüstung hat einen festen */
  const costOf = (e: Entry | undefined) =>
    e?.kind === 'gear' ? readCost(gear?.find((g) => g.name === e.name)?.cost ?? '') : undefined

  const pick = ({ kind, name: picked }: Entry) => {
    const cost = costOf({ kind, name: picked })
    setName(picked)
    setEntry({ kind, name: picked })
    setWorth(cost === undefined ? '' : String(cost / 100))
  }

  const type = (text: string) => {
    setName(text)
    onDraft?.(text.trim() !== '')
    // Ein neuer Name für etwas Gewähltes behält dessen Beschreibung, erst ein leeres Feld fängt von vorn an
    if (!text.trim()) setEntry(undefined)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = name.trim()
    if (!title) return
    const exact = entry ?? (refOf(title, 'item', 'gear') as Entry | undefined)
    const n = Math.max(1, clampAmount(Number(count)))
    // Ausgeschrieben statt gewählt: Der Preis gilt trotzdem. Beim Bearbeiten hat der DM das Feld geleert.
    const value = worth.trim() ? clampAmount(Math.round(Number(worth) * 100)) : start || entry ? undefined : costOf(exact)
    onSave({
      id: start?.id ?? newId(), name: title,
      ...(n > 1 ? { count: n } : {}), ...(exact ? { entry: exact } : {}),
      ...(value !== undefined ? { worth: value } : {}),
      ...(note.trim() ? { note: note.trim() } : {}), ...(start?.attuned ? { attuned: true } : {}),
    })
    if (start) return
    setName('')
    setEntry(undefined)
    setCount('1')
    setWorth('')
    setNote('')
    onDraft?.(false)
  }

  return (
    <form className="form" onSubmit={submit}>
      <EntryField
        label="Item" value={name} onText={type} onPick={pick} known={KNOWN} maxLength={MAX_NAME}
        placeholder="Type to search or name your own"
      />
      {entry && entry.name !== name.trim() && (
        <div className="given">
          <small>Uses the description of {entry.name}.</small>
          <button type="button" onClick={() => setEntry(undefined)}>Remove</button>
        </div>
      )}
      <div className="row">
        <NumberField label="Count" value={count} onChange={setCount} />
        <NumberField label="Worth each (GP)" value={worth} onChange={setWorth} placeholder="Unknown" decimal />
      </div>
      <label className="field">
        <span>Note</span>
        <input value={note} maxLength={MAX_NOTE} placeholder="e.g. Engraved with a raven" onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="row">
        <button type="submit" className={onDraft ? undefined : 'primary'} disabled={!name.trim()}>{start ? 'Save item' : 'Add item'}</button>
        {onCancel && <button type="button" onClick={onCancel}>{start ? 'Cancel' : 'Close'}</button>}
      </div>
    </form>
  )
}
