import { describe, expect, it } from 'vitest'
import { crOf, rewardOf, xpForCr, xpOf } from './challenge'
import { addCombatants, damage, editCombatant, emptyCombat, removeCombatant } from './combat'
import { hasMonster, SRD_MONSTERS } from './monsters'
import { CHALLENGE_RATINGS, type Combat, type Template } from './types'

const template = (name: string, fields: Partial<Template> = {}): Template =>
  ({ name, kind: 'monster', maxHp: 10, ac: 12, initiativeBonus: 1, ...fields })
const fight = (...list: Template[]) => list.reduce((c, t) => addCombatants(c, t), emptyCombat)
const defeat = (c: Combat, ...names: string[]) =>
  names.reduce((acc, name) => damage(acc, acc.combatants.find((x) => x.name === name)!.id, 99), c)

describe('challenge rating', () => {
  it('prefers the stored one and falls back to the SRD monster with that name', () => {
    expect(crOf({ name: 'Goblin Warrior' })).toBe('1/4')
    expect(crOf({ name: 'goblin warrior 2' })).toBe('1/4')
    expect(crOf({ name: 'Goblin Warrior', cr: '3' })).toBe('3')
    expect(crOf({ name: 'Eye Tyrant' })).toBeUndefined()
  })

  it('gives the XP of the 2024 rules', () => {
    const xp = ['0', '1/8', '1/4', '1/2', '1', '5', '10', '17', '20', '21', '24', '30'] as const
    expect(xp.map(xpForCr)).toEqual([10, 25, 50, 100, 200, 1800, 5900, 18000, 25000, 33000, 62000, 155000])
    const of = (name: string) => xpOf({ name })
    expect(['Commoner', 'Goblin Warrior', 'Ogre', 'Archmage', 'Shrieker Fungus'].map(of)).toEqual([10, 50, 450, 8400, 0])
  })

  it('is known for every SRD monster, and only three give no XP', () => {
    for (const m of SRD_MONSTERS) expect(CHALLENGE_RATINGS).toContain(m.cr)
    expect(SRD_MONSTERS.filter((m) => xpOf(m) === 0).map((m) => m.name)).toEqual(['Giant Fly', 'Seahorse', 'Shrieker Fungus'])
  })

  it('lets own XP win, e.g. in a lair', () => {
    expect(xpOf({ name: 'Aboleth', cr: '10', xp: 7200 })).toBe(7200)
    expect(xpOf({ name: 'Aboleth', xp: 0 })).toBe(0)
  })

  it('comes along into the combat, also without XP, and can be edited', () => {
    let c = fight(template('Spore', { cr: '0', xp: 0 }))
    expect(c.combatants[0]).toMatchObject({ cr: '0', xp: 0 })
    c = editCombatant(c, c.combatants[0].id, { ...template('Spore'), cr: '2', xp: undefined })
    expect(xpOf(c.combatants[0])).toBe(450)
  })

  it('counts as a change of an own monster', () => {
    const own = { name: 'Eye Tyrant', hp: 100, ac: 15, init: 3, cr: '13' as const }
    expect(hasMonster([own], { ...own })).toBe(true)
    expect([{ ...own, cr: '14' as const }, { ...own, xp: 1 }].map((m) => hasMonster([own], m))).toEqual([false, false])
  })
})

describe('reward', () => {
  const pc = (name: string) => template(name, { kind: 'pc' })
  const c = fight(
    pc('Aria'), pc('Borin'), pc('Cleo'), template('Ogre'), template('Wolf'), template('Dog', { side: 'ally', cr: '1' }),
    template('Eye Tyrant'),
  )

  it('adds up defeated enemies and shares it among the characters', () => {
    expect(rewardOf(c)).toEqual({ total: 0, each: 0, unknown: 0 })
    expect(rewardOf(defeat(c, 'Ogre', 'Wolf', 'Dog', 'Aria'))).toEqual({ total: 500, each: 166, unknown: 0 })
  })

  it('counts enemies who got away on demand and says whose XP are unknown', () => {
    expect(rewardOf(defeat(c, 'Ogre'), true)).toEqual({ total: 500, each: 166, unknown: 1 })
  })

  it('still counts defeated enemies who were removed, but only those', () => {
    const remove = (x: Combat, name: string) => removeCombatant(x, x.combatants.find((y) => y.name === name)!.id)
    const running = defeat({ ...c, round: 1, activeId: c.combatants[0].id }, 'Ogre', 'Dog', 'Eye Tyrant')
    const left = ['Ogre', 'Dog', 'Eye Tyrant', 'Wolf'].reduce(remove, running)
    expect(left.defeated).toEqual([{ name: 'Ogre' }, { name: 'Eye Tyrant' }])
    expect(rewardOf(left)).toEqual({ total: 450, each: 150, unknown: 1 })
    expect(remove(defeat(c, 'Ogre'), 'Ogre')).not.toHaveProperty('defeated')
  })

  it('has no share without characters', () => {
    expect(rewardOf(defeat(fight(template('Wolf')), 'Wolf'))).toEqual({ total: 50, each: null, unknown: 0 })
  })
})
