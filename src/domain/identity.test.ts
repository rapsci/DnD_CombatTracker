import { describe, expect, it } from 'vitest'
import icons from '../data/icons.json'
import monsters from '../data/monsters.json'
import { addCombatants, editCombatant, emptyCombat } from './combat'
import { creatureTypeOf, describe as describeCreature, healthState, tokenNumber } from './identity'
import { CLASS_NAMES, CREATURE_TYPES } from './types'

describe('identity', () => {
  it('prefers the stored type and falls back to the SRD monster with that name', () => {
    expect(creatureTypeOf({ name: 'Wolf', type: 'fiend' })).toBe('fiend')
    expect(creatureTypeOf({ name: 'wolf' })).toBe('beast')
    expect(creatureTypeOf({ name: 'Adult Red Dragon 12' })).toBe('dragon')
    expect(creatureTypeOf({ name: 'Bandit boss Karl' })).toBeUndefined()
  })

  it('describes who somebody is, also without type or class', () => {
    expect(describeCreature({ name: 'Wolf 2', kind: 'monster', side: 'ally' })).toBe('Beast · Ally')
    expect(describeCreature({ name: 'Karl', kind: 'monster' })).toBe('Enemy')
    expect(describeCreature({ name: 'Aria', kind: 'pc', class: 'bard' })).toBe('Bard · Player')
    expect(describeCreature({ name: 'Wolf', kind: 'pc' })).toBe('Player')
  })

  it('reads the number of monsters only', () => {
    expect(tokenNumber({ name: 'Wolf 12', kind: 'monster' })).toBe('12')
    expect(tokenNumber({ name: 'Wolf', kind: 'monster' })).toBeUndefined()
    expect(tokenNumber({ name: 'Unit 7', kind: 'pc' })).toBeUndefined()
  })

  it('is bloodied at half HP or less', () => {
    expect(healthState({ hp: 8, maxHp: 15 })).toBe('healthy')
    expect(healthState({ hp: 7, maxHp: 15 })).toBe('bloodied')
    expect(healthState({ hp: 5, maxHp: 10 })).toBe('bloodied')
    expect(healthState({ hp: 0, maxHp: 10 })).toBe('down')
  })

  it('has an icon for every type and class and only known types in the monster list', () => {
    for (const key of [...CREATURE_TYPES, ...CLASS_NAMES]) expect(icons).toHaveProperty(key)
    for (const m of monsters) expect(CREATURE_TYPES).toContain(m.type)
  })

  it('carries type and class into the combat and lets them be edited', () => {
    const base = { maxHp: 10, ac: 10, initiativeBonus: 0 }
    let combat = addCombatants(emptyCombat, { ...base, name: 'Karl', kind: 'monster', type: 'humanoid' })
    combat = addCombatants(combat, { ...base, name: 'Aria', kind: 'pc', class: 'bard' })
    expect(combat.combatants.map((c) => c.type ?? c.class)).toEqual(['humanoid', 'bard'])
    combat = editCombatant(combat, combat.combatants[1].id, { ...base, name: 'Aria', class: 'rogue' })
    expect(combat.combatants[1].class).toBe('rogue')
  })
})
