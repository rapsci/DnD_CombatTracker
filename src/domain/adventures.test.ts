import { describe, expect, it } from 'vitest'
import {
  addAdventure, addGroup, deleteAdventure, deleteGroup, deleteMember, newAdventure, newGroup, renameGroup, saveMember,
  updateAdventure,
} from './adventures'
import { addCombatants } from './combat'
import { applyCombat, undo } from './history'
import type { AppData, PartyMember } from './types'

const member = (id: string, name: string, maxHp = 20): PartyMember =>
  ({ id, name, kind: 'pc', maxHp, ac: 15, initiativeBonus: 2 })

describe('adventures', () => {
  const strahd = newAdventure('Strahd')
  const phandelver = newAdventure('Phandelver')
  const data: AppData = [strahd, phandelver].reduce(addAdventure, { adventures: [], monsters: [] })

  it('starts with one empty group and no combat', () => {
    expect(strahd.parties).toMatchObject([{ name: 'Party', members: [] }])
    expect(strahd.combat.combatants).toEqual([])
    expect(strahd.id).not.toBe(phandelver.id)
  })

  it('keeps combat and undo of other adventures untouched', () => {
    const fight = (d: AppData, id: string) =>
      updateAdventure(d, id, (a) => applyCombat(a, (c) => addCombatants(c, member('x', 'Aria'))))
    const both = fight(fight(data, strahd.id), phandelver.id)
    const undone = updateAdventure(both, strahd.id, undo)
    expect(undone.adventures[0]).toEqual(strahd)
    expect(undone.adventures[1]).toBe(both.adventures[1])
    expect(undone.adventures[1].combat.combatants).toHaveLength(1)
  })

  it('deletes only the chosen adventure', () => {
    expect(deleteAdventure(data, strahd.id).adventures).toEqual([phandelver])
  })
})

describe('party groups', () => {
  const second = newGroup('Hirelings')
  const start = addGroup(newAdventure('Strahd'), second)
  const first = start.parties[0]

  it('saves characters per group and replaces the same name only there', () => {
    let a = saveMember(start, first.id, member('1', 'Aria'))
    a = saveMember(a, second.id, member('2', 'Aria'))
    a = saveMember(a, first.id, member('3', 'Aria', 30))
    expect(a.parties.map((g) => g.members)).toEqual([[member('3', 'Aria', 30)], [member('2', 'Aria')]])
    a = deleteMember(a, second.id, '2')
    expect(a.parties.map((g) => g.members.length)).toEqual([1, 0])
  })

  it('renames and deletes one group', () => {
    const a = renameGroup(start, second.id, 'Allies')
    expect(a.parties.map((g) => g.name)).toEqual(['Party', 'Allies'])
    expect(deleteGroup(a, first.id).parties.map((g) => g.name)).toEqual(['Allies'])
  })
})
