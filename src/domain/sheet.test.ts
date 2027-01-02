import { describe, expect, it } from 'vitest'
import { addGroup, longRest, needsRest, needsShortRest, newAdventure, newGroup, saveMember, shortRest, updateMember } from './adventures'
import { standardUses } from './classes'
import { addMember, damage } from './combat'
import { addEncounter, newEncounter } from './encounters'
import { applyCombat, undo } from './history'
import {
  classFeaturesOf, cycleSkill, editSheet, gainsAt, hitDiceOf, passiveOf, preparedOf, proficiencyOf, recover, recoveryOf, refillLong, refillShort,
  ruleOf, saveOf, scoreFor, setUse, setUsed, skillOf, spellDcOf, stepAbility, toggleInspired, toggleSave, usesOf, type Skill,
} from './sheet'
import { ABILITIES } from './srd'
import type { Adventure, ClassName, PartyMember } from './types'

const hero = (role: ClassName, level?: number, abilities?: number[]): PartyMember => ({
  id: 'm', name: 'Mira', kind: 'pc', maxHp: 20, ac: 15, initiativeBonus: 2, class: role,
  ...(level ? { level } : {}), ...(abilities ? { sheet: { abilities } } : {}),
})
/** z. B. "Level 1 slots 2, Arcane Recovery 1" */
const tokens = (m: PartyMember) => usesOf(m).map((u) => `${u.name} ${u.max}`).join(', ')
const used = (m: PartyMember, name: string) => usesOf(m).find((u) => u.name === name)?.used

describe('tokens by class and level', () => {
  it('knows the levels of a starter adventure', () => {
    expect([1, 2, 3].map((n) => tokens(hero('fighter', n)))).toEqual([
      'Second Wind 2', 'Second Wind 2, Action Surge 1', 'Second Wind 2, Action Surge 1',
    ])
    expect([1, 2, 3].map((n) => tokens(hero('rogue', n)))).toEqual(['', '', ''])
    expect([1, 2, 3].map((n) => tokens(hero('cleric', n)))).toEqual([
      'Level 1 slots 2', 'Level 1 slots 3, Channel Divinity 2', 'Level 1 slots 4, Level 2 slots 2, Channel Divinity 2',
    ])
    expect([1, 2, 3].map((n) => tokens(hero('wizard', n)))).toEqual([
      'Level 1 slots 2, Arcane Recovery 1', 'Level 1 slots 3, Arcane Recovery 1',
      'Level 1 slots 4, Level 2 slots 2, Arcane Recovery 1',
    ])
  })

  it('knows higher levels and other classes', () => {
    const slots = (role: ClassName, level: number) =>
      standardUses(role, level, () => 0).filter((u) => u.slot).map((u) => u.max).join('')
    expect(slots('wizard', 20)).toBe('433332211')
    expect(slots('paladin', 20)).toBe('43332')
    expect(slots('ranger', 1)).toBe('2')
    expect(usesOf(hero('warlock', 11))).toMatchObject([{ name: 'Pact Magic slots', max: 3, slot: 5 }, {}, {}, { max: 1 }])
    expect(tokens(hero('monk', 5))).toBe('Focus Points 5, Uncanny Metabolism 1')
    expect(tokens(hero('bard', 1, [10, 10, 10, 10, 10, 16]))).toContain('Bardic Inspiration 3')
    expect(tokens(hero('bard', 1))).toContain('Bardic Inspiration 1')
  })

  it('needs a class and a level', () => {
    expect(usesOf(hero('wizard'))).toEqual([])
    expect(hitDiceOf(hero('wizard'))).toBeNull()
  })

  it('tells what a level brings', () => {
    expect(gainsAt(hero('fighter', 1), 2)).toEqual([{ name: 'Action Surge', from: 0, to: 1 }])
    expect(gainsAt(hero('wizard', 2), 3)).toEqual([
      { name: 'Level 1 slots', from: 3, to: 4 }, { name: 'Level 2 slots', from: 0, to: 2 },
    ])
    expect(gainsAt(hero('warlock', 2), 3)).toEqual([{ name: 'Pact Magic slots', from: 2, to: 2, slot: 2 }])
    expect(gainsAt(hero('rogue', 1), 2)).toEqual([])
  })
})

