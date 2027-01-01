import { useState } from 'react'
import { toTemplate } from '../domain/combat'
import {
  addCreatures, addToCreatures, deleteEncounter, groupCreatures, removeOne, saveEncounter, updateEncounter,
} from '../domain/encounters'
import { newId } from '../domain/id'
import { saveMonster } from '../domain/monsters'
import type { SavedEncounter, Template } from '../domain/types'
import { AddPanel } from './AddPanel'
import type { AdventureProps, SharedProps } from './LibraryPanels'
import { Token } from './Token'

export function EncounterPanel({ adventure, setAdventure, change, data, setData }: AdventureProps & SharedProps) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const monsters = adventure.combat.combatants.filter((c) => c.kind === 'monster')
  const title = name.trim()
  const existing = adventure.encounters.find((x) => x.name === title)

  const store = (creatures: Template[]): SavedEncounter => {
    const encounter = { id: newId(), name: title, creatures }
    setAdventure((a) => saveEncounter(a, encounter))
    setName('')
    return encounter
  }

  // Ein vorhandener Name öffnet den Encounter, statt ihn mit einem leeren zu überschreiben
  const build = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title) return
    setEditing((existing ?? store([])).id)
    setName('')
  }

  const saveCombat = () => {
    if (!existing || confirm(`Overwrite "${title}"?`)) store(monsters.map(toTemplate))
  }

  const edited = adventure.encounters.find((x) => x.id === editing)
  if (edited) {
    const update = (fn: (creatures: Template[]) => Template[]) =>
      setAdventure((a) => updateEncounter(a, edited.id, (x) => ({ ...x, creatures: fn(x.creatures) })))
    return (
      <>
        <EncounterEditor
          key={edited.id}
          encounter={edited}
          onRename={(next) => setAdventure((a) => updateEncounter(a, edited.id, (x) => ({ ...x, name: next })))}
          update={update}
          onDone={() => setEditing(null)}
        />
        <AddPanel
          title="Add monsters"
          submitLabel="Add to encounter"
          monstersOnly
          ownMonsters={data.monsters}
          onAdd={(template, count) => update((list) => addToCreatures(list, template, count))}
          onSaveMonster={(m) => setData((d) => ({ ...d, monsters: saveMonster(d.monsters, m) }))}
        />
      </>
    )
  }

  return (
    <section className="panel">
      <h2>Encounters</h2>
      {adventure.encounters.length > 0 && (
        <ul className="list">
          {adventure.encounters.map((x) => (
            <li key={x.id}>
              <span className="entry">
                <strong>{x.name}</strong>
                <small>{x.creatures.length} {x.creatures.length === 1 ? 'monster' : 'monsters'}</small>
              </span>
              <button aria-label={`Edit ${x.name}`} onClick={() => setEditing(x.id)}>Edit</button>
              <button disabled={!x.creatures.length} onClick={() => change((s) => addCreatures(s, x.creatures))}>
                Load
              </button>
              <button
                className="remove"
                aria-label={`Delete ${x.name}`}
                onClick={() =>
                  confirm(`Delete encounter "${x.name}"?`) && setAdventure((a) => deleteEncounter(a, x.id))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form" onSubmit={build}>
        <label className="field">
          <span>New encounter</span>
          <input value={name} placeholder="e.g. Goblin ambush" onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row">
          <button type="submit" disabled={!title}>Build</button>
          <button type="button" disabled={!monsters.length || !title} onClick={saveCombat}>Save from combat</button>
        </div>
      </form>
      <small className="hint">
        Build an encounter in advance, or save the monsters that are in combat now.
      </small>
    </section>
  )
}

interface EditorProps {
  encounter: SavedEncounter
  onRename: (name: string) => void
  update: (fn: (creatures: Template[]) => Template[]) => void
  onDone: () => void
}

/** Jede Änderung ist sofort gespeichert. */
function EncounterEditor({ encounter, onRename, update, onDone }: EditorProps) {
  const [name, setName] = useState(encounter.name)
  const groups = groupCreatures(encounter.creatures)

  const rename = () => {
    if (name.trim()) onRename(name.trim())
    else setName(encounter.name)
  }

  return (
    <section className="panel">
      <h2>Edit encounter</h2>
      <label className="field">
        <span>Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {groups.length > 0 ? (
        <ul className="list steppers">
          {groups.map((g) => (
            <li key={JSON.stringify(g.template)}>
              <Token c={g.template} />
              <span className="entry">
                <strong>{g.template.name}</strong>
                <small>AC {g.template.ac} · HP {g.template.maxHp}</small>
                {g.template.note && <small className="note">{g.template.note}</small>}
              </span>
              <button aria-label={`One ${g.template.name} less`} onClick={() => update((list) => removeOne(list, g))}>−</button>
              <strong className="count">{g.count}</strong>
              <button
                aria-label={`One ${g.template.name} more`}
                onClick={() => update((list) => addToCreatures(list, g.template))}
              >
                +
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <small className="hint">No monsters yet. Add them below.</small>
      )}
      <button onClick={onDone}>Done</button>
    </section>
  )
}
