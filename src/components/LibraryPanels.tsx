import { useRef, useState } from 'react'
import {
  addGroup, deleteGroup, deleteMember, longRest, newGroup, renameGroup, saveMember,
} from '../domain/adventures'
import { addCombatants, addMember, isInCombat, toTemplate } from '../domain/combat'
import { newId } from '../domain/id'
import { creatureTypeOf, titleCase } from '../domain/identity'
import {
  CLASS_NAMES, type Adventure, type AppData, type ClassName, type Combat, type PartyGroup, type PartyMember,
  type SavedEncounter,
} from '../domain/types'
import { deserialize, serialize } from '../storage/storage'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { Token } from './Token'

interface AdventureProps {
  adventure: Adventure
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  change: (fn: (c: Combat) => Combat) => void
}

/** Für alles, was in allen Adventures gilt */
interface SharedProps {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
}

export function PartyPanel({ adventure, setAdventure, change }: AdventureProps) {
  const [selected, setSelected] = useState('')
  const [groupName, setGroupName] = useState('')
  const { parties } = adventure
  const group = parties.find((g) => g.id === selected) ?? parties[0]

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!groupName.trim()) return
    const created = newGroup(groupName.trim())
    setAdventure((a) => addGroup(a, created))
    setSelected(created.id)
    setGroupName('')
  }

  const rename = () => {
    const next = prompt('Rename group', group.name)?.trim()
    if (next) setAdventure((a) => renameGroup(a, group.id, next))
  }

  return (
    <section className="panel">
      <h2>Party</h2>
      {parties.length > 1 && (
        <div className="chips" role="group" aria-label="Party groups">
          {parties.map((g) => (
            <button key={g.id} aria-pressed={g === group} onClick={() => setSelected(g.id)}>{g.name}</button>
          ))}
        </div>
      )}
      {group ? (
        <>
          <div className="group-head">
            <h3>{group.name}</h3>
            <button aria-label={`Rename group ${group.name}`} onClick={rename}>Rename</button>
            <button
              className="remove"
              aria-label={`Delete group ${group.name}`}
              onClick={() =>
                confirm(`Delete group "${group.name}" and its characters?`) &&
                setAdventure((a) => deleteGroup(a, group.id))
              }
            >
              ✕
            </button>
          </div>
          {/* key leert das Formular beim Wechsel, sonst landet ein Charakter in der falschen Gruppe */}
          <GroupMembers key={group.id} group={group} adventure={adventure} setAdventure={setAdventure} change={change} />
        </>
      ) : (
        <small className="hint">Create a group to add characters.</small>
      )}
      <form className="row new-group" onSubmit={submit}>
        <label className="field">
          <span>New group</span>
          <input value={groupName} placeholder="e.g. Hirelings" onChange={(e) => setGroupName(e.target.value)} />
        </label>
        <button type="submit" disabled={!groupName.trim()}>Add group</button>
      </form>
    </section>
  )
}

