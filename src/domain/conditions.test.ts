import { describe, expect, it } from 'vitest'
import { addCombatants, emptyCombat, nextTurn, removeCondition, setCondition, setRoll } from './combat'
import { conditionName, effectRef, isBuff, searchConditions } from './conditions'
import { BUFF_NAMES, CONDITION_NAMES } from './types'

describe('condition search', () => {
  it('lists everything for an empty query, conditions first', () => {
    expect(searchConditions(' ')).toEqual([...CONDITION_NAMES, ...BUFF_NAMES])
  })

  it('filters from the first letter and ranks name starts first', () => {
    expect(searchConditions('p').slice(0, 2)).toEqual(['Paralyzed', 'Petrified'])
    expect(searchConditions('po')).toEqual(['Poisoned'])
    expect(searchConditions('shield')).toEqual(['Shield', 'Shield of Faith'])
    expect(searchConditions('xyz')).toEqual([])
  })

  it('also finds own texts that are already set', () => {
    expect(searchConditions('hunt')).toEqual([])
    expect(searchConditions('hunt', ["Hunter's Mark", 'Prone'])).toEqual(["Hunter's Mark"])
  })
})

describe('condition names', () => {
  it('uses the known spelling and keeps new texts', () => {
    expect(conditionName(' poisoned ')).toBe('Poisoned')
    expect(conditionName("hunter's mark", ["Hunter's Mark"])).toBe("Hunter's Mark")
    expect(conditionName(' On fire ')).toBe('On fire')
  })

  it('knows which names are buffs', () => {
    expect([isBuff('Bless'), isBuff('Poisoned'), isBuff('On fire')]).toEqual([true, false, false])
  })
})

describe('setting conditions', () => {
  const added = addCombatants(emptyCombat, { name: 'A', kind: 'pc', maxHp: 10, ac: 12, initiativeBonus: 1 })
  const id = added.combatants[0].id
  const start = setRoll(added, id, 10)

  it('counts own texts down and removes them', () => {
    let c = setCondition(nextTurn(start), id, 'On fire', { rounds: 2 })
    c = nextTurn(c)
    expect(c.combatants[0].conditions).toEqual([{ name: 'On fire', rounds: 1 }])
    expect(nextTurn(c).combatants[0].conditions).toEqual([])
    expect(removeCondition(c, id, 'On fire').combatants[0].conditions).toEqual([])
  })

  it('replaces the duration when set again', () => {
    const c = setCondition(setCondition(start, id, 'Bless', { rounds: 2 }), id, 'Bless', { rounds: 10 })
    expect(c.combatants[0].conditions).toEqual([{ name: 'Bless', rounds: 10 }])
  })

  it('raises exhaustion by one level each time, up to 6', () => {
    const levels = []
    let c = start
    for (let i = 0; i < 7; i++) {
      c = setCondition(c, id, 'Exhaustion')
      levels.push(c.combatants[0].conditions[0].level)
    }
    expect(levels).toEqual([1, 2, 3, 4, 5, 6, 6])
  })
})

describe('rules behind effects', () => {
  it('finds the condition, the spell or nothing', () => {
    expect(effectRef('Prone')).toEqual({ kind: 'rule', name: 'Prone' })
    expect(effectRef('Concentration')).toEqual({ kind: 'rule', name: 'Concentration' })
    expect(effectRef('Resistance')).toEqual({ kind: 'spell', name: 'Resistance' })
    expect(effectRef('Enlarged')).toEqual({ kind: 'spell', name: 'Enlarge/Reduce' })
    expect(effectRef('bane')).toEqual({ kind: 'spell', name: 'Bane' })
    expect(effectRef('Marked by Bor')).toBeUndefined()
  })
})
