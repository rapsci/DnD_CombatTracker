import { describe, expect, it } from 'vitest'
import { newAdventure, newGroup } from './adventures'
import { addCombatants, addMember, emptyCombat } from './combat'
import { DIFFICULTIES, difficultyOf, fitting, levelForXp, levelUpOf, totalXpOf, xpAtLevel, xpForLevel } from './levels'
import { SRD_MONSTERS, templateOf } from './monsters'
import type { Adventure, Combat, PartyMember, Template } from './types'

const member = (name: string, fields: Partial<PartyMember> = {}): PartyMember =>
  ({ id: name, name, kind: 'pc', maxHp: 20, ac: 15, initiativeBonus: 2, ...fields })
const monster = (xp?: number, fields: Partial<Template> = {}): Template =>
  ({ name: 'Thing', kind: 'monster', maxHp: 10, ac: 12, initiativeBonus: 1, ...(xp === undefined ? {} : { xp }), ...fields })

describe('levels', () => {
  it('follow the XP table', () => {
    expect([0, 299, 300, 899, 900, 354_999, 355_000, 999_999].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 19, 20, 20])
    expect([1, 5, 20].map(xpForLevel)).toEqual([0, 6500, 355_000])
  })

  it('come with their minimum XP', () => {
    expect(totalXpOf(member('Aria', { level: 5 }))).toBe(6500)
    expect(totalXpOf(member('Aria', { level: 5, totalXp: 100 }))).toBe(6500)
    expect(totalXpOf(member('Aria', { level: 5, totalXp: 7000 }))).toBe(7000)
    expect(totalXpOf(member('Aria'))).toBe(0)
  })

  it('keep what was earned before the level was known', () => {
    const at = (fields: Partial<PartyMember>, level?: number) => xpAtLevel(member('Aria', fields), level)
    expect([at({ totalXp: 450 }, 5), at({ totalXp: 450 }, 1), at({ totalXp: 450 }), at({}, 5)]).toEqual([6950, 450, 450, undefined])
    expect([at({ level: 4, totalXp: 6600 }, 5), at({ level: 5, totalXp: 6950 }), at({ level: 5, totalXp: 6000 })]).toEqual([6600, 450, 0])
  })

  it('are due when the XP are enough, also several at once', () => {
    const due = (level: number | undefined, totalXp?: number) => levelUpOf(member('Aria', { level, totalXp }))
    expect([due(4), due(4, 6499), due(4, 6500), due(1, 3000), due(20, 999_999), due(undefined, 6500)])
      .toEqual([null, null, 5, 4, null, null])
  })
})