describe('using tokens', () => {
  const wizard = hero('wizard', 1)

  it('stays within what there is', () => {
    expect(used(setUsed(wizard, 'Level 1 slots', 9), 'Level 1 slots')).toBe(2)
    expect(setUsed(wizard, 'Level 1 slots', -1)).toBe(wizard)
    expect(setUsed(wizard, 'Level 9 slots', 1)).toBe(wizard)
    expect(setUsed(setUsed(wizard, 'Level 1 slots', 1), 'Level 1 slots', 0)).toEqual(wizard)
  })

  it('keeps what was used after a level-up', () => {
    const next = { ...setUsed(wizard, 'Level 1 slots', 2), level: 2 }
    expect(usesOf(next)[0]).toMatchObject({ max: 3, used: 2 })
  })

  it('takes the number of the DM instead and back', () => {
    const more = setUse(wizard, 'Level 1 slots', { name: 'Level 1 slots', max: 5 })
    expect(usesOf(more)[0]).toMatchObject({ max: 5, standard: 2, slot: 1 })
    expect(setUse(more, 'Level 1 slots', null)).toEqual(wizard)
    const none = setUse(setUsed(wizard, 'Level 1 slots', 1), 'level 1 slots', { name: 'level 1 slots', max: 0 })
    expect(usesOf(none)[0]).toMatchObject({ name: 'Level 1 slots', max: 0, used: 0 })
  })

  it('keeps own tokens next to those of the class', () => {
    const wand = setUse(hero('rogue', 1), 'Wand', { name: 'Wand', max: 3, short: 1 })
    const spent = setUsed(wand, 'Wand', 2)
    expect(usesOf(spent)).toEqual([{ name: 'Wand', max: 3, short: 1, used: 2 }])
    expect(used(refillShort(spent), 'Wand')).toBe(1)
  })

  it('refills by the rules of the rest', () => {
    const tired = ['Second Wind', 'Action Surge', 'Indomitable'].reduce((m, name) => setUsed(m, name, 2), hero('fighter', 17))
    const rested = refillShort(tired)
    expect(['Second Wind', 'Action Surge', 'Indomitable'].map((name) => used(rested, name))).toEqual([1, 0, 2])
    expect(refillLong(tired)).toEqual(hero('fighter', 17))
  })
})

describe('numbers of the sheet', () => {
  const cleric: PartyMember = { ...hero('cleric', 1), sheet: { abilities: [10, 8, 14, 12, 17, 13], skills: [{ name: 'Insight' }, { name: 'Perception', expertise: true }] } }

  it('adds the proficiency bonus', () => {
    expect([1, 4, 5, 9, 17, 20].map((level) => proficiencyOf({ level }))).toEqual([2, 2, 3, 4, 6, 6])
    expect([saveOf(cleric, 'WIS'), saveOf(cleric, 'DEX')]).toEqual([5, -1])
    expect([skillOf(cleric, 'Insight'), skillOf(cleric, 'Perception'), skillOf(cleric, 'Stealth')]).toEqual([5, 7, -1])
    expect(saveOf(editSheet(cleric, { saves: [] }), 'WIS')).toBe(3)
    expect(skillOf(hero('cleric', 1), 'Insight')).toBeUndefined()
  })

  it('computes passive scores and the spell DC unless the DM entered them', () => {
    expect([passiveOf(cleric, 'perception'), spellDcOf(cleric)]).toEqual([17, 13])
    expect(spellDcOf({ ...cleric, level: 5 })).toBe(14)
    expect([passiveOf({ ...cleric, passive: { perception: 20 } }, 'perception'), spellDcOf({ ...cleric, spellDc: 15 })]).toEqual([20, 15])
    expect(spellDcOf(hero('rogue', 1, [10, 10, 10, 10, 10, 10]))).toBeUndefined()
  })
})

