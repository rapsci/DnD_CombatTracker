import { useContext, useState } from 'react'
import { deleteAdventure, updateAdventure } from '../domain/adventures'
import { statusOf } from '../domain/encounters'
import type { Adventure, AppData } from '../domain/types'
import { daysSinceExport, unreadableText } from '../storage/storage'
import { download } from './download'
import { Icon } from './Icon'
import { Remove } from './Remove'
import { backupText, count } from './text'
import { Token } from './Token'

interface Props {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
  onOpen: (id: string) => void
  onCreate: (name: string) => void
  /** öffnet das Backup; nur gesetzt, wenn es dort etwas zu tun gibt */
  onBackup?: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

/** So viele Tokens passen auch am Handy in eine Zeile */
const MAX_TOKENS = 6

function AdventureCard({ adventure: { name, parties, encounters }, onOpen }: { adventure: Adventure; onOpen: () => void }) {
  const members = parties.flatMap((g) => g.members)
  const more = members.length - MAX_TOKENS
  const running = encounters.filter((e) => statusOf(e) === 'running').at(-1)
  return (
    <button className="open-adventure" onClick={onOpen}>
      <strong>{name}</strong>
      <small>{count(encounters.length, 'encounter')} · {count(members.length, 'character')}</small>
      {members.length > 0 && (
        <span className="tokens">
          {members.slice(0, MAX_TOKENS).map((m) => <Token key={m.id} c={m} />)}
          {more > 0 && <small>+{more}</small>}
        </span>
      )}
      {running && <span className="tag">In combat · {running.name} · Round {running.combat.round}</span>}
    </button>
  )
}

export function MainMenu({ data, setData, onOpen, onCreate, onBackup, children }: Props) {
  const remove = useContext(Remove)
  const [name, setName] = useState('')
  /** Adventure, dessen Rename und Delete gerade offen sind */
  const [managing, setManaging] = useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim()) onCreate(name.trim())
  }

  const rename = (a: Adventure) => {
    const next = prompt('Rename adventure', a.name)?.trim()
    if (!next) return
    setData((d) => updateAdventure(d, a.id, (x) => ({ ...x, name: next })))
    setManaging(null)
  }

  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="menu">
        <h1>Adventures {data.adventures.length > 0 && <small>{data.adventures.length}</small>}</h1>
        {data.adventures.length === 0 ? (
          <div className="empty">
            <Icon name="book" />
            <p>No adventures yet. Create your first one.</p>
          </div>
        ) : (
          <ul className="adventures">
            {data.adventures.map((a) => (
              <li key={a.id} className="panel">
                <AdventureCard adventure={a} onOpen={() => onOpen(a.id)} />
                <button
                  className="manage"
                  aria-label={`Manage ${a.name}`}
                  aria-expanded={managing === a.id}
                  onClick={() => setManaging(managing === a.id ? null : a.id)}
                >
                  ⋯
                </button>
                {managing === a.id && (
                  <div className="row">
                    <button aria-label={`Rename ${a.name}`} onClick={() => rename(a)}>Rename</button>
                    <button
                      aria-label={`Export ${a.name}`}
                      onClick={() => download({ adventures: [a], monsters: [] }, a.name)}
                    >
                      Export
                    </button>
                    <button
                      className="remove"
                      aria-label={`Delete ${a.name}`}
                      onClick={() =>
                        confirm(`Delete "${a.name}" with everything in it: encounters, party, loot, quests, NPCs and notes?`) &&
                        remove(a.name, (d) => deleteAdventure(d, a.id))
                      }
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="tools">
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
          {onBackup && (
            <p className="reminder">
              <span>
                {unreadableText(localStorage) !== null
                  ? 'Some saved data could not be read.'
                  : `${backupText(daysSinceExport(localStorage, Date.now()))} Your data only exists in this browser.`}
              </span>
              <button onClick={onBackup}>Backup</button>
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
