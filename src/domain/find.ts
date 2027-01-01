import type { Monster } from './monsters'
import type { Place } from './places'
import { searchByName } from './search'
import type { AppData, PartyMember } from './types'

interface Found {
  /** eindeutig in der Trefferliste */
  key: string
  name: string
  place: Place
}

/** adventure = Name des Adventures, zu dem der Treffer gehört */
export type Hit = Found & (
  | { kind: 'adventure' }
  | { kind: 'encounter'; adventure: string }
  | { kind: 'character'; adventure: string; member: PartyMember }
  | { kind: 'monster'; monster: Monster }
)

const MAX_HITS = 30

/** Sucht in allem, was der DM angelegt hat. Mitgelieferte Monster fehlen, für sie gibt es keinen Ort zum Hinspringen. */
export function findAnything({ adventures, monsters }: AppData, query: string): Hit[] {
  const all: Hit[] = [
    ...adventures.flatMap(({ id, name: adventure, encounters, parties }): Hit[] => [
      { kind: 'adventure', key: id, name: adventure, place: { adventure: id } },
      ...encounters.map((e): Hit => ({
        kind: 'encounter', key: `${id}/${e.id}`, name: e.name, adventure,
        // Beendete lassen sich nicht öffnen, sie stehen in der Übersicht
        place: e.finished ? { adventure: id } : { adventure: id, encounter: e.id },
      })),
      ...parties.flatMap((g) => g.members).map((member): Hit => ({
        kind: 'character', key: `${id}/${member.id}`, name: member.name, adventure, member,
        place: { adventure: id, member: member.id },
      })),
    ]),
    ...monsters.map((monster): Hit => ({
      kind: 'monster', key: `monster/${monster.name}`, name: monster.name, monster, place: { page: 'monsters' },
    })),
  ]
  return searchByName(all, query).slice(0, MAX_HITS)
}
