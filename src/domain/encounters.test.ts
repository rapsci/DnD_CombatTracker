import { describe, expect, it } from 'vitest'
import { longRest, newAdventure, newGroup, saveMember } from './adventures'
import { addCombatants, addMember, damage, emptyCombat, nextTurn, setCondition, setRoll } from './combat'
import {
  addCreatures, addEncounter, countByName, defaultName, deleteEncounter, duplicateEncounter, endEncounter, newEncounter,
  openEncounter, resumeEncounter, statusOf, updateEncounter,
} from './encounters'
import { applyCombat, undo } from './history'
import type { Adventure, PartyMember, Template } from './types'

const template = (name: string, fields: Partial<Template> = {}): Template =>
  ({ name, kind: 'monster', maxHp: 10, ac: 12, initiativeBonus: 1, ...fields })
const names = (list: { name: string }[]) => list.map((x) => x.name)

describe('creatures of an encounter', () => {
  const creatures = [template('Goblin 1'), template('Goblin 2')]

  it('keep free names and number on when they are taken', () => {
    const once = addCreatures(emptyCombat, creatures)
    expect(names(once.combatants)).toEqual(['Goblin 1', 'Goblin 2'])
    expect(names(addCreatures(once, creatures).combatants)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Goblin 4'])
  })

  it('leave others in the combat alone', () => {
    const wolf = addCombatants(emptyCombat, template('Wolf'))
    expect(addCreatures(wolf, creatures).combatants[0]).toEqual(wolf.combatants[0])
  })

  it('are counted by name without their number', () => {
    expect(countByName([...creatures, template('Wolf')])).toEqual([['Goblin', 2], ['Wolf', 1]])
  })
})

/** Aria (20 HP) in zwei laufenden Encounters, in jedem ein Wolf. Geöffnet wurde zuletzt "one". */
function two(): Adventure {
  const aria: PartyMember = { ...template('Aria', { kind: 'pc', maxHp: 20, ac: 15 }), id: 'p1' }
  let a: Adventure = { ...newAdventure('Strahd'), parties: [newGroup('Party', [aria])] }
  for (const id of ['one', 'two']) {
    a = addEncounter(a, { ...newEncounter(id, [template('Wolf')]), id })
    a = applyCombat(a, id, (c) => {
      const all = addMember(c, aria)
      return nextTurn(all.combatants.reduce((acc, x) => setRoll(acc, x.id, 10), all))
    })
  }
  return openEncounter(a, 'one')
}
const get = (a: Adventure, id: string) => a.encounters.find((e) => e.id === id)!
const fighter = (a: Adventure, id: string) => get(a, id).combat.combatants.find((c) => c.name === 'Aria')!
const hit = (a: Adventure, id: string, n: number) => applyCombat(a, id, (c) => damage(c, fighter(a, id).id, n))
const group = (a: Adventure) => a.parties[0].id

describe('encounters of an adventure', () => {
  it('have a free default name', () => {
    let a = newAdventure('Strahd')
    expect(defaultName(a)).toBe('Encounter 1')
    a = addEncounter(addEncounter(a, newEncounter('Encounter 3')), newEncounter('Lair'))
    expect(defaultName(a)).toBe('Encounter 4')
  })

  it('are prepared, running or finished and can be resumed as they were', () => {
    const a = two()
    expect(statusOf(newEncounter('New'))).toBe('prepared')
    expect(statusOf(get(a, 'one'))).toBe('running')
    const ended = endEncounter(hit(a, 'one', 3), 'one')
    expect(statusOf(get(ended, 'one'))).toBe('finished')
    expect(ended.encounters.map((e) => e.id)).toEqual(['two', 'one'])
    expect(openEncounter(ended, 'one')).toBe(ended)

    const counted = updateEncounter(ended, 'one', (e) => ({ ...e, xpForAll: true }))
    const resumed = resumeEncounter(counted, 'one')
    expect(get(resumed, 'one')).toEqual(get(hit(a, 'one', 3), 'one'))
    expect(fighter(undo(resumed, 'one'), 'one').hp).toBe(20)
  })

  it('can be duplicated with fresh monsters and deleted', () => {
    const a = two()
    const wolf = get(a, 'one').combat.combatants.find((c) => c.name === 'Wolf')!
    const hurt = applyCombat(a, 'one', (c) => damage(c, wolf.id, 4))
    const copy = duplicateEncounter(hurt, get(hurt, 'one')).encounters[2]
    expect([copy.name, statusOf(copy), copy.combat.combatants.map((c) => [c.name, c.hp, c.initiative])])
      .toEqual(['one (copy)', 'prepared', [['Wolf', 10, null]]])
    expect(deleteEncounter(a, 'one').encounters).toEqual([get(a, 'two')])
  })
})

describe('opening an encounter', () => {
  it('keeps undo only there', () => {
    const a = two()
    expect([get(a, 'one').history.length, get(a, 'two').history.length]).toEqual([1, 0])
    expect(openEncounter(a, 'one')).toBe(a)
    const redoable = undo(a, 'one')
    expect(get(openEncounter(redoable, 'two'), 'one')).not.toHaveProperty('redo')
  })

  it('brings the HP and exhaustion the characters have now', () => {
    const tired = applyCombat(hit(two(), 'one', 8), 'one', (c) => setCondition(c, c.combatants.find((x) => x.name === 'Aria')!.id, 'Exhaustion'))
    const other = openEncounter(tired, 'two')
    expect(fighter(other, 'two')).toMatchObject({ hp: 12, conditions: [{ name: 'Exhaustion', level: 1 }] })

    const rested = openEncounter(longRest(other, group(other)), 'one')
    expect(fighter(rested, 'one')).toMatchObject({ hp: 20, conditions: [] })
    expect(get(rested, 'one').history).toEqual([])
  })

  it('keeps death saves and a changed maximum while the party is the same', () => {
    const a = hit(hit(two(), 'one', 20), 'one', 1)
    expect(fighter(openEncounter(a, 'one'), 'one').deathSaves.failures).toBe(1)
    const aided = applyCombat(two(), 'one', (c) => ({
      ...c, combatants: c.combatants.map((x) => (x.name === 'Aria' ? { ...x, maxHp: 25, hp: 22 } : x)),
    }))
    expect(openEncounter(aided, 'one')).toBe(aided)
  })

  it('ends concentration at 0 HP and clears death saves above', () => {
    const casting = applyCombat(two(), 'two', (c) =>
      setCondition(c, c.combatants.find((x) => x.name === 'Aria')!.id, 'Concentration'))
    const down = openEncounter(hit(casting, 'one', 20), 'two')
    expect(fighter(down, 'two')).toMatchObject({ hp: 0, conditions: [] })
    const dying = hit(down, 'two', 1)
    expect(fighter(openEncounter(longRest(dying, group(dying)), 'two'), 'two').deathSaves).toEqual({ successes: 0, failures: 0 })
  })

  it('leaves characters alone who were deleted from the party', () => {
    const a = { ...two(), parties: [] }
    expect(openEncounter(a, 'one')).toBe(a)
  })
})

describe('a level-up', () => {
  const level = (a: Adventure, openId?: string) =>
    saveMember(a, group(a), { ...template('Aria', { kind: 'pc', maxHp: 30, ac: 16 }), id: 'x' }, openId)

  it('reaches paused encounters, but not the open and finished ones', () => {
    const a = level(endEncounter(addEncounter(two(), { ...get(two(), 'one'), id: 'three' }), 'two'), 'one')
    expect(['one', 'two', 'three'].map((id) => [fighter(a, id).maxHp, fighter(a, id).ac])).toEqual([[20, 15], [20, 15], [30, 16]])
  })

  it('leaves full characters full', () => {
    expect(fighter(openEncounter(level(two()), 'two'), 'two')).toMatchObject({ hp: 30, maxHp: 30 })
  })
})
