import { describe, expect, it } from 'vitest'
import {
  cardOf, countersOf, defensesOf, filterMonsters, findMonster, hasCard, npcTemplate, saveMonster, SRD_MONSTERS, type Monster,
} from './monsters'
import { parseStatBlock } from './statblock'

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

describe('countersOf', () => {
  it('creates counters, also for own versions of a legendary monster', () => {
    const counters = [
      { name: 'Legendary Resistance', max: 3 }, { name: 'Legendary Actions', max: 3, eachTurn: true },
      { name: 'Fire Breath', max: 1, recharge: 5 },
    ]
    expect(countersOf(srd('Adult Red Dragon'))).toEqual(counters)
    expect(countersOf({ ...cat, name: 'Smolder', basedOn: 'Adult Red Dragon' })).toEqual(counters)
    expect(countersOf(srd('Ogre'))).toEqual([])
  })
})

describe('defensesOf', () => {
  it('follows the card, also for numbered and renamed monsters', () => {
    const of = (name: string, basedOn?: string) => defensesOf({ name, kind: 'monster', basedOn }, [snag, cat])
    expect(of('Adult Red Dragon 2')).toEqual([['Immunities', 'Fire']])
    expect(of('Smolder', 'Adult Red Dragon')).toEqual([['Immunities', 'Fire']])
    expect([of('House Cat King'), of('Ogre'), defensesOf({ name: 'Adult Red Dragon', kind: 'pc' }, [])]).toEqual([[], [], []])
  })
})

describe('npcTemplate', () => {
  it('keeps the name of the NPC and the card and counters of the monster', () => {
    const t = npcTemplate({ id: '1', name: 'Garrick' }, srd('Archmage'), 'enemy')
    expect(t).toMatchObject({ name: 'Garrick', side: 'enemy', maxHp: srd('Archmage').hp, cr: '12', basedOn: 'Archmage' })
    expect(t.counters?.[0]).toEqual({ name: 'Misty Step', max: 3 })
    expect(cardOf(t, [])).toBe('Archmage')
    expect(cardOf(npcTemplate({ id: '1', name: 'Mad Cat' }, snag, 'ally'), [snag])).toBe('Snaggletooth')
  })
})

describe('pasted stat blocks', () => {
  const { monster } = parseStatBlock('Ogre\nLarge Giant, Chaotic Evil\nAC 12\nHP 99\nActions\nSlam. It hits.')

  it('are kept when the values are saved in a combat', () => {
    const [saved] = saveMonster([monster], { name: 'Ogre', hp: 120, ac: 13, init: 0 })
    expect([saved.hp, saved.stats]).toEqual([120, monster.stats])
  })

  it('count as a card of their own, without the counters of the SRD monster', () => {
    expect(hasCard({ ...monster, name: 'Mud Ogre' })).toBe(true)
    expect(cardOf({ name: 'Mud Ogre 3', kind: 'monster' }, [{ ...monster, name: 'Mud Ogre' }])).toBe('Mud Ogre')
    expect(countersOf({ ...monster, name: 'Lich' })).toEqual([])
    const spitter = parseStatBlock('Spitter\nLarge Giant, Chaotic Evil\nAC 12\nHP 99\nActions\nSpit (Recharge 5-6). It hits.\nHop (2/Day). It jumps.')
    expect(countersOf(spitter.monster)).toEqual([{ name: 'Spit', max: 1, recharge: 5 }, { name: 'Hop', max: 2 }])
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
