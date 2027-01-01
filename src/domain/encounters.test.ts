import { describe, expect, it } from 'vitest'
import { newAdventure } from './adventures'
import { addCombatants, emptyCombat } from './combat'
import { addCreatures, addToCreatures, groupCreatures, removeOne, saveEncounter, updateEncounter } from './encounters'
import type { Template } from './types'

const template = (name: string, fields: Partial<Template> = {}): Template =>
  ({ name, kind: 'monster', maxHp: 10, ac: 12, initiativeBonus: 1, ...fields })
const names = (list: { name: string }[]) => list.map((x) => x.name)

describe('building an encounter', () => {
  it('numbers the monsters like in combat', () => {
    let creatures = addToCreatures([], template('Goblin'))
    expect(names(creatures)).toEqual(['Goblin'])
    creatures = addToCreatures(creatures, template('Wolf'))
    creatures = addToCreatures(creatures, template('Goblin'), 2)
    expect(names(creatures)).toEqual(['Goblin 1', 'Wolf', 'Goblin 2', 'Goblin 3'])
    expect(creatures[0]).toEqual(template('Goblin 1'))
  })

  it('groups equal monsters and removes them one by one', () => {
    let creatures = addToCreatures(addToCreatures([], template('Goblin'), 3), template('Goblin', { note: 'Boss' }))
    const groups = groupCreatures(creatures)
    expect(groups.map((g) => [g.template.name, g.count, g.template.note])).toEqual([
      ['Goblin', 3, undefined], ['Goblin', 1, 'Boss'],
    ])
    creatures = removeOne(creatures, groups[0])
    expect(names(creatures)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 4'])
    expect(groupCreatures(removeOne(creatures, groups[1]))).toHaveLength(1)
  })
})

describe('loading an encounter', () => {
  const creatures = [template('Goblin 1'), template('Goblin 2')]

  it('keeps free names and numbers on when they are taken', () => {
    const once = addCreatures(emptyCombat, creatures)
    expect(names(once.combatants)).toEqual(['Goblin 1', 'Goblin 2'])
    expect(names(addCreatures(once, creatures).combatants)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Goblin 4'])
  })

  it('leaves others in the combat alone', () => {
    const wolf = addCombatants(emptyCombat, template('Wolf'))
    expect(addCreatures(wolf, creatures).combatants[0]).toEqual(wolf.combatants[0])
  })
})

describe('saving an encounter', () => {
  it('replaces the same name and changes only the chosen one', () => {
    let a = saveEncounter(newAdventure('Strahd'), { id: '1', name: 'Ambush', creatures: [] })
    a = saveEncounter(a, { id: '2', name: 'Lair', creatures: [] })
    a = saveEncounter(a, { id: '3', name: 'Ambush', creatures: [template('Wolf')] })
    expect(a.encounters.map((x) => x.id)).toEqual(['2', '3'])
    a = updateEncounter(a, '2', (x) => ({ ...x, name: 'Den' }))
    expect(names(a.encounters)).toEqual(['Den', 'Ambush'])
  })
})
