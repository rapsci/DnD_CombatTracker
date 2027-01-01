import { describe, expect, it } from 'vitest'
import { depthOf, pathTo, placeOf } from './places'

describe('places', () => {
  it('leads to an encounter through its adventure', () => {
    expect(pathTo({ adventure: 'a', encounter: 'e' })).toEqual([{ adventure: 'a' }, { adventure: 'a', encounter: 'e' }])
  })

  it('keeps pages and adventures right below the main menu', () => {
    expect(pathTo({ page: 'backup' })).toEqual([{ page: 'backup' }])
    expect(pathTo({ adventure: 'a', member: 'm' })).toEqual([{ adventure: 'a', member: 'm' }])
  })

  it('leads to an entry through its list', () => {
    expect(pathTo({ page: 'monsters', entry: 'Ogre' })).toEqual([{ page: 'monsters' }, { page: 'monsters', entry: 'Ogre' }])
  })

  it('leads to a spell through the list of its section', () => {
    expect(pathTo({ page: 'rules', section: 'spells', entry: 'Bless' })).toEqual([
      { page: 'rules', section: 'spells' }, { page: 'rules', section: 'spells', entry: 'Bless' },
    ])
  })

  it('knows the list of every entry', () => {
    const section = (kind: 'rule' | 'item', name: string) => placeOf({ kind, name })?.section
    expect(placeOf({ kind: 'monster', name: 'Ogre' })).toEqual({ page: 'monsters', entry: 'Ogre' })
    expect([section('item', 'Bag of Holding'), section('rule', 'Prone'), section('rule', 'Hidden Pit')])
      .toEqual(['items', 'rules', 'hazards'])
  })

  it('counts the steps back to the main menu', () => {
    expect([null, { page: 'monsters' } as const, { adventure: 'a' }, { adventure: 'a', encounter: 'e' }].map(depthOf))
      .toEqual([0, 1, 1, 2])
  })
})
