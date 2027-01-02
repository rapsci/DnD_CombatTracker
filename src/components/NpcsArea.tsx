import { useContext, useState } from 'react'
import { updateAdventure } from '../domain/adventures'
import { newId } from '../domain/id'
import { titleCase } from '../domain/identity'
import { deleteNpc, npcsOf, saveNpc } from '../domain/journal'
import { questsOf } from '../domain/quests'
import { searchByName } from '../domain/search'
import type { Adventure, Npc } from '../domain/types'
import { Icon } from './Icon'
import { Lookup } from './Lookup'
import { Remove } from './Remove'
import { SelectField } from './SelectField'
import { nameList } from './text'
import { TextField } from './TextField'
import { useReveal } from './useReveal'

interface Props {
  adventure: Adventure
  /** ID des NPCs, der offen sein soll */
  focus?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
}

const attitudeOf = ({ attitude }: Npc) => titleCase(attitude ?? 'indifferent')

/** Alle Personen des Adventures */
export function NpcsArea({ adventure, focus, setAdventure }: Props) {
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
            key={npc.id} npc={npc} focused={npc.id === focus} onSave={save}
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
  onSave: (npc: Npc) => void
  onDelete: () => void
}

function NpcCard({ npc, focused, quests, onSave, onDelete }: CardProps) {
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
          <div className="actions">
            <button onClick={() => setEditing(true)}>Edit</button>
            <button onClick={() => openLookup({ kind: 'rule', name: attitude })}>What does {attitude} mean?</button>
            <button className="remove" onClick={onDelete}>Delete</button>
          </div>
        </div>
      )}
    </li>
  )
}

function NpcForm({ start, onSave, onCancel }: { start?: Npc; onSave: (npc: Npc) => void; onCancel: () => void }) {
  const [name, setName] = useState(start?.name ?? '')
  const [role, setRole] = useState(start?.role ?? '')
  const [place, setPlace] = useState(start?.place ?? '')
  const [attitude, setAttitude] = useState<NonNullable<Npc['attitude']> | ''>(start?.attitude ?? '')
  const [dead, setDead] = useState(!!start?.dead)
  const [note, setNote] = useState(start?.note ?? '')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave({
      id: start?.id ?? newId(), name: name.trim(),
      ...(role.trim() ? { role: role.trim() } : {}), ...(place.trim() ? { place: place.trim() } : {}),
      ...(attitude ? { attitude } : {}), ...(dead ? { dead: true } : {}), ...(note.trim() ? { note: note.trim() } : {}),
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
      <TextField label="Note" value={note} onChange={setNote} placeholder="What they want, what they know" multiline />
      <div className="row">
        <button type="submit" className="primary" disabled={!name.trim()}>Save NPC</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