function GroupMembers({ group, adventure, setAdventure, change }: AdventureProps & { group: PartyGroup }) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  /** null = nicht angefasst, dann gilt der Stand des Charakters mit diesem Namen */
  const [hpNow, setHpNow] = useState<string | null>(null)
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')
  const [className, setClassName] = useState<ClassName | ''>('')
  const nameInput = useRef<HTMLInputElement>(null)

  const missing = (p: PartyMember) => !isInCombat(adventure.combat, p)
  const add = (members: PartyMember[]) => change((s) => members.reduce(addMember, s))

  const existing = group.members.find((p) => p.name === name.trim())
  // Im Kampf bestimmt die Karte die HP, eine Eingabe hier ginge mit der nächsten Änderung verloren
  const fighting = !!existing && !missing(existing)
  const shownHp = (fighting ? null : hpNow) ?? existing?.hp?.toString() ?? ''

  const edit = (p: PartyMember) => {
    setName(p.name)
    setHp(String(p.maxHp))
    setHpNow(null)
    setAc(String(p.ac))
    setBonus(String(p.initiativeBonus))
    setClassName(p.class ?? '')
    nameInput.current?.focus()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const maxHp = Math.trunc(Number(hp))
    if (!name.trim() || !(maxHp > 0)) return
    const member: PartyMember = {
      id: newId(), name: name.trim(), kind: 'pc', maxHp,
      ac: Math.trunc(Number(ac)) || 0, initiativeBonus: Math.trunc(Number(bonus)) || 0,
      ...(className ? { class: className } : {}),
      ...(shownHp.trim() ? { hp: Math.max(0, Math.trunc(Number(shownHp))) } : {}),
    }
    setAdventure((a) => saveMember(a, group.id, member))
    setName('')
    setHp('')
    setHpNow(null)
    setAc('')
    setBonus('')
    setClassName('')
  }

  return (
    <>
      {group.members.length > 0 && (
        <>
          <ul className="list">
            {group.members.map((p) => (
              <li key={p.id}>
                <Token c={p} />
                <span className="entry">
                  <strong>{p.name}</strong>
                  <small>
                    {p.class && `${titleCase(p.class)} · `}AC {p.ac} ·{' '}
                    <span className="together">
                      HP {p.hp === undefined ? p.maxHp : <b className="bad">{p.hp}/{p.maxHp}</b>}
                    </span>
                    {p.tempHp !== undefined && <span className="together"> +{p.tempHp} temp</span>}
                  </small>
                </span>
                <button aria-label={`Edit ${p.name}`} onClick={() => edit(p)}>Edit</button>
                <button disabled={!missing(p)} onClick={() => add([p])}>Add</button>
                <button
                  className="remove"
                  aria-label={`Delete ${p.name}`}
                  onClick={() =>
                    confirm(`Delete ${p.name} from ${group.name}?`) &&
                    setAdventure((a) => deleteMember(a, group.id, p.id))
                  }
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="primary" disabled={!group.members.some(missing)} onClick={() => add(group.members)}>
              Add whole group
            </button>
            <button
              disabled={!group.members.every(missing) || !group.members.some((p) => p.hp !== undefined || p.tempHp)}
              onClick={() =>
                confirm(`Long rest: restore all HP of "${group.name}"?`) && setAdventure((a) => longRest(a, group.id))
              }
            >
              Long rest
            </button>
          </div>
          <small className="hint">
            HP carry over from combat. {group.members.every(missing) ? '' : 'Clear the combat to take a long rest.'}
          </small>
        </>
      )}
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>New character (same name updates)</span>
          <input ref={nameInput} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <SelectField label="Class" value={className} onChange={setClassName} options={CLASS_NAMES} none="Not set" />
        <div className="row">
          <NumberField label="AC" value={ac} onChange={setAc} />
          <NumberField label="Max HP" value={hp} onChange={setHp} />
          <NumberField label="HP now" value={shownHp} onChange={setHpNow} placeholder="Full" disabled={fighting} />
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
        </div>
        <button type="submit">Save character</button>
      </form>
    </>
  )
}

export function EncounterPanel({ adventure, setAdventure, change }: AdventureProps) {
  const [name, setName] = useState('')
  const monsters = adventure.combat.combatants.filter((c) => c.kind === 'monster')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = name.trim()
    if (!title || !monsters.length) return
    if (adventure.encounters.some((x) => x.name === title) && !confirm(`Overwrite "${title}"?`)) return
    const encounter: SavedEncounter = { id: newId(), name: title, creatures: monsters.map(toTemplate) }
    setAdventure((a) => ({ ...a, encounters: [...a.encounters.filter((x) => x.name !== title), encounter] }))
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
      {adventure.encounters.length > 0 && (
        <ul className="list">
          {adventure.encounters.map((x) => (
            <li key={x.id}>
              <span className="entry">
                <strong>{x.name}</strong>
                <small>{x.creatures.length} {x.creatures.length === 1 ? 'monster' : 'monsters'}</small>
              </span>
              <button onClick={() => loadEncounter(x)}>Load</button>
              <button
                className="remove"
                aria-label={`Delete ${x.name}`}
                onClick={() =>
                  confirm(`Delete encounter "${x.name}"?`) &&
                  setAdventure((a) => ({ ...a, encounters: a.encounters.filter((y) => y.id !== x.id) }))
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

export function MonsterPanel({ data, setData }: SharedProps) {
  return (
    <section className="panel">
      <h2>My monsters</h2>
      {data.monsters.length > 0 && (
        <ul className="list">
          {data.monsters.map((m) => (
            <li key={m.name}>
              <Token c={{ ...m, kind: 'monster' }} />
              <span className="entry">
                <strong>{m.name}</strong>
                <small>{creatureTypeOf(m) && `${titleCase(creatureTypeOf(m)!)} · `}AC {m.ac} · HP {m.hp}</small>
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
        Fill in "Add combatant" and press "Save monster". It then shows up in the search in all adventures. Same name
        updates.
      </small>
    </section>
  )
}

export function BackupPanel({ data, setData }: SharedProps) {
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
      if (!confirm('Replace all adventures and your monsters with this file?')) return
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
        <a href="https://open5e.com" target="_blank" rel="noreferrer">Open5e</a>. Icons made by Lorc and Delapouite,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>, via{' '}
        <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a>.
      </small>
    </section>
  )
}
