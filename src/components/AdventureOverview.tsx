import { useState } from 'react'
import { rewardOf } from '../domain/challenge'
import { baseName, sideOf, standing } from '../domain/combat'
import {
  addEncounter, countByName, defaultName, deleteEncounter, duplicateEncounter, newEncounter, resumeEncounter, statusOf,
  updateEncounter,
} from '../domain/encounters'
import type { Adventure, Encounter } from '../domain/types'
import { Icon } from './Icon'
import { MonsterPanel, PartyPanel, type SharedProps } from './LibraryPanels'
import { count, xpText } from './text'
import { Token } from './Token'
import { useWide } from './useWide'

const TABS = [
  ['main', 'Encounters', 'book'],
  ['party', 'Party', 'hero'],
  ['monsters', 'Monsters', 'monster'],
] as const

const SECTIONS = [
  ['running', 'In progress'],
  ['prepared', 'Prepared'],
  ['finished', 'Finished'],
] as const

interface Props extends SharedProps {
  adventure: Adventure
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onOpen: (encounterId: string) => void
  onClose: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function AdventureOverview({ adventure, setAdventure, data, setData, onOpen, onClose, children }: Props) {
  const wide = useWide()
  const [selected, setTab] = useState<(typeof TABS)[number][0]>('main')
  // Auf breiten Schirmen sind die Encounters immer zu sehen
  const tab = wide && selected === 'main' ? 'party' : selected
  const [name, setName] = useState('')
  const fallback = defaultName(adventure)

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    const encounter = newEncounter(name.trim() || fallback)
    setAdventure((a) => addEncounter(a, encounter))
    onOpen(encounter.id)
  }

  return (
    <div className="app overview" data-tab={tab}>
      <header>
        <div className="where">
          <button onClick={onClose}><span aria-hidden="true">‹</span> Adventures</button>
          <h1 title={adventure.name}>{adventure.name}</h1>
        </div>
      </header>

      <div className="notices">{children}</div>

      <main>
        <form className="row new-encounter" onSubmit={create}>
          <label className="field">
            <span>Name (optional)</span>
            <input value={name} placeholder={fallback} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="primary">+ New encounter</button>
        </form>
        {adventure.encounters.length === 0 && (
          <div className="empty">
            <Icon name="dragon" />
            <p>No encounters yet. Create one to prepare or start a combat.</p>
          </div>
        )}
        {SECTIONS.map(([status, title]) => {
          const encounters = adventure.encounters.filter((e) => statusOf(e) === status).reverse()
          return encounters.length > 0 && (
            <section key={status}>
              <h2>{title}</h2>
              <ul className="adventures">
                {encounters.map((e) => (
                  <EncounterCard key={e.id} encounter={e} setAdventure={setAdventure} onOpen={() => onOpen(e.id)} />
                ))}
              </ul>
            </section>
          )
        })}
      </main>

      <div className="side">
        <nav>
          {TABS.filter(([id]) => !wide || id !== 'main').map(([id, label, icon]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
              <Icon name={icon} />
              {label}
            </button>
          ))}
        </nav>
        <aside>
          <div className="group party">
            <PartyPanel adventure={adventure} setAdventure={setAdventure} />
          </div>
          <div className="group monsters">
            <MonsterPanel data={data} setData={setData} />
          </div>
        </aside>
      </div>
    </div>
  )
}

/** So viele Tokens passen auch am Handy in eine Zeile */
const MAX_TOKENS = 6

interface CardProps {
  encounter: Encounter
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onOpen: () => void
}

