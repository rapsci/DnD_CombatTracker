import { useRef, useState } from 'react'
import {
  addGroup, deleteGroup, deleteMember, longRest, needsRest, newGroup, renameGroup, saveMember,
} from '../domain/adventures'
import { crOf } from '../domain/challenge'
import { addMember, isInCombat } from '../domain/combat'
import { newId } from '../domain/id'
import { creatureTypeOf, titleCase } from '../domain/identity'
import {
  CLASS_NAMES, type Adventure, type AppData, type ClassName, type Combat, type Encounter, type PartyGroup, type PartyMember,
} from '../domain/types'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { Token } from './Token'

interface PartyProps {
  adventure: Adventure
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  /** nur im offenen Encounter, in der Übersicht gibt es keinen */
  fight?: { encounter: Encounter; change: (fn: (c: Combat) => Combat) => void }
}

/** Für alles, was in allen Adventures gilt */
export interface SharedProps {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
}

export function PartyPanel({ adventure, setAdventure, fight }: PartyProps) {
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
          <GroupMembers key={group.id} group={group} setAdventure={setAdventure} fight={fight} />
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

function GroupMembers({ group, setAdventure, fight }: Omit<PartyProps, 'adventure'> & { group: PartyGroup }) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  /** null = nicht angefasst, dann gilt der Stand des Charakters mit diesem Namen */
  const [hpNow, setHpNow] = useState<string | null>(null)
  const [exhaustion, setExhaustion] = useState<string | null>(null)
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')
  const [className, setClassName] = useState<ClassName | ''>('')
  const nameInput = useRef<HTMLInputElement>(null)

  const missing = (p: PartyMember) => !fight || !isInCombat(fight.encounter.combat, p)
  const add = (members: PartyMember[]) => fight?.change((s) => members.reduce(addMember, s))

  const existing = group.members.find((p) => p.name === name.trim())
  // Im Kampf bestimmt die Karte die HP, eine Eingabe hier ginge mit der nächsten Änderung verloren
  const fighting = !!existing && !missing(existing)
  const shownHp = (fighting ? null : hpNow) ?? existing?.hp?.toString() ?? ''
  const shownExhaustion = (fighting ? null : exhaustion) ?? existing?.exhaustion?.toString() ?? ''

  const edit = (p: PartyMember) => {
    setName(p.name)
    setHp(String(p.maxHp))
    setHpNow(null)
    setExhaustion(null)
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
      exhaustion: Math.trunc(Number(shownExhaustion)) || 0,
    }
    setAdventure((a) => saveMember(a, group.id, member, fight?.encounter.id))
    setName('')
    setHp('')
    setHpNow(null)
    setExhaustion(null)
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
                    {p.exhaustion !== undefined && <> · <span className="together">Exhaustion {p.exhaustion}</span></>}
                  </small>
                </span>
                <button aria-label={`Edit ${p.name}`} onClick={() => edit(p)}>Edit</button>
                {fight && <button disabled={!missing(p)} onClick={() => add([p])}>Add</button>}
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
            {fight && (
              <button className="primary" disabled={!group.members.some(missing)} onClick={() => add(group.members)}>
                Add whole group
              </button>
            )}
            <button
              disabled={!group.members.every(missing) || !group.members.some(needsRest)}
              onClick={() =>
                confirm(`Long rest: restore all HP of "${group.name}" and lower exhaustion by 1?`) &&
                setAdventure((a) => longRest(a, group.id))
              }
            >
              Long rest
            </button>
          </div>
          <small className="hint">
            HP and exhaustion carry over from combat. {group.members.every(missing) ? '' : 'Long rest is available after the combat or while it is paused.'}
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
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
        </div>
        <div className="row">
          <NumberField label="HP now" value={shownHp} onChange={setHpNow} placeholder="Full" disabled={fighting} />
          <NumberField
            label="Exhaustion" value={shownExhaustion} onChange={setExhaustion} placeholder="None" disabled={fighting}
          />
        </div>
        <button type="submit">Save character</button>
      </form>
    </>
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
                <small>{creatureTypeOf(m) && `${titleCase(creatureTypeOf(m)!)} · `}AC {m.ac} · HP {m.hp}{crOf(m) && ` · CR ${crOf(m)}`}</small>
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
        In an encounter, fill in "Add combatant" and press "Save monster". It then shows up in the search in all
        adventures. Same name updates.
      </small>
    </section>
  )
}
