import { describe, expect, it } from 'vitest'
import { addGroup, newAdventure, newGroup } from './adventures'
import { newEncounter } from './encounters'
import { findAnything } from './find'
import type { AppData, PartyMember } from './types'

const mira: PartyMember = { id: 'm1', name: 'Mira', kind: 'pc', maxHp: 20, ac: 15, initiativeBonus: 2 }
const open = newEncounter('Mirror Hall')
const done = { ...newEncounter('Old Mire'), finished: true as const }
const adventure = {
  ...addGroup(newAdventure('The Mire'), { ...newGroup('Heroes'), members: [mira] }),
  encounters: [open, done],
}
const data: AppData = { adventures: [adventure], monsters: [{ name: 'Mire Hag', hp: 50, ac: 14, init: 1 }] }

describe('findAnything', () => {
  it('finds adventures, encounters, characters and own monsters', () => {
    expect(findAnything(data, 'mir').map((h) => [h.kind, h.name])).toEqual([
      ['character', 'Mira'], ['monster', 'Mire Hag'], ['encounter', 'Mirror Hall'], ['encounter', 'Old Mire'],
      ['adventure', 'The Mire'],
    ])
  })

  it('leads to the right place', () => {
    const place = (query: string) => findAnything(data, query)[0].place
    expect(place('the mire')).toEqual({ adventure: adventure.id })
    expect(place('mirror')).toEqual({ adventure: adventure.id, encounter: open.id })
    expect(place('old mire')).toEqual({ adventure: adventure.id })
    expect(place('mira')).toEqual({ adventure: adventure.id, member: 'm1' })
    expect(place('mire hag')).toEqual({ page: 'monsters', entry: 'Mire Hag' })
  })

  it('finds nothing without a query and no bundled monsters', () => {
    expect(findAnything(data, ' ')).toEqual([])
    expect(findAnything(data, 'aboleth')).toEqual([])
  })

  it('has a key of its own for every hit, even in a copied adventure', () => {
    const copy = { ...adventure, id: 'copy' }
    const hits = findAnything({ ...data, adventures: [adventure, copy] }, 'mir')
    expect(new Set(hits.map((h) => h.key)).size).toBe(hits.length)
  })
})
