import { describe, expect, it } from 'vitest'
import { depthOf, pathTo, placeOf, type Place } from './places'

describe('places', () => {
  it('leads to an encounter through its adventure', () => {
    expect(pathTo({ adventure: 'a', encounter: 'e' }))
      .toEqual([{ adventure: 'a' }, { adventure: 'a', area: 'combats' }, { adventure: 'a', encounter: 'e' }])
  })

  it('keeps pages and adventures right below the main menu', () => {
    expect(pathTo({ page: 'backup' })).toEqual([{ page: 'backup' }])
    expect(pathTo({ page: 'dice' })).toEqual([{ page: 'dice' }])
    expect(pathTo({ adventure: 'a' })).toEqual([{ adventure: 'a' }])
  })

  it('leads to an area through the overview of its adventure', () => {
    const party = { adventure: 'a', area: 'party', focus: 'm' } as const
    expect(pathTo(party)).toEqual([{ adventure: 'a' }, party])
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
    const places: Place[] = [
      null, { page: 'monsters' }, { adventure: 'a' }, { adventure: 'a', area: 'combats' }, { adventure: 'a', encounter: 'e' },
    ]
    expect(places.map(depthOf)).toEqual([0, 1, 1, 2, 3])
  })
})
