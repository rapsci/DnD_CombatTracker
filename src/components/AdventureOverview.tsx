import { useState } from 'react'
import { rewardOf } from '../domain/challenge'
import { baseName, sideOf, standing } from '../domain/combat'
import {
  addEncounter, awardXp, countByName, defaultName, deleteEncounter, duplicateEncounter, newEncounter, pendingAward,
  resumeEncounter, statusOf, takeBackXp, updateEncounter,
} from '../domain/encounters'
import { difficultyOf, levelUpOf } from '../domain/levels'
import type { Adventure, Encounter } from '../domain/types'
import { Icon } from './Icon'
import { PartyPanel } from './LibraryPanels'
import { SearchButton } from './MainBar'
import { count, number, xpText } from './text'
import { Token } from './Token'
import { useWide } from './useWide'

const TABS = [
  ['main', 'Encounters', 'book'],
  ['party', 'Party', 'hero'],
] as const

const SECTIONS = [
  ['running', 'In progress'],
  ['prepared', 'Prepared'],
  ['finished', 'Finished'],
] as const

interface Props {
  adventure: Adventure
  /** Charakter, dessen Gruppe offen sein soll, z. B. nach der Suche */
  member?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  /** gerade beendet, seine XP werden angeboten */
  ended?: Encounter
  onOpen: (encounterId: string) => void
  onSearch: () => void
  onClose: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function AdventureOverview({ adventure, member, setAdventure, ended, onOpen, onSearch, onClose, children }: Props) {
  const wide = useWide()
  const [selected, setTab] = useState<(typeof TABS)[number][0]>(member ? 'party' : 'main')
  // Auf breiten Schirmen sind die Encounters immer zu sehen und die Party daneben
  const tab = wide ? 'party' : selected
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
      <header className="head">
        <div className="where">
          <button onClick={onClose}><span aria-hidden="true">‹</span> Adventures</button>
          <h1 title={adventure.name}>{adventure.name}</h1>
          {!wide && <SearchButton onClick={onSearch} />}
        </div>
      </header>

      <div className="notices">{children}</div>
      {ended && (
        <AwardToast adventure={adventure} encounter={ended} setAdventure={setAdventure} onShowParty={() => setTab('party')} />
      )}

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
                  <EncounterCard key={e.id} adventure={adventure} encounter={e} setAdventure={setAdventure} onOpen={() => onOpen(e.id)} />
                ))}
              </ul>
            </section>
          )
        })}
      </main>

      <div className="side">
        {!wide && (
          <nav className="tabs">
            {TABS.map(([id, label, icon]) => (
              <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
                <Icon name={icon} />
                {label}
              </button>
            ))}
          </nav>
        )}
        <aside>
          <PartyPanel adventure={adventure} setAdventure={setAdventure} member={member} />
        </aside>
      </div>
    </div>
  )
}

interface ToastProps {
  adventure: Adventure
  encounter: Encounter
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onShowParty: () => void
}

/** Bietet nach dem Kampf die XP an und sagt danach, wer aufsteigt. Später geht beides noch am Encounter und im Party-Reiter. */
function AwardToast({ adventure, encounter, setAdventure, onShowParty }: ToastProps) {
  const [step, setStep] = useState<'offer' | 'awarded' | 'closed'>('offer')
  const award = step === 'offer' ? pendingAward(adventure, encounter) : null
  const rising = step === 'awarded'
    ? membersOf(adventure, encounter.awarded?.members ?? []).filter((m) => levelUpOf(m) !== null)
    : []
  return (
    <div className="toast" role="status">
      {award ? (
        <>
          <span><strong>{number(award.each)} XP each</strong> <small>for {nameList(award.members)}</small>
            {award.unknown > 0 && (
              <small>{count(award.unknown, 'defeated enemy', 'defeated enemies')} without XP</small>
            )}
          </span>
          <div className="row">
            <button onClick={() => setStep('closed')}>Not now</button>
            <button
              className="primary"
              onClick={() => {
                setAdventure((a) => awardXp(a, encounter.id))
                setStep('awarded')
              }}
            >
              Award XP
            </button>
          </div>
        </>
      ) : rising.length > 0 && (
        <>
          <span><strong>Level up:</strong> {nameList(rising)}</span>
          <div className="row">
            <button onClick={() => setStep('closed')}>Close</button>
            <button
              onClick={() => {
                onShowParty()
                setStep('closed')
              }}
            >
              Show party
            </button>
          </div>
        </>
      )}
    </div>
  )
}

const nameList = (list: { name: string }[]) => list.map((m) => m.name).join(', ')

const membersOf = (adventure: Adventure, ids: string[]) =>
  adventure.parties.flatMap((g) => g.members).filter((m) => ids.includes(m.id))

/** So viele Tokens passen auch am Handy in eine Zeile */
const MAX_TOKENS = 6

interface CardProps {
  adventure: Adventure
  encounter: Encounter
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onOpen: () => void
}

function EncounterCard({ adventure, encounter, setAdventure, onOpen }: CardProps) {
  const [managing, setManaging] = useState(false)
  const [open, setOpen] = useState(false)
  const { id, name, combat, xpForAll } = encounter
  const status = statusOf(encounter)
  const finished = status === 'finished'
  const monsters = combat.combatants.filter((c) => c.kind === 'monster')
  const enemies = combat.combatants.filter((c) => sideOf(c) === 'enemy').length + (combat.defeated?.length ?? 0)
  const kinds = countByName(monsters)
  const rating = status === 'prepared' && difficultyOf(adventure, combat)?.rating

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
          <small>{monsters.length ? count(monsters.length, 'monster') : 'No monsters yet'}{rating && ` · ${rating}`}</small>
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
          adventure={adventure}
          encounter={encounter}
          onAward={() => setAdventure((a) => awardXp(a, id))}
          onTakeBack={() => setAdventure((a) => takeBackXp(a, id))}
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
  adventure: Adventure
  encounter: Encounter
  onAward: () => void
  onTakeBack: () => void
  onCountAll: () => void
  onResume: () => void
}

function FinishedDetails({ adventure, encounter, onAward, onTakeBack, onCountAll, onResume }: DetailsProps) {
  const { combat, xpForAll, awarded } = encounter
  const award = pendingAward(adventure, encounter)
  const remaining = standing(combat, 'enemy')
  const defeated = [
    ...combat.combatants.filter((c) => sideOf(c) === 'enemy' && !remaining.includes(c)), ...(combat.defeated ?? []),
  ]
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
        {awarded && (
          <><dt>Awarded</dt><dd>{number(awarded.each)} XP each to {nameList(membersOf(adventure, awarded.members)) || 'deleted characters'}</dd></>
        )}
      </dl>
      {remaining.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={!!xpForAll} disabled={!!awarded} onChange={onCountAll} />
          Count the remaining enemies too, e.g. if they fled or surrendered
        </label>
      )}
      <div className="row">
        {award && <button className="primary" onClick={onAward}>Award XP</button>}
        {awarded && <button onClick={onTakeBack}>Take back XP</button>}
        <button onClick={onResume}>Resume</button>
      </div>
    </div>
  )
}
