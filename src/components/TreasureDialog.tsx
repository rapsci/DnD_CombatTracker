import { useEffect, useRef, useState } from 'react'
import { newId } from '../domain/id'
import { addItem, lootOf } from '../domain/loot'
import type { Adventure, Treasure } from '../domain/types'
import { CoinFields, coinTexts, readCoins } from './CoinFields'
import { ItemForm, MAX_NAME, MAX_NOTE } from './ItemForm'
import { number } from './text'

interface Props {
  adventure: Adventure
  /** zum Bearbeiten, fehlt beim Anlegen */
  start?: Treasure
  /** gehört fest zu diesem Encounter oder dieser Quest */
  only?: Pick<Treasure, 'encounter' | 'quest'>
  onSave: (treasure: Treasure) => void
  onClose: () => void
}

/** Bereitet Loot vor, den die Gruppe später findet */
export function TreasureDialog({ adventure, start, only, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const fallback = `Treasure ${lootOf(adventure).treasures.length + 1}`
  const [name, setName] = useState(start?.name ?? '')
  const [note, setNote] = useState(start?.note ?? '')
  // Ein inzwischen gelöschter Encounter zählt nicht mehr
  const [encounter, setEncounter] = useState(adventure.encounters.find((e) => e.id === start?.encounter)?.id ?? '')
  const [coins, setCoins] = useState(() => coinTexts(start?.coins ?? {}))
  const [items, setItems] = useState(start?.items ?? [])
  const [draft, setDraft] = useState(false)
  useEffect(() => dialog.current?.showModal(), [])

  const save = () => {
    onSave({
      id: start?.id ?? newId(), name: name.trim() || fallback, coins: readCoins(coins), items,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(only ?? { ...(start?.quest ? { quest: start.quest } : {}), ...(encounter ? { encounter } : {}) }),
    })
    dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="sheet" aria-label={start ? `Edit ${start.name}` : 'Prepare treasure'} onClose={onClose}>
      <div>
        <div className="sheet-head">
          <h2>{start ? 'Edit treasure' : 'Prepare treasure'}</h2>
          <button className="close" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
        <div className="sheet-body form">
          <label className="field">
            <span>Name (optional)</span>
            <input value={name} maxLength={MAX_NAME} placeholder="e.g. Chest in the cellar" onChange={(e) => setName(e.target.value)} />
          </label>
          {!only && !start?.quest && adventure.encounters.length > 0 && (
            <label className="field">
              <span>Found after</span>
              <select value={encounter} onChange={(e) => setEncounter(e.target.value)}>
                <option value="">No encounter</option>
                {adventure.encounters.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
          )}
          <label className="field">
            <span>Note</span>
            <input value={note} maxLength={MAX_NOTE} placeholder="e.g. Trapped, DC 15" onChange={(e) => setNote(e.target.value)} />
          </label>
          <h3>Coins</h3>
          <CoinFields value={coins} onChange={setCoins} />
          <h3>Items</h3>
          {items.length > 0 && (
            <ul className="list">
              {items.map((x) => (
                <li key={x.id}>
                  <span className="entry"><strong>{x.count && `${number(x.count)} × `}{x.name}</strong>{x.note && <small>{x.note}</small>}</span>
                  <button
                    className="remove" aria-label={`Remove ${x.name}`}
                    onClick={() => setItems(items.filter((other) => other !== x))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ItemForm onSave={(item) => setItems(addItem(items, item))} onDraft={setDraft} />
          {draft && <small role="status">Add the item first, or clear its name.</small>}
          <button className="primary" disabled={draft} onClick={save}>Save treasure</button>
        </div>
      </div>
    </dialog>
  )
}
