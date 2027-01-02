import { useContext, useState } from 'react'
import { updateAdventure } from '../domain/adventures'
import { newId } from '../domain/id'
import { statusOf } from '../domain/encounters'
import { addToEncounter } from '../domain/history'
import { titleCase } from '../domain/identity'
import { deleteNpc, npcsOf, saveNpc } from '../domain/journal'
import { findMonster, hasCard, npcTemplate, type Monster } from '../domain/monsters'
import { questsOf } from '../domain/quests'
import { searchByName } from '../domain/search'
import type { Adventure, Npc, Side, Template } from '../domain/types'
import { Icon } from './Icon'
import { Lookup } from './Lookup'
import { MonsterField } from './MonsterField'
import { Remove } from './Remove'
import { SelectField } from './SelectField'
import { SideToggle } from './SideToggle'
import { nameList } from './text'
import { TextField } from './TextField'
import { useReveal } from './useReveal'

interface Props {
  adventure: Adventure
  ownMonsters: Monster[]
  /** ID des NPCs, der offen sein soll */
  focus?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
}

const attitudeOf = ({ attitude }: Npc) => titleCase(attitude ?? 'indifferent')

/** Alle Personen des Adventures */
export function NpcsArea({ adventure, ownMonsters, focus, setAdventure }: Props) {
  const remove = useContext(Remove)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const npcs = npcsOf(adventure)
  // Auch "Mill" findet, wer dort ist
  const shown = query.trim()
    ? searchByName(npcs.map((npc) => ({ npc, name: [npc.name, npc.role, npc.place].filter(Boolean).join(' ') })), query).map((x) => x.npc)
    : [...npcs].sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const save = (npc: Npc) => setAdventure((a) => saveNpc(a, npc))

  return (
    <>
      <div className="row filter">
        {npcs.length > 1 && (
          <input
            type="search" value={query} placeholder="Search name, role or place…" aria-label="Search NPCs" autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <button className="primary" onClick={() => setAdding(true)}>+ New NPC</button>
      </div>
      {adding && (
        <div className="panel">
          <NpcForm
            ownMonsters={ownMonsters}
            onSave={(npc) => {
              save(npc)
              setAdding(false)
            }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
      {npcs.length === 0 && !adding && (
        <div className="empty">
          <Icon name="npcs" />
          <p>No NPCs yet. Keep track of who the group met, and where.</p>
        </div>
      )}
      {npcs.length > 0 && shown.length === 0 && <p className="hint">Nothing found.</p>}
      <ul className="adventures">
        {shown.map((npc) => (
          <NpcCard
            key={npc.id} npc={npc} focused={npc.id === focus} onSave={save} adventure={adventure} ownMonsters={ownMonsters}
            onJoin={(id, creature) => setAdventure((a) => addToEncounter(a, id, creature))}
            quests={nameList(questsOf(adventure).filter((q) => q.giver === npc.name))}
            onDelete={() => remove(npc.name, (d) => updateAdventure(d, adventure.id, (a) => deleteNpc(a, npc.id)))}
          />
        ))}
      </ul>
    </>
  )
}

interface CardProps {
  npc: Npc
  focused: boolean
  /** Namen der Quests, die er vergeben hat */
  quests: string
  adventure: Adventure
  ownMonsters: Monster[]
  onSave: (npc: Npc) => void
  onDelete: () => void
  /** holt ihn in diesen Encounter */
  onJoin: (encounterId: string, creature: Template) => void
}

function NpcCard({ npc, focused, quests, adventure, ownMonsters, onSave, onDelete, onJoin }: CardProps) {
  const [joining, setJoining] = useState(false)
  const monster = npc.monster === undefined ? undefined : findMonster(npc.monster, ownMonsters)
  const [open, setOpen] = useState(focused)
  const [editing, setEditing] = useState(false)
  const card = useReveal<HTMLLIElement>(focused)
  const openLookup = useContext(Lookup)
  const { name, role, place, note, dead } = npc
  const attitude = attitudeOf(npc)
  if (editing) {
    return (
      <li className="panel edit">
        <NpcForm
          start={npc}
          ownMonsters={ownMonsters}
          onSave={(next) => {
            onSave(next)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }
  return (
    <li ref={card} className="panel">
      <button className="open-adventure" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{name}</strong>
        <small>
          {[role, place].filter(Boolean).map((text) => `${text} · `)}
          {dead ? <b className="bad">Dead</b> : <span className={npc.attitude}>{attitude}</span>}
        </small>
        {!open && note && <span className="excerpt">{note}</span>}
      </button>
      {open && (
        <div className="details">
          {note && <p className="text">{note}</p>}
          {quests && <p><small>Gave the quest:</small> {quests}</p>}
          {npc.monster && (
            <p><small>Fights as:</small> {npc.monster}{!monster && <small className="bad"> (not in your monsters any more)</small>}</p>
          )}
          {joining && monster && (
            <JoinForm npc={npc} monster={monster} adventure={adventure} onJoin={onJoin} onClose={() => setJoining(false)} />
          )}
          <div className="actions">
            {monster && hasCard(monster) && (
              <button onClick={() => openLookup({ kind: 'monster', name: monster.name })}>Stats</button>
            )}
            {monster && !dead && !joining && <button onClick={() => setJoining(true)}>Add to encounter</button>}
            <button onClick={() => setEditing(true)}>Edit</button>
            <button onClick={() => openLookup({ kind: 'rule', name: attitude })}>What does {attitude} mean?</button>
            <button className="remove" onClick={onDelete}>Delete</button>
          </div>
        </div>
      )}
    </li>
  )
}

interface JoinProps extends Pick<CardProps, 'npc' | 'adventure' | 'onJoin'> {
  monster: Monster
  onClose: () => void
}

/** Holt den NPC in einen Encounter, der noch nicht beendet ist */
function JoinForm({ npc, monster, adventure, onJoin, onClose }: JoinProps) {
  const open = adventure.encounters.filter((e) => !e.finished).reverse()
  const [id, setId] = useState(open[0]?.id)
  const [side, setSide] = useState<Side>(npc.attitude === 'hostile' ? 'enemy' : 'ally')
  const encounter = open.find((e) => e.id === id)
  const there = encounter?.combat.combatants.some((c) => c.name === npc.name)
  if (!encounter) {
    return (
      <div className="given">
        <small>There is no open encounter. Create one under Combats first.</small>
        <button onClick={onClose}>Close</button>
      </div>
    )
  }
  return (
    <div className="panel-inline">
      <label className="field">
        <span>Encounter</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {open.map((e) => <option key={e.id} value={e.id}>{e.name}{statusOf(e) === 'running' ? ' (in progress)' : ''}</option>)}
        </select>
      </label>
      <SideToggle value={side} onChange={setSide} />
      {there && <small role="status">{npc.name} is in this encounter.</small>}
      <div className="row">
        <button className="primary" disabled={there} onClick={() => onJoin(encounter.id, npcTemplate(npc, monster, side))}>Add</button>
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

interface FormProps {
  start?: Npc
  ownMonsters: Monster[]
  onSave: (npc: Npc) => void
  onCancel: () => void
}

function NpcForm({ start, ownMonsters, onSave, onCancel }: FormProps) {
  const [name, setName] = useState(start?.name ?? '')
  const [role, setRole] = useState(start?.role ?? '')
  const [place, setPlace] = useState(start?.place ?? '')
  const [attitude, setAttitude] = useState<NonNullable<Npc['attitude']> | ''>(start?.attitude ?? '')
  const [dead, setDead] = useState(!!start?.dead)
  const [note, setNote] = useState(start?.note ?? '')
  const [monster, setMonster] = useState(start?.monster ?? '')
  const found = findMonster(monster.trim(), ownMonsters)
  const unknown = monster.trim() !== '' && !found

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || unknown) return
    onSave({
      id: start?.id ?? newId(), name: name.trim(),
      ...(role.trim() ? { role: role.trim() } : {}), ...(place.trim() ? { place: place.trim() } : {}),
      ...(attitude ? { attitude } : {}), ...(dead ? { dead: true } : {}), ...(note.trim() ? { note: note.trim() } : {}),
      ...(found ? { monster: found.name } : {}),
    })
  }

  return (
    <form className="form" onSubmit={submit}>
      <TextField label="Name" value={name} onChange={setName} />
      <div className="row">
        <TextField label="Role" value={role} onChange={setRole} placeholder="e.g. Innkeeper" />
        <TextField label="Place" value={place} onChange={setPlace} placeholder="e.g. Old Mill" />
      </div>
      <div className="row">
        <SelectField
          label="Attitude to the group" value={attitude} onChange={setAttitude} options={['friendly', 'hostile'] as const} none="Indifferent"
        />
        <label className="check">
          <input type="checkbox" checked={dead} onChange={(e) => setDead(e.target.checked)} />
          Dead
        </label>
      </div>
      <MonsterField
        label="Fights as (optional)" value={monster} onText={setMonster} onPick={(m) => setMonster(m.name)}
        ownMonsters={ownMonsters} placeholder="Type to search a monster"
      />
      {unknown && <small className="bad" role="alert">There is no monster with this name. Pick one from the list or leave it empty.</small>}
      <TextField label="Note" value={note} onChange={setNote} placeholder="What they want, what they know" multiline />
      <div className="row">
        <button type="submit" className="primary" disabled={!name.trim() || unknown}>Save NPC</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