describe('changing the numbers', () => {
  const times = (n: number, fn: (m: PartyMember) => PartyMember, m: PartyMember) => Array.from({ length: n }).reduce<PartyMember>(fn, m)

  it('steps the modifier within the limits', () => {
    const fresh = hero('wizard', 1)
    expect(stepAbility(fresh, 'INT', 1).sheet).toEqual({ abilities: [10, 10, 10, 12, 10, 10], byModifier: true })
    const high = times(30, (m) => stepAbility(m, 'INT', 1), fresh)
    const low = times(30, (m) => stepAbility(m, 'INT', -1), fresh)
    expect([saveOf(high, 'INT'), saveOf(low, 'INT')]).toEqual([12, -3])
    expect(stepAbility(high, 'INT', 1)).toBe(high)
    expect(stepAbility(low, 'INT', -1)).toBe(low)
  })

  it('steps the score where scores are entered', () => {
    const m = hero('wizard', 1, [15, 1, 30, 10, 10, 10])
    expect(stepAbility(m, 'STR', 1).sheet).toEqual({ abilities: [16, 1, 30, 10, 10, 10] })
    expect(stepAbility(m, 'DEX', -1)).toBe(m)
    expect(stepAbility(m, 'CON', 1)).toBe(m)
    // Nur die Anzeige wechselt, der ungerade Score bleibt bis zum nächsten Schritt
    expect(stepAbility(editSheet(m, { byModifier: true }), 'STR', 1).sheet?.abilities?.[0]).toBe(16)
  })

  it('stores saves only where they differ from the class', () => {
    const m = hero('wizard', 1, [10, 10, 10, 10, 10, 10])
    const more = toggleSave(m, 'DEX')
    expect(more.sheet?.saves).toEqual(['INT', 'WIS', 'DEX'])
    expect(toggleSave(more, 'DEX')).toEqual(m)
    expect(toggleSave(toggleSave(toggleSave(m, 'INT'), 'WIS'), 'INT').sheet?.saves).toEqual(['INT'])
    expect(toggleSave(toggleSave(m, 'INT'), 'WIS').sheet?.saves).toEqual([])
  })

  it('goes from untrained to proficient to expertise and back', () => {
    const m = hero('rogue', 1, [10, 14, 10, 10, 10, 10])
    const seen = [1, 2, 3].map((n) => skillOf(times(n, (x) => cycleSkill(x, 'Stealth'), m), 'Stealth'))
    expect(seen).toEqual([4, 6, 2])
    expect(times(3, (x) => cycleSkill(x, 'Stealth'), m)).toEqual(m)
  })
})

describe('a sheet from a starter set', () => {
  /** nur Modifikatoren, in der Reihenfolge STR DEX CON INT WIS CHA */
  const wizard: PartyMember = {
    ...hero('wizard', 1),
    sheet: {
      abilities: [0, 2, 1, 3, 2, -1].map(scoreFor), byModifier: true, restHp: 4,
      skills: ['Arcana', 'History', 'Investigation', 'Nature'].map((name) => ({ name })),
    },
  }

  it('gives the numbers printed there', () => {
    expect(ABILITIES.map((a) => saveOf(wizard, a))).toEqual([0, 2, 1, 5, 4, -1])
    expect(['Athletics', 'Stealth', 'Arcana', 'History', 'Investigation', 'Nature', 'Religion', 'Perception', 'Persuasion']
      .map((s) => skillOf(wizard, s as Skill))).toEqual([0, 2, 5, 5, 5, 5, 3, 2, -1])
    expect(spellDcOf(wizard)).toBe(13)
    expect(preparedOf(wizard)).toEqual({ count: 0, max: 4 })
    expect(hitDiceOf(wizard)).toBeNull()
  })

  it('can be copied one tap at a time', () => {
    const steps = ABILITIES.flatMap((a, i) => {
      const mod = [0, 2, 1, 3, 2, -1][i]
      return Array.from({ length: Math.abs(mod) }, () => (m: PartyMember) => stepAbility(m, a, mod > 0 ? 1 : -1))
    })
    const skills = (['Arcana', 'History', 'Investigation', 'Nature'] as const).map((s) => (m: PartyMember) => cycleSkill(m, s))
    const copied = [...steps, ...skills].reduce((m, tap) => tap(m), hero('wizard', 1))
    expect(copied).toEqual(editSheet(wizard, { restHp: undefined }))
  })

  it('brings spell slots back once per long rest', () => {
    const back = (m: PartyMember, name: string, count: number) => recover(m, [{ name, count }])
    expect(recoveryOf(wizard)).toBeNull()
    const spent = setUsed(wizard, 'Level 1 slots', 2)
    expect(recoveryOf(spent)).toMatchObject({ levels: 1, slots: [{ name: 'Level 1 slots' }] })
    expect(back(spent, 'Level 1 slots', 2)).toBe(spent)
    expect(back(spent, 'Level 1 slots', 0)).toBe(spent)
    const rested = back(spent, 'Level 1 slots', 1)
    expect([used(rested, 'Level 1 slots'), used(rested, 'Arcane Recovery'), recoveryOf(rested)]).toEqual([1, 1, null])

    const third = setUsed(setUsed({ ...wizard, level: 3 }, 'Level 1 slots', 3), 'Level 2 slots', 2)
    expect(used(back(third, 'Level 1 slots', 2), 'Level 1 slots')).toBe(1)
    expect(used(back(third, 'Level 2 slots', 1), 'Level 2 slots')).toBe(1)
    expect(recover(third, [{ name: 'Level 1 slots', count: 1 }, { name: 'Level 2 slots', count: 1 }])).toBe(third)
  })

  it('knows what the class can do and where it is explained', () => {
    expect(classFeaturesOf(hero('fighter', 2)).map((f) => f.name)).toEqual([
      'Fighting Style', 'Second Wind', 'Weapon Mastery', 'Action Surge', 'Tactical Mind',
    ])
    expect(ruleOf(wizard, 'Level 1 slots')).toEqual({ kind: 'rule', name: 'Spellcasting (Wizard features)' })
    expect(ruleOf(wizard, 'Wand')).toBeUndefined()
  })
})