describe('difficulty', () => {
  const party = (...members: PartyMember[]): Adventure =>
    ({ ...newAdventure('Strahd'), parties: [newGroup('Empty'), newGroup('Heroes', members)] })
  const against = (...xp: (number | undefined)[]): Combat =>
    xp.reduce<Combat>((c, x) => addCombatants(c, monster(x)), emptyCombat)
  // Low 300, Moderate 450, High 800
  const two = party(member('Aria', { level: 3 }), member('Borin', { level: 3 }))

  it('suggests what still fits, strongest first', () => {
    const names = (list: { name: string }[]) => list.map((m) => m.name)
    const foe = (name: string, xp?: number) => ({ name, hp: 1, ac: 1, init: 0, ...(xp === undefined ? {} : { xp }) })
    const foes = [foe('Rat', 10), foe('Brute', 450), foe('Ogre King', 451), foe('Bandit', 200), foe('Harmless', 0), foe('Riddle')]
    expect(names(fitting(two, emptyCombat, 'Moderate', foes))).toEqual(['Brute', 'Bandit', 'Rat'])
    expect(names(fitting(two, against(250), 'Moderate', foes))).toEqual(['Bandit', 'Rat'])
    expect(names(fitting(two, emptyCombat, 'Moderate', foes, 3))).toEqual(['Rat'])
    expect(fitting(party(member('Aria')), emptyCombat, 'High', foes)).toEqual([])
    expect(fitting(newAdventure('Empty'), emptyCombat, 'High', foes)).toEqual([])
  })

  it('never suggests more than the chosen difficulty', () => {
    const before = addCombatants(emptyCombat, monster(100), 2)
    for (const [i, difficulty] of DIFFICULTIES.entries()) {
      for (const count of [1, 2, 5]) {
        for (const m of fitting(two, before, difficulty, SRD_MONSTERS, count)) {
          const d = difficultyOf(two, addCombatants(before, templateOf(m, 'enemy'), count))!
          expect([m.name, DIFFICULTIES.findIndex((x) => x === d.rating)]).toEqual([m.name, expect.toBeOneOf([0, 1, 2].slice(0, i + 1))])
        }
      }
    }
  })

  it('is the smallest budget the enemies stay within', () => {
    const rate = (xp: number) => difficultyOf(two, against(xp))?.rating
    expect([300, 301, 450, 451, 800, 801].map(rate)).toEqual(['Low', 'Moderate', 'Moderate', 'High', 'High', 'Above High'])
    expect(difficultyOf(two, against(100, 200)))
      .toEqual({ rating: 'Low', total: 300, weighted: 300, unknown: 0, budgets: [300, 450, 800], group: 'Heroes', characters: 2, noLevel: [] })
  })

  describe('with many enemies', () => {
    const heroes = (n: number, level: number) =>
      party(...Array.from({ length: n }, (_, i) => member(`Hero ${i}`, { level })))
    const many = (n: number, xp: number) => Array<number>(n).fill(xp)
    const of = (a: Adventure, ...xp: number[]) => difficultyOf(a, against(...xp))!

    it('rises faster than their XP, e.g. kobolds against three characters of level 1', () => {
      const rate = (n: number) => of(heroes(3, 1), ...many(n, 25)).rating
      expect([3, 4, 5, 6, 7].map(rate)).toEqual(['Low', 'Low', 'Moderate', 'High', 'Above High'])
      expect(of(heroes(3, 1), ...many(6, 25))).toMatchObject({ total: 150, weighted: 244 })
    })

    it('depends on how many characters face them', () => {
      // 6 schwache Gegner gegen vier Charaktere nennt auch das SRD als Beispiel für Low
      expect([2, 3, 4].map((n) => of(heroes(n, 1), ...many(6, 25)).rating)).toEqual(['Above High', 'High', 'Low'])
    })

    it('stays with the XP while the enemies are not outnumbering', () => {
      for (const n of [1, 4]) expect(of(heroes(4, 5), ...many(n, 450)).weighted).toBe(n * 450)
    })

    it('counts weak ones next to a boss less, and those without XP not at all', () => {
      const factor = (...xp: number[]) => { const d = of(heroes(3, 5), ...xp); return d.weighted / d.total }
      expect(factor(1800, ...many(7, 50))).toBeLessThan(factor(...many(8, 450)))
      expect(factor(1800, ...many(7, 50))).toBeGreaterThan(1)
      expect(factor(1800, ...many(20, 0))).toBe(1)
    })

    it('is no trouble for a high level', () => {
      expect(of(heroes(4, 10), ...many(20, 25)).rating).toBe('Low')
    })
  })

  it('counts the characters in the encounter instead of the group, each with the own level', () => {
    const mixed = party(member('Aria', { level: 1 }), member('Borin', { level: 5 }), member('Cleo', { level: 20 }))
    const [aria, borin] = mixed.parties[1].members
    const d = difficultyOf(mixed, [aria, borin].reduce(addMember, against(500)))
    expect(d).toMatchObject({ budgets: [550, 825, 1200], characters: 2 })
    expect(d).not.toHaveProperty('group')
  })

  it('ignores allies and names enemies without XP', () => {
    const c = addCombatants(against(100, undefined), monster(5000, { name: 'Dog', side: 'ally' }))
    expect(difficultyOf(two, c)).toMatchObject({ rating: 'Low', total: 100, unknown: 1 })
  })

  it('is open while a level is missing', () => {
    const some = party(member('Aria', { level: 3 }), member('Borin'))
    expect(difficultyOf(some, against(100))).toMatchObject({ rating: null, noLevel: ['Borin'] })
    const guest = addCombatants(addMember(against(100), two.parties[1].members[0]), { ...monster(), name: 'Guest', kind: 'pc' })
    expect(difficultyOf(two, guest)).toMatchObject({ rating: null, noLevel: ['Guest'] })
  })

  it('needs enemies and characters', () => {
    expect(difficultyOf(two, emptyCombat)).toBe(null)
    expect(difficultyOf(newAdventure('Empty'), against(100))).toBe(null)
  })
})
