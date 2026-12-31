import { useRef, useState } from 'react'
import { addCombatants } from '../domain/combat'
import { newId } from '../domain/id'
import type { AppData, Combat, PartyMember, SavedEncounter, Template } from '../domain/types'
import { deserialize, serialize } from '../storage/storage'
import { NumberField } from './NumberField'

interface Props {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
  change: (fn: (c: Combat) => Combat) => void
}

const toTemplate = ({ name, kind, maxHp, ac, initiativeBonus, side }: Template): Template =>
  ({ name, kind, maxHp, ac, initiativeBonus, ...(side ? { side } : {}) })

export function PartyPanel({ data, setData, change }: Props) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')

  const missing = (p: PartyMember) => !data.combat.combatants.some((c) => c.kind === 'pc' && c.name === p.name)
  const add = (members: PartyMember[]) =>
    change((s) => members.filter(missing).reduce((acc, p) => addCombatants(acc, toTemplate(p)), s))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const maxHp = Math.trunc(Number(hp))
    if (!name.trim() || !(maxHp > 0)) return
    const member: PartyMember = {
      id: newId(), name: name.trim(), kind: 'pc', maxHp,
      ac: Math.trunc(Number(ac)) || 0, initiativeBonus: Math.trunc(Number(bonus)) || 0,
    }
    // gleicher Name ersetzt den alten Eintrag, so aktualisiert man z. B. nach einem Level-up
    setData((d) => ({ ...d, party: [...d.party.filter((p) => p.name !== member.name), member] }))
    setName('')
    setHp('')
    setAc('')
    setBonus('')
  }

  return (
    <section className="panel">
      <h2>Party</h2>
      {data.party.length > 0 && (
        <>
          <ul className="list">
            {data.party.map((p) => (
              <li key={p.id}>
                <span>
                  {p.name} <small>AC {p.ac} · HP {p.maxHp}</small>
                </span>
                <button disabled={!missing(p)} onClick={() => add([p])}>Add</button>
                <button
                  className="remove"
                  aria-label={`Delete ${p.name}`}
                  onClick={() =>
                    confirm(`Delete ${p.name} from the party?`) &&
                    setData((d) => ({ ...d, party: d.party.filter((x) => x.id !== p.id) }))
                  }
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <button className="primary" disabled={!data.party.some(missing)} onClick={() => add(data.party)}>
            Add whole party
          </button>
        </>
      )}
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>New character (same name updates)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row">
          <NumberField label="AC" value={ac} onChange={setAc} />
          <NumberField label="HP" value={hp} onChange={setHp} />
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
        </div>
        <button type="submit">Save character</button>
      </form>
    </section>
  )
}

export function EncounterPanel({ data, setData, change }: Props) {
  const [name, setName] = useState('')
  const monsters = data.combat.combatants.filter((c) => c.kind === 'monster')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = name.trim()
    if (!title || !monsters.length) return
    if (data.encounters.some((x) => x.name === title) && !confirm(`Overwrite "${title}"?`)) return
    const encounter: SavedEncounter = { id: newId(), name: title, creatures: monsters.map(toTemplate) }
    setData((d) => ({ ...d, encounters: [...d.encounters.filter((x) => x.name !== title), encounter] }))
    setName('')
  }

  // Einzeln hinzufügen, gespeicherte Namen ("Goblin 2") bleiben erhalten, solange sie frei sind
  const loadEncounter = (encounter: SavedEncounter) =>
    change((s) =>
      encounter.creatures.reduce((acc, t) => {
        const taken = acc.combatants.some((c) => c.name === t.name)
        return addCombatants(acc, taken ? { ...t, name: t.name.replace(/ \d+$/, '') } : t)
      }, s),
    )

  return (
    <section className="panel">
      <h2>Encounters</h2>
      {data.encounters.length > 0 && (
        <ul className="list">
          {data.encounters.map((x) => (
            <li key={x.id}>
              <span>
                {x.name} <small>{x.creatures.length} monsters</small>
              </span>
              <button onClick={() => loadEncounter(x)}>Load</button>
              <button
                className="remove"
                aria-label={`Delete ${x.name}`}
                onClick={() =>
                  confirm(`Delete encounter "${x.name}"?`) &&
                  setData((d) => ({ ...d, encounters: d.encounters.filter((y) => y.id !== x.id) }))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Save the monsters now in combat as</span>
          <input value={name} placeholder="e.g. Goblin ambush" onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" disabled={!monsters.length || !name.trim()}>Save encounter</button>
      </form>
    </section>
  )
}

export function MonsterPanel({ data, setData }: Omit<Props, 'change'>) {
  return (
    <section className="panel">
      <h2>My monsters</h2>
      {data.monsters.length > 0 && (
        <ul className="list">
          {data.monsters.map((m) => (
            <li key={m.name}>
              <span>
                {m.name} <small>AC {m.ac} · HP {m.hp}</small>
              </span>
              <button
                className="remove"
                aria-label={`Delete ${m.name}`}
                onClick={() =>
                  confirm(`Delete ${m.name} from your monsters?`) &&
                  setData((d) => ({ ...d, monsters: d.monsters.filter((x) => x.name !== m.name) }))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <small className="hint">
        Fill in "Add combatant" and press "Save monster". It then shows up in the search. Same name updates.
      </small>
    </section>
  )
}

export function BackupPanel({ data, setData }: Omit<Props, 'change'>) {
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([serialize(data)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `combat-tracker-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importFile = async (f: File) => {
    try {
      const imported = deserialize(await f.text())
      if (!confirm('Replace party, encounters, your monsters and current combat with this file?')) return
      setData(() => imported)
      setMessage('Imported.')
    } catch {
      setMessage('Could not read this file.')
    }
  }

  return (
    <section className="panel">
      <h2>Backup</h2>
      <div className="row">
        <button onClick={exportFile}>Export</button>
        <button onClick={() => file.current?.click()}>Import</button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void importFile(f)
          e.target.value = ''
        }}
      />
      {message && <small role="status">{message}</small>}
      <small className="hint">
        Includes monster data from the SRD 5.2 by Wizards of the Coast LLC,{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, via{' '}
        <a href="https://open5e.com" target="_blank" rel="noreferrer">Open5e</a>.
      </small>
    </section>
  )
}