describe('sheet in the party', () => {
  const build = (m: PartyMember): Adventure =>
    addEncounter(addGroup({ ...newAdventure('A'), parties: [] }, { ...newGroup('Heroes', [m]), id: 'g' }), { ...newEncounter('E'), id: 'e' })
  const of = (a: Adventure) => a.parties[0].members[0]
  const fighter = hero('fighter', 2)

  it('changes one character and keeps the adventure when nothing changes', () => {
    const a = build(fighter)
    expect(of(updateMember(a, 'm', toggleInspired)).inspired).toBe(true)
    expect(updateMember(a, 'm', (m) => m)).toBe(a)
    expect(updateMember(a, 'gone', toggleInspired)).toBe(a)
  })

  it('survives the form, a fight and its undo, and never enters the fight', () => {
    const a = build(toggleInspired(setUsed(fighter, 'Second Wind', 1)))
    const saved = saveMember(a, 'g', { ...hero('fighter', 3), maxHp: 28 })
    expect(of(saved)).toMatchObject({ level: 3, inspired: true })
    expect(used(of(saved), 'Second Wind')).toBe(1)

    const joined = applyCombat(saved, 'e', (c) => addMember(c, of(saved)))
    const [c] = joined.encounters[0].combat.combatants
    expect('sheet' in c || 'inspired' in c).toBe(false)
    const hit = applyCombat(joined, 'e', (s) => damage(s, c.id, 5))
    const surged = updateMember(hit, 'm', (m) => toggleInspired(setUsed(m, 'Action Surge', 1)))
    const undone = undo(surged, 'e')
    expect(of(undone).hp).toBeUndefined()
    expect(of(undone).inspired).toBeUndefined()
    expect(used(of(undone), 'Action Surge')).toBe(1)
  })

  it('rests', () => {
    const tired = { ...setUsed(fighter, 'Second Wind', 2), hp: 5 }
    const short = of(shortRest(build(tired), 'g', [{ id: 'm', hp: 8, dice: 1 }]))
    expect([short.hp, used(short, 'Second Wind'), hitDiceOf(short)!.used]).toEqual([13, 1, 1])
    expect(of(longRest(build(toggleInspired(short)), 'g'))).toEqual({ ...fighter, inspired: true })
  })

  it('brings slots back in a short rest', () => {
    const wizard = setUsed(hero('wizard', 1), 'Level 1 slots', 1)
    expect(needsShortRest(wizard)).toBe(true)
    const a = shortRest(build(wizard), 'g', [{ id: 'm', hp: 0, slots: [{ name: 'Level 1 slots', count: 1 }] }])
    expect([used(of(a), 'Level 1 slots'), used(of(a), 'Arcane Recovery'), needsShortRest(of(a))]).toEqual([0, 1, false])
  })

  it('offers a rest for tokens alone, but not at 0 HP', () => {
    const tired = setUsed(fighter, 'Second Wind', 1)
    expect([needsShortRest(tired), needsRest(tired), needsShortRest(fighter), needsRest(fighter)]).toEqual([true, true, false, false])
    const down = { ...tired, hp: 0 }
    expect(needsShortRest(down)).toBe(false)
    expect(of(shortRest(build(down), 'g', []))).toBe(down)
    const dead = { ...down, deathSaves: { successes: 0, failures: 3 } }
    expect(of(longRest(build(dead), 'g'))).toBe(dead)
  })
})
