import { allMembers, downState } from '../domain/adventures'
import { statusOf } from '../domain/encounters'
import { levelUpOf } from '../domain/levels'
import { coinsText, isEmpty, lootOf } from '../domain/loot'
import { freeNotesOf, npcsOf, sessionsOf } from '../domain/journal'
import { AREAS, type Area } from '../domain/places'
import { questsOf, questStatus } from '../domain/quests'
import type { Adventure } from '../domain/types'
import { AREA_INFO } from './areas'
import { Icon } from './Icon'
import { count, dayText, scoresOf } from './text'

interface Props {
  adventure: Adventure
  onArea: (area: Area, focus?: string) => void
  onOpen: (encounterId: string) => void
}

/** Zeilen einer Kachel, die erste ist die wichtigste */
type Lines = (string | false | undefined)[]

function combatLines({ encounters }: Adventure): Lines {
  const number = (status: string) => encounters.filter((e) => statusOf(e) === status).length
  const [running, prepared, finished] = ['running', 'prepared', 'finished'].map(number)
  return encounters.length
    ? [running > 0 && `${running} in progress`, prepared > 0 && `${prepared} prepared`, finished > 0 && `${finished} finished`]
    : ['No encounters yet']
}

function partyLines(adventure: Adventure): Lines {
  const members = allMembers(adventure)
  const levels = members.flatMap((m) => m.level ?? [])
  const [low, high] = [Math.min(...levels), Math.max(...levels)]
  const rising = members.filter((m) => levelUpOf(m) !== null).length
  const down = members.filter((m) => downState(m) !== null).length
  return members.length
    ? [
      count(members.length, 'character'), levels.length > 0 && `Level ${low === high ? low : `${low}–${high}`}`,
      rising > 0 && `${rising} can level up`, down > 0 && `${down} at 0 HP`,
    ]
    : ['No characters yet']
}

function lootLines(adventure: Adventure): Lines {
  const { stash, treasures } = lootOf(adventure)
  const prepared = treasures.filter((t) => !t.found).length
  return [
    isEmpty(stash) ? 'Nothing to hand out' : 'To hand out:', coinsText(stash.coins),
    stash.items.length > 0 && count(stash.items.length, 'item'), prepared > 0 && `${count(prepared, 'treasure')} prepared`,
  ]
}

function questLines(adventure: Adventure): Lines {
  const quests = questsOf(adventure)
  const number = (status: string) => quests.filter((q) => questStatus(q) === status).length
  const [open, done] = ['open', 'done'].map(number)
  return quests.length ? [open ? `${open} open` : 'None open', done > 0 && `${done} done`] : ['No quests yet']
}

function npcLines(adventure: Adventure): Lines {
  const npcs = npcsOf(adventure)
  const hostile = npcs.filter((n) => n.attitude === 'hostile' && !n.dead).length
  return npcs.length ? [count(npcs.length, 'person', 'people'), hostile > 0 && `${hostile} hostile`] : ['Nobody yet']
}

function noteLines(adventure: Adventure): Lines {
  const [sessions, free] = [sessionsOf(adventure).length, freeNotesOf(adventure).length]
  return sessions || free ? [sessions > 0 && count(sessions, 'session'), free > 0 && count(free, 'note')] : ['No notes yet']
}

const LINES: Record<Area, (a: Adventure) => Lines> = {
  combats: combatLines, party: partyLines, loot: lootLines, quests: questLines, npcs: npcLines, notes: noteLines,
}

const COLUMNS = ['Perception', 'Insight', 'Investigation', 'Spell DC']

/** Was der DM nachsieht, ohne jemanden würfeln zu lassen. Ohne Einträge gibt es die Tabelle nicht. */
function PartyGlance({ adventure }: { adventure: Adventure }) {
  const members = allMembers(adventure)
  const columns = COLUMNS.filter((label) => members.some((m) => scoresOf(m).some(([x]) => x === label)))
  if (!columns.length) return null
  return (
    <section className="panel glance">
      <h2>Party at a glance</h2>
      <small>AC, passive scores and spell save DC</small>
      <div className="table">
        <table>
          <thead><tr><th>Name</th><th>AC</th>{columns.map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <th scope="row">{m.name}</th>
                <td>{m.ac}</td>
                {columns.map((label) => <td key={label}>{scoresOf(m).find(([x]) => x === label)?.[1] ?? '–'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Einstieg ins Adventure: laufende Kämpfe zum Weiterspielen, darunter eine Kachel mit dem Stand jedes Bereichs */
export function AdventureHub({ adventure, onArea, onOpen }: Props) {
  const running = adventure.encounters.filter((e) => statusOf(e) === 'running').reverse()
  const lastSession = sessionsOf(adventure)[0]
  return (
    <>
      {running.map(({ id, name, combat }) => (
        <button key={id} className="continue" onClick={() => onOpen(id)}>
          <Icon name="fighter" />
          <span className="entry">
            <strong>{name}</strong>
            <small>Round {combat.round} · {combat.combatants.find((c) => c.id === combat.activeId)?.name ?? 'Nobody'} is up</small>
          </span>
          <span>Continue</span>
        </button>
      ))}
      {lastSession?.text && (
        <button className="panel recap" onClick={() => onArea('notes', lastSession.id)}>
          <small>Last session · {lastSession.title || 'Untitled'} · {dayText(lastSession.date!)}</small>
          <span className="excerpt">{lastSession.text}</span>
        </button>
      )}
      <ul className="tiles">
        {AREAS.map((area) => (
          <li key={area}>
            <button onClick={() => onArea(area)}>
              <Icon name={AREA_INFO[area].icon} />
              <strong>{AREA_INFO[area].title}</strong>
              {LINES[area](adventure).map((line) => line && <small key={line}>{line}</small>)}
            </button>
          </li>
        ))}
      </ul>
      <PartyGlance adventure={adventure} />
    </>
  )
}
