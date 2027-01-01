import { describe, expect, it } from 'vitest'
import { depthOf, pathTo } from './places'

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

  it('counts the steps back to the main menu', () => {
    expect([null, { page: 'monsters' } as const, { adventure: 'a' }, { adventure: 'a', encounter: 'e' }].map(depthOf))
      .toEqual([0, 1, 1, 2])
  })
})
