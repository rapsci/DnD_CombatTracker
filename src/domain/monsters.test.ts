import { describe, expect, it } from 'vitest'
import {
  cardOf, filterMonsters, findMonster, hasCard, legendaryCounters, saveMonster, SRD_MONSTERS, type Monster,
} from './monsters'

const snag: Monster = { name: 'Snaggletooth', hp: 30, ac: 15, init: 2, type: 'fey', cr: '1', basedOn: 'Goblin Boss' }
const cat: Monster = { name: 'House Cat King', hp: 9, ac: 12, init: 3 }
const srd = (name: string) => SRD_MONSTERS.find((m) => m.name === name)!

describe('cards of monsters', () => {
  it('finds the card by name, without the number and by origin', () => {
    const card = (name: string, basedOn?: string) => cardOf({ name, kind: 'monster', basedOn }, [snag, cat])
    expect(card('Goblin Warrior 12')).toBe('Goblin Warrior')
    expect(card('aboleth')).toBe('Aboleth')
    expect(card('Grubnik', 'Ogre')).toBe('Ogre')
    expect(card('Snaggletooth 2')).toBe('Snaggletooth')
    expect(card('House Cat King')).toBeUndefined()
    expect(cardOf({ name: 'Ogre', kind: 'pc' }, [])).toBeUndefined()
  })

  it('prefers the name over the origin', () => {
    expect(cardOf({ name: 'Goblin Boss', kind: 'monster', basedOn: 'Goblin Warrior' }, [])).toBe('Goblin Boss')
  })

  it('knows whether there is a card', () => {
    expect([snag, cat, srd('Ogre')].map(hasCard)).toEqual([true, false, true])
  })
})

describe('legendaryCounters', () => {
  it('creates counters, also for own versions of a legendary monster', () => {
    const counters = [
      { name: 'Legendary Resistance', max: 3 }, { name: 'Legendary Actions', max: 3, eachTurn: true },
    ]
    expect(legendaryCounters(srd('Adult Red Dragon'))).toEqual(counters)
    expect(legendaryCounters({ ...cat, name: 'Smolder', basedOn: 'Adult Red Dragon' })).toEqual(counters)
    expect(legendaryCounters(srd('Ogre'))).toEqual([])
  })
})

describe('saveMonster', () => {
  it('replaces the values but keeps what the form does not know', () => {
    const [saved] = saveMonster([snag], { name: 'snaggletooth', hp: 40, ac: 16, init: 2 })
    expect(saved).toEqual({ name: 'snaggletooth', hp: 40, ac: 16, init: 2, basedOn: 'Goblin Boss' })
  })
})

describe('findMonster', () => {
  it('prefers own monsters', () => {
    expect(findMonster('OGRE', [{ ...cat, name: 'Ogre' }])?.hp).toBe(9)
    expect(findMonster('ogre', [])?.name).toBe('Ogre')
    expect(findMonster('nobody', [])).toBeUndefined()
  })
})

describe('filterMonsters', () => {
  it('filters by type and CR range', () => {
    const names = filterMonsters(SRD_MONSTERS, { type: 'giant', from: '5', to: '8' }).map((m) => m.name)
    expect(names).toContain('Hill Giant')
    expect(names).not.toContain('Storm Giant')
    expect(filterMonsters(SRD_MONSTERS, { from: '1/8', to: '1/8' }).every((m) => m.cr === '1/8')).toBe(true)
  })

  it('drops monsters without a CR only when filtering by CR', () => {
    expect(filterMonsters([cat], {})).toEqual([cat])
    expect(filterMonsters([cat], { to: '30' })).toEqual([])
  })
})
