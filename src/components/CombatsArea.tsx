import { Fragment, useContext, useState } from 'react'
import { updateAdventure } from '../domain/adventures'
import { rewardOf } from '../domain/challenge'
import { baseName, sideOf, standing } from '../domain/combat'
import {
  addEncounter, awardXp, countByName, defaultName, deleteEncounter, duplicateEncounter, newEncounter, pendingAward,
  resumeEncounter, statusOf, takeBackXp, updateEncounter,
} from '../domain/encounters'
import { difficultyOf } from '../domain/levels'
import { findTreasures, hiddenAt, lootOf, pocketText } from '../domain/loot'
import type { Adventure, Encounter } from '../domain/types'
import { Icon } from './Icon'
import { Remove } from './Remove'
import { count, membersOf, nameList, number, xpText } from './text'
import { Token } from './Token'
import { useReveal } from './useReveal'

const SECTIONS = [
  ['running', 'In progress'],
  ['prepared', 'Prepared'],
  ['finished', 'Finished'],
] as const

interface Props {
  adventure: Adventure
  /** beendeter Encounter, der aufgeklappt sein soll */
  focus?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onOpen: (encounterId: string) => void
}

/** Alle Kämpfe des Adventures: laufende, vorbereitete und beendete */
export function CombatsArea({ adventure, focus, setAdventure, onOpen }: Props) {
  const [name, setName] = useState('')
  const fallback = defaultName(adventure)

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    const encounter = newEncounter(name.trim() || fallback)
    setAdventure((a) => addEncounter(a, encounter))
    onOpen(encounter.id)
  }

  return (
    <>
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
                <EncounterCard
                  key={e.id} adventure={adventure} encounter={e} focused={e.id === focus} setAdventure={setAdventure}
                  onOpen={() => onOpen(e.id)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

/** So viele Tokens passen auch am Handy in eine Zeile */
const MAX_TOKENS = 6

interface CardProps {
  adventure: Adventure
  encounter: Encounter
  focused: boolean
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onOpen: () => void
}

function EncounterCard({ adventure, encounter, focused, setAdventure, onOpen }: CardProps) {
  const remove = useContext(Remove)
  const [managing, setManaging] = useState(false)
  const [open, setOpen] = useState(focused)
  const card = useReveal<HTMLLIElement>(focused)
  const { id, name, combat, xpForAll } = encounter
  const status = statusOf(encounter)
  const finished = status === 'finished'
  const monsters = combat.combatants.filter((c) => c.kind === 'monster')
  const enemies = combat.combatants.filter((c) => sideOf(c) === 'enemy').length + (combat.defeated?.length ?? 0)
  const kinds = countByName(monsters)
  const rating = status === 'prepared' && difficultyOf(adventure, combat)?.rating
  const treasures = hiddenAt(lootOf(adventure), 'encounter', id).length
  const loot = treasures > 0 && ` · ${count(treasures, 'treasure')}`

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
    <li ref={card} className="panel">
      <button
        className="open-adventure"
        aria-expanded={finished ? open : undefined}
        onClick={() => (finished ? setOpen(!open) : onOpen())}
      >
        <strong>{name}</strong>
        {finished ? (
          <small>{count(combat.round, 'round')} · <b className="xp">{xpText(rewardOf(combat, xpForAll))}</b>{loot}</small>
        ) : status === 'running' ? (
          <small>Round {combat.round} · {standing(combat, 'enemy').length} of {enemies} {enemies === 1 ? 'enemy' : 'enemies'} standing{loot}</small>
        ) : (
          <small>{monsters.length ? count(monsters.length, 'monster') : 'No monsters yet'}{rating && ` · ${rating}`}{loot}</small>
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
          onFound={(ids) => setAdventure((a) => ({ ...a, loot: findTreasures(lootOf(a), ids) }))}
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
            onClick={() => remove(name, (d) => updateAdventure(d, adventure.id, (a) => deleteEncounter(a, id)))}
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
  /** mit den IDs der Schätze */
  onFound: (ids: string[]) => void
  onCountAll: () => void
  onResume: () => void
}

function FinishedDetails({ adventure, encounter, onAward, onTakeBack, onFound, onCountAll, onResume }: DetailsProps) {
  const { combat, xpForAll, awarded } = encounter
  const award = pendingAward(adventure, encounter)
  const remaining = standing(combat, 'enemy')
  const defeated = [
    ...combat.combatants.filter((c) => sideOf(c) === 'enemy' && !remaining.includes(c)), ...(combat.defeated ?? []),
  ]
  const characters = combat.combatants.filter((c) => c.kind === 'pc')
  const treasures = lootOf(adventure).treasures.filter((t) => t.encounter === encounter.id)
  const hidden = treasures.filter((t) => !t.found).map((t) => t.id)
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
        {treasures.map((t) => (
          <Fragment key={t.id}>
            <dt>Loot</dt>
            <dd>{t.name}: {pocketText(t) || 'empty'}{t.found && ' (found)'}</dd>
          </Fragment>
        ))}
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
        {hidden.length > 0 && <button className="primary" onClick={() => onFound(hidden)}>Found loot</button>}
        <button onClick={onResume}>Resume</button>
      </div>
    </div>
  )
}