function EncounterCard({ encounter, setAdventure, onOpen }: CardProps) {
  const [managing, setManaging] = useState(false)
  const [open, setOpen] = useState(false)
  const { id, name, combat, xpForAll } = encounter
  const status = statusOf(encounter)
  const finished = status === 'finished'
  const monsters = combat.combatants.filter((c) => c.kind === 'monster')
  const enemies = combat.combatants.filter((c) => sideOf(c) === 'enemy').length
  const kinds = countByName(monsters)

  const rename = () => {
    const next = prompt('Rename encounter', name)?.trim()
    if (!next) return
    setAdventure((a) => updateEncounter(a, id, (e) => ({ ...e, name: next })))
    setManaging(false)
  }
  const resume = () => {
    setAdventure((a) => resumeEncounter(a, id))
    onOpen()
  }

  return (
    <li className="panel">
      <button
        className="open-adventure"
        aria-expanded={finished ? open : undefined}
        onClick={() => (finished ? setOpen(!open) : onOpen())}
      >
        <strong>{name}</strong>
        {finished ? (
          <small>{count(combat.round, 'round')} · <b className="xp">{xpText(rewardOf(combat, xpForAll))}</b></small>
        ) : status === 'running' ? (
          <small>Round {combat.round} · {standing(combat, 'enemy').length} of {enemies} {enemies === 1 ? 'enemy' : 'enemies'} standing</small>
        ) : (
          <small>{monsters.length ? count(monsters.length, 'monster') : 'No monsters yet'}</small>
        )}
        {kinds.length > 0 && (
          <span className="tokens">
            {kinds.slice(0, MAX_TOKENS).map(([kind]) => (
              <Token key={kind} c={{ ...monsters.find((c) => baseName(c.name) === kind)!, name: kind }} />
            ))}
            {kinds.length > MAX_TOKENS && <small>+{kinds.length - MAX_TOKENS}</small>}
          </span>
        )}
      </button>
      <button
        className="manage"
        aria-label={`Manage ${name}`}
        aria-expanded={managing}
        onClick={() => setManaging(!managing)}
      >
        ⋯
      </button>
      {finished && open && (
        <FinishedDetails
          encounter={encounter}
          onCountAll={() =>
            setAdventure((a) => updateEncounter(a, id, ({ xpForAll: all, ...e }) => (all ? e : { ...e, xpForAll: true })))}
          onResume={resume}
        />
      )}
      {managing && (
        <div className="row">
          <button aria-label={`Rename ${name}`} onClick={rename}>Rename</button>
          <button
            aria-label={`Duplicate ${name}`}
            title="Same monsters with full HP, without the characters"
            disabled={!monsters.length}
            onClick={() => {
              setAdventure((a) => duplicateEncounter(a, encounter))
              setManaging(false)
            }}
          >
            Duplicate
          </button>
          <button
            className="remove"
            aria-label={`Delete ${name}`}
            onClick={() => confirm(`Delete encounter "${name}"?`) && setAdventure((a) => deleteEncounter(a, id))}
          >
            Delete
          </button>
        </div>
      )}
    </li>
  )
}

const names = (list: { name: string }[]) =>
  countByName(list).map(([name, n]) => (n > 1 ? `${n} × ${name}` : name)).join(', ')

interface DetailsProps {
  encounter: Encounter
  onCountAll: () => void
  onResume: () => void
}

function FinishedDetails({ encounter: { combat, xpForAll }, onCountAll, onResume }: DetailsProps) {
  const remaining = standing(combat, 'enemy')
  const defeated = combat.combatants.filter((c) => sideOf(c) === 'enemy' && !remaining.includes(c))
  const characters = combat.combatants.filter((c) => c.kind === 'pc')
  return (
    <div className="details">
      <dl>
        <dt>Defeated</dt>
        <dd>{names(defeated) || 'Nobody'}</dd>
        {remaining.length > 0 && <><dt>Remaining</dt><dd>{names(remaining)}</dd></>}
        {characters.length > 0 && <><dt>Characters</dt><dd>{characters.map((c) => c.name).join(', ')}</dd></>}
        <dt>XP</dt>
        <dd>{xpText(rewardOf(combat, xpForAll))}</dd>
      </dl>
      {remaining.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={!!xpForAll} onChange={onCountAll} />
          Count the remaining enemies too, e.g. if they fled or surrendered
        </label>
      )}
      <div className="row">
        <button onClick={onResume}>Resume</button>
      </div>
    </div>
  )
}
