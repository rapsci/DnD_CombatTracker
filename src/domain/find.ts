import { titleCase } from './identity'
import { SRD_MONSTERS, type Monster } from './monsters'
import { placeOf, type Place } from './places'
import { searchByName } from './search'
import { SRD_INDEX, titleOf, type Ref } from './srd'
import type { AppData, PartyMember } from './types'

interface Found {
  /** eindeutig in der Trefferliste */
  key: string
  name: string
  place: Place
}

/** adventure = Name des Adventures, zu dem der Treffer gehört. entry lässt sich auch nachschlagen, ohne hinzuspringen. */
export type Hit = Found & (
  | { kind: 'adventure' }
  | { kind: 'encounter'; adventure: string }
  | { kind: 'character'; adventure: string; member: PartyMember }
  | { kind: 'monster'; monster: Monster; entry: Ref }
  | { kind: 'entry'; info: string; entry: Ref }
)

const MAX_HITS = 40

const bundled = (kind: Ref['kind'], names: [name: string, info: string][]): Hit[] =>
  names.map(([name, info]) => {
    const entry = { kind, name }
    return { kind: 'entry', key: `${kind}/${name}`, name: titleOf(name), info, entry, place: placeOf(entry) }
  })

/** Alles aus dem SRD, einmal beim Start */
const SRD: Hit[] = [
  ...bundled('monster', SRD_MONSTERS.map((m) => [m.name, `${titleCase(m.type!)} · CR ${m.cr}`])),
  ...bundled('spell', SRD_INDEX.spells),
  ...bundled('item', SRD_INDEX.items),
  ...bundled('gear', SRD_INDEX.gear),
  ...bundled('rule', SRD_INDEX.rules),
]

/** Sucht erst in allem, was der DM angelegt hat, dann im SRD. Ein eigenes Monster verdeckt das mitgelieferte gleichen Namens. */
export function findAnything({ adventures, monsters }: AppData, query: string): Hit[] {
  const own: Hit[] = [
    ...adventures.flatMap(({ id, name: adventure, encounters, parties }): Hit[] => [
      { kind: 'adventure', key: id, name: adventure, place: { adventure: id } },
      ...encounters.map((e): Hit => ({
        kind: 'encounter', key: `${id}/${e.id}`, name: e.name, adventure,
        // Beendete lassen sich nicht öffnen, sie klappen in der Liste auf
        place: e.finished ? { adventure: id, area: 'combats', focus: e.id } : { adventure: id, encounter: e.id },
      })),
      ...parties.flatMap((g) => g.members).map((member): Hit => ({
        kind: 'character', key: `${id}/${member.id}`, name: member.name, adventure, member,
        place: { adventure: id, area: 'party', focus: member.id },
      })),
    ]),
    ...monsters.map((monster): Hit => {
      const entry = { kind: 'monster', name: monster.name } as const
      return { kind: 'monster', key: `own/${monster.name}`, name: monster.name, monster, entry, place: placeOf(entry) }
    }),
  ]
  const hidden = new Set(monsters.map((m) => m.name.toLowerCase()))
  const srd = SRD.filter((hit) => hit.kind !== 'entry' || hit.entry.kind !== 'monster' || !hidden.has(hit.name.toLowerCase()))
  return [
    ...searchByName(own, query),
    // wie bei den Monstern im Kampf erst ab zwei Zeichen, ein Buchstabe trifft fast alles
    ...(query.trim().length < 2 ? [] : searchByName(srd, query)),
  ].slice(0, MAX_HITS)
}
