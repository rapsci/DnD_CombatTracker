import { describe, expect, it } from 'vitest'
import { newAdventure, newGroup } from './adventures'
import {
  addCombatants, addCounter, addMember, damage, damageMany, editCombatant, emptyCombat, failSave, heal, keepConcentration, move, nextTurn,
  previousTurn, removeCombatant, removeCondition, setCondition, setDeathSaves, setNote, setRoll, setRollForAll, setTempHp, toggleReaction,
} from './combat'
import { addEncounter, newEncounter } from './encounters'
import { addToEncounter, applyCombat, describeChange, redo, undo } from './history'
import type { Adventure, Combat } from './types'

const template = (name: string) => ({ name, kind: 'monster' as const, maxHp: 10, ac: 12, initiativeBonus: 1 })

/** Mira und zwei Goblins mit gleicher Initiative, Mira zuerst */
function fight(): Combat {
  let c = addCombatants(addCombatants(emptyCombat, { ...template('Mira'), kind: 'pc' }), template('Goblin'), 2)
  for (const x of c.combatants) c = setRoll(c, x.id, x.name === 'Mira' ? 15 : 10)
  return c
}
const idOf = (c: Combat, name: string) => c.combatants.find((x) => x.name === name)!.id

describe('redo', () => {
  const start = addEncounter(newAdventure('Test'), { ...newEncounter('Ambush'), id: 'e', combat: fight() })
  const change = (a: Adventure, fn: (c: Combat) => Combat) => applyCombat(a, 'e', fn)
  const back = (a: Adventure) => undo(a, 'e')
  const forth = (a: Adventure) => redo(a, 'e')
  const combatOf = (a: Adventure) => a.encounters[0].combat
  const mira = idOf(combatOf(start), 'Mira')
  const hit = change(change(start, (c) => damage(c, mira, 3)), (c) => damage(c, mira, 2))

  it('brings back what undo took, step by step', () => {
    const undone = back(back(hit))
    expect(combatOf(undone)).toEqual(combatOf(start))
    expect(combatOf(forth(undone))).toEqual(hit.encounters[0].history[1])
    expect(forth(forth(undone))).toEqual(hit)
    expect(forth(hit)).toBe(hit)
    expect(back(start)).toBe(start)
  })

  it('is gone after a new change, but not after one without effect', () => {
    const undone = back(hit)
    expect(change(undone, (c) => damage(c, 'unknown', 1))).toBe(undone)
    expect(change(undone, (c) => damage(c, mira, 1)).encounters[0]).not.toHaveProperty('redo')
  })

  it('leaves other encounters alone', () => {
    const two = addEncounter(start, newEncounter('Lair'))
    expect(change(two, (c) => damage(c, mira, 1)).encounters[1]).toBe(two.encounters[1])
    expect(applyCombat(two, 'unknown', () => emptyCombat)).toBe(two)
  })
})

describe('addToEncounter', () => {
  const party = newGroup('Party', [{ ...template('Mira'), id: 'm', kind: 'pc' as const, hp: 9 }])
  const base = { ...newAdventure('Test'), parties: [party] }
  const old = addMember(emptyCombat, { ...party.members[0], hp: 2 })
  const a = [
    { ...newEncounter('Paused'), id: 'e', combat: old }, { ...newEncounter('Over'), id: 'f', finished: true as const },
  ].reduce(addEncounter, base)

  it('adds to a paused fight without touching the HP of the party', () => {
    const joined = addToEncounter(a, 'e', { ...template('Garrick'), basedOn: 'Ogre' })
    expect(joined.encounters[0].combat.combatants.map((c) => c.name)).toEqual(['Mira', 'Garrick'])
    expect(joined.parties).toBe(a.parties)
    expect(undo(joined, 'e').encounters[0].combat).toEqual(old)
  })

  it('leaves finished encounters alone', () => {
    expect(addToEncounter(a, 'f', template('Garrick')).encounters).toEqual(a.encounters)
  })
})

describe('description of a change', () => {
  const c = fight()
  const [mira, g1, g2] = ['Mira', 'Goblin 1', 'Goblin 2'].map((n) => idOf(c, n))
  const running = nextTurn(c)
  /** Goblin 1 ist dran und muss würfeln */
  const turn = nextTurn(setCondition(running, g1, 'Frightened', { save: { ability: 'WIS', dc: 12 } }))
  const caster = setCondition(setCondition(c, mira, 'Concentration'), g1, 'Hold', { heldBy: mira })
  const all = [mira, g1, g2].map((id) => ({ id, share: 'full' as const }))

  it.each<[string, Combat, Combat]>([
    ['Add Wolf', c, addCombatants(c, template('Wolf'))],
    ['Exhaustion on Mira', c, Array.from({ length: 6 }).reduce<Combat>((acc) => setCondition(acc, mira, 'Exhaustion'), c)],
    ['Add 2 combatants', c, addCombatants(c, template('Wolf'), 2)],
    ['Remove Goblin 2', c, removeCombatant(c, g2)],
    ['Remove Mira', running, removeCombatant(running, mira)],
    ['Clear list', c, emptyCombat],
    ['Start combat', c, running],
    ['Next turn', running, nextTurn(running)],
    ['Previous turn', nextTurn(running), previousTurn(nextTurn(running))],
    ['Edit Mira', c, editCombatant(c, mira, { ...template('Mira'), initiativeBonus: 4 })],
    ['Initiative of 2 combatants', c, setRollForAll(c, g1, 3)],
    ['Change order', c, move(c, g2, -1)],
    ['Damage Goblin 2', c, damage(c, g2, 3)],
    ['Damage 3 combatants', c, damageMany(c, all, 3)],
    ['Damage Mira', caster, damage(caster, mira, 99)],
    ['Heal Mira', damage(c, mira, 5), heal(damage(c, mira, 5), mira, 2)],
    ['Temp HP of Mira', c, setTempHp(c, mira, 5)],
    ['Death saves of Mira', damage(c, mira, 10), setDeathSaves(damage(c, mira, 10), mira, 'failures', 1)],
    ['Poisoned on 2 combatants', c, setCondition(setCondition(c, g1, 'Poisoned'), g2, 'Poisoned')],
    ['Stunned on Mira', caster, setCondition(caster, mira, 'Stunned')],
    ['End concentration of Mira', caster, removeCondition(caster, mira, 'Concentration')],
    ['End Hold on Goblin 1', caster, removeCondition(caster, g1, 'Hold')],
    ['Concentration save of Mira', damage(caster, mira, 1), keepConcentration(damage(caster, mira, 1), mira)],
    ['Notes of Mira', c, setNote(c, mira, 'hidden')],
    ['Reaction of Goblin 2', running, toggleReaction(running, g2)],
    ['Failed save of Goblin 1', turn, failSave(turn, g1, 'Frightened')],
    ['End Frightened on Goblin 1', turn, removeCondition(turn, g1, 'Frightened')],
    ['Uses of Goblin 1', c, addCounter(c, g1, { name: 'Recharge', max: 1 })],
    ['Change', c, c],
  ])('%s', (text, before, after) => {
    expect(describeChange(before, after)).toBe(text)
  })
})
