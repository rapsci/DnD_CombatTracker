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
    expect(findAnything(data, 'mir').filter((h) => h.kind !== 'entry').map((h) => [h.kind, h.name])).toEqual([
      ['character', 'Mira'], ['monster', 'Mire Hag'], ['encounter', 'Mirror Hall'], ['encounter', 'Old Mire'],
      ['adventure', 'The Mire'],
    ])
  })

  it('leads to the right place', () => {
    const place = (query: string) => findAnything(data, query)[0].place
    expect(place('the mire')).toEqual({ adventure: adventure.id })
    expect(place('mirror')).toEqual({ adventure: adventure.id, encounter: open.id })
    expect(place('old mire')).toEqual({ adventure: adventure.id, area: 'combats', focus: done.id })
    expect(place('mira')).toEqual({ adventure: adventure.id, area: 'party', focus: 'm1' })
    expect(place('mire hag')).toEqual({ page: 'monsters', entry: 'Mire Hag' })
  })

  it('finds loot with its owner, quests, NPCs and notes and opens them in their area', () => {
    const full: AppData = {
      adventures: [{
        ...adventure,
        loot: {
          stash: { coins: {}, items: [{ id: 'i1', name: 'Quartz idol' }] },
          carried: [{ member: 'm1', coins: {}, items: [{ id: 'i2', name: 'Quartz ring' }] }],
          treasures: [
            { id: 't1', name: 'Quartz chest', coins: {}, items: [{ id: 'i3', name: 'Quartz key' }] },
            { id: 't2', name: 'Old box', found: true, coins: {}, items: [{ id: 'i4', name: 'Quartz dust' }] },
          ],
        },
        quests: [{ id: 'q1', name: 'Quartz thieves' }], npcs: [{ id: 'n1', name: 'Quartz Olga', role: 'Smith' }],
        notes: [{ id: 'o1', title: 'Quartz clue', text: '' }],
      }],
      monsters: [],
    }
    const hits = findAnything(full, 'quartz').flatMap((h) => ('info' in h && h.kind !== 'entry' ? [[h.name, h.info, h.place?.area, h.place?.focus]] : []))
    expect(hits).toEqual([
      ['Quartz chest', 'Prepared treasure', 'loot', 't1'], ['Quartz clue', undefined, 'notes', 'o1'],
      ['Quartz idol', 'To hand out', 'loot', 'i1'], ['Quartz key', 'In Quartz chest', 'loot', 't1'],
      ['Quartz Olga', 'Smith', 'npcs', 'n1'], ['Quartz ring', 'Mira', 'loot', 'i2'], ['Quartz thieves', 'Open', 'quests', 'q1'],
    ])
  })

  it('finds nothing without a query', () => {
    expect(findAnything(data, ' ')).toEqual([])
  })

  it('finds everything in the SRD, after the own things', () => {
    const entries = (query: string) => findAnything(data, query).flatMap((h) => (h.kind === 'entry' ? [[h.entry.kind, h.name]] : []))
    expect(entries('aboleth')).toEqual([['monster', 'Aboleth']])
    expect(entries('fireball')[0]).toEqual(['spell', 'Fireball'])
    expect(entries('bag of holding')).toEqual([['item', 'Bag of Holding']])
    expect(entries('backpack')).toEqual([['gear', 'Backpack']])
    expect(entries('opportunity')).toEqual([['rule', 'Opportunity Attacks']])
    const kinds = findAnything(data, 'mir').map((h) => h.kind)
    expect(kinds.indexOf('entry')).toBe(kinds.length - kinds.filter((k) => k === 'entry').length)
  })

  it('searches the SRD from two characters on and hides monsters the DM has an own version of', () => {
    expect(findAnything(data, 'z')).toEqual([])
    const ogre = { name: 'Ogre', hp: 80, ac: 12, init: 0 }
    const names = (own: typeof data.monsters) =>
      findAnything({ ...data, monsters: own }, 'ogre').filter((h) => h.name === 'Ogre').map((h) => h.kind)
    expect([names([]), names([ogre])]).toEqual([['entry'], ['monster']])
  })

  it('has a key of its own for every hit, even in a copied adventure', () => {
    const copy = { ...adventure, id: 'copy' }
    const hits = findAnything({ ...data, adventures: [adventure, copy] }, 'mir')
    expect(new Set(hits.map((h) => h.key)).size).toBe(hits.length)
  })
})
