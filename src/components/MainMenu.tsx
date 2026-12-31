import { useState } from 'react'
import { deleteAdventure, updateAdventure } from '../domain/adventures'
import type { Adventure, AppData } from '../domain/types'
import { Icon } from './Icon'
import { BackupPanel } from './LibraryPanels'

interface Props {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
  onOpen: (id: string) => void
  onCreate: (name: string) => void
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const summary = ({ parties, combat }: Adventure) =>
  [
    count(parties.length, 'group'),
    count(parties.reduce((sum, g) => sum + g.members.length, 0), 'character'),
    ...(combat.round ? [`Round ${combat.round}`] : combat.combatants.length ? ['Combat prepared'] : []),
  ].join(' · ')

export function MainMenu({ data, setData, onOpen, onCreate }: Props) {
  const [name, setName] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim()) onCreate(name.trim())
  }

  const rename = (a: Adventure) => {
    const next = prompt('Rename adventure', a.name)?.trim()
    if (next) setData((d) => updateAdventure(d, a.id, (x) => ({ ...x, name: next })))
  }

  return (
    <div className="menu">
      <h1>Adventures</h1>
      {data.adventures.length === 0 ? (
        <div className="empty">
          <Icon name="book" />
          <p>No adventures yet. Create your first one below.</p>
        </div>
      ) : (
        <ul className="adventures">
          {data.adventures.map((a) => (
            <li key={a.id} className="panel">
              <button className="open-adventure" onClick={() => onOpen(a.id)}>
                <Icon name="book" />
                <span className="entry">
                  <strong>{a.name}</strong>
                  <small>{summary(a)}</small>
                </span>
              </button>
              <button aria-label={`Rename ${a.name}`} onClick={() => rename(a)}>Rename</button>
              <button
                className="remove"
                aria-label={`Delete ${a.name}`}
                onClick={() =>
                  confirm(`Delete "${a.name}" with its party groups, encounters and combat?`) &&
                  setData((d) => deleteAdventure(d, a.id))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <section className="panel">
        <h2>New adventure</h2>
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>Name</span>
            <input value={name} placeholder="e.g. The Sunken Crypt" onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="primary" disabled={!name.trim()}>Create adventure</button>
        </form>
      </section>
      <BackupPanel data={data} setData={setData} />
    </div>
  )
}
