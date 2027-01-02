import { describe, expect, it } from 'vitest'
import {
  addAdventure, addGroup, addXp, deleteAdventure, deleteGroup, deleteMember, downState, longRest, needsRest, newAdventure,
  mergeData, newGroup, renameGroup, saveMember, shortRest, updateAdventure,
} from './adventures'
import {
  addCombatants, addMember, damage, deathState, emptyCombat, heal, removeCondition, setCondition, setDeathSaves, setTempHp,
} from './combat'
import { addEncounter, newEncounter } from './encounters'
import { applyCombat, undo } from './history'
import type { Adventure, AppData, Combat, PartyMember } from './types'

const member = (id: string, name: string, maxHp = 20): PartyMember =>
  ({ id, name, kind: 'pc', maxHp, ac: 15, initiativeBonus: 2 })

/** Jedes Adventure hat hier genau einen Encounter */
const withEncounter = (name: string) => addEncounter(newAdventure(name), { ...newEncounter('Ambush'), id: 'e' })
const fight = (a: Adventure, fn: (c: Combat) => Combat) => applyCombat(a, 'e', fn)
const back = (a: Adventure) => undo(a, 'e')
const combatOf = (a: Adventure) => a.encounters[0].combat

describe('adventures', () => {
  const strahd = withEncounter('Strahd')
  const phandelver = withEncounter('Phandelver')
  const data: AppData = [strahd, phandelver].reduce(addAdventure, { adventures: [], monsters: [] })

  it('starts with one empty group and no encounters', () => {
    expect(newAdventure('New')).toMatchObject({ parties: [{ name: 'Party', members: [] }], encounters: [] })
    expect(strahd.id).not.toBe(phandelver.id)
  })

  it('keeps combat and undo of other adventures untouched', () => {
    const join = (d: AppData, id: string) =>
      updateAdventure(d, id, (a) => fight(a, (c) => addCombatants(c, member('x', 'Aria'))))
    const both = join(join(data, strahd.id), phandelver.id)
    const undone = updateAdventure(both, strahd.id, back)
    expect(undone.adventures[0].encounters).toEqual([{ ...strahd.encounters[0], redo: [combatOf(both.adventures[0])] }])
    expect(undone.adventures[1]).toBe(both.adventures[1])
    expect(combatOf(undone.adventures[1]).combatants).toHaveLength(1)
  })

  it('stays the same when nothing changes, so a deletion can still be undone', () => {
    expect(updateAdventure(data, strahd.id, (a) => a)).toBe(data)
    expect(updateAdventure(data, 'unknown', () => strahd)).toBe(data)
  })

  it('merges an import: same id replaces, others stay or join', () => {
    const eye = { name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }
    const zed = { name: 'Zed', hp: 5, ac: 10, init: 0 }
    const updated = { ...strahd, name: 'Strahd 2' }
    const added = newAdventure('New')
    const merged = mergeData(
      { ...data, monsters: [eye, zed] },
      { adventures: [added, updated], monsters: [{ ...eye, hp: 120 }] },
    )
    expect(merged.adventures).toEqual([updated, phandelver, added])
    expect(merged.monsters).toEqual([{ ...eye, hp: 120 }, zed])
  })

  it('deletes only the chosen adventure', () => {
    expect(deleteAdventure(data, strahd.id).adventures).toEqual([phandelver])
  })
})

describe('party groups', () => {
  const second = newGroup('Hirelings')
  const start = addGroup(newAdventure('Strahd'), second)
  const first = start.parties[0]

  it('saves characters per group and updates the same name only there, keeping the id', () => {
    let a = saveMember(start, first.id, member('1', 'Aria'))
    a = saveMember(a, second.id, member('2', 'Aria'))
    a = saveMember(a, first.id, member('3', 'Aria', 30))
    expect(a.parties.map((g) => g.members)).toEqual([[member('1', 'Aria', 30)], [member('2', 'Aria')]])
    a = deleteMember(a, second.id, '2')
    expect(a.parties.map((g) => g.members.length)).toEqual([1, 0])
  })

  it('keeps the order and temp HP when a character is updated', () => {
    let a = saveMember(start, first.id, { ...member('1', 'Aria'), hp: 5 })
    a = saveMember(a, first.id, member('2', 'Borin'))
    a = { ...a, parties: a.parties.map((g) => ({ ...g, members: g.members.map((m) => ({ ...m, tempHp: 4 })) })) }
    a = saveMember(a, first.id, { ...member('3', 'Aria', 30), hp: 5 })
    expect(a.parties[0].members.map((m) => [m.name, m.hp, m.tempHp])).toEqual([['Aria', 5, 4], ['Borin', undefined, 4]])
  })

  it('keeps the level in range and the XP at its minimum or above', () => {
    const saved = (fields: Partial<PartyMember>) => {
      const { level, totalXp } = saveMember(start, first.id, { ...member('1', 'Aria'), ...fields }).parties[0].members[0]
      return [level, totalXp]
    }
    expect([saved({}), saved({ level: 5 }), saved({ level: 5, totalXp: 2700 }), saved({ level: 99, totalXp: 400_000 }), saved({ totalXp: -5 })])
      .toEqual([[undefined, undefined], [5, undefined], [5, 6500], [20, 400_000], [undefined, 0]])
  })

  it('renames a character by id, keeping everything else', () => {
    let a = saveMember(start, first.id, { ...member('1', 'Aria'), level: 3, totalXp: 1000 })
    a = saveMember(a, first.id, { ...a.parties[0].members[0], name: 'Aria Storm' })
    expect(a.parties[0].members).toEqual([{ ...member('1', 'Aria Storm'), level: 3, totalXp: 1000 }])
  })

  it('gives XP to the chosen characters and takes them back', () => {
    let a = saveMember(start, first.id, { ...member('1', 'Aria'), level: 3 })
    a = saveMember(a, first.id, member('2', 'Borin'))
    a = saveMember(a, second.id, member('3', 'Cleo'))
    const xp = (x: Adventure) => x.parties.flatMap((g) => g.members).map((m) => m.totalXp)
    const given = addXp(a, ['1', '2'], 75)
    expect([xp(given), xp(addXp(given, ['1', '2'], -75))]).toEqual([[975, 75, undefined], [900, 0, undefined]])
  })

  it('renames and deletes one group', () => {
    const a = renameGroup(start, second.id, 'Allies')
    expect(a.parties.map((g) => g.name)).toEqual(['Party', 'Allies'])
    expect(deleteGroup(a, first.id).parties.map((g) => g.name)).toEqual(['Allies'])
  })
})

describe('HP between combats', () => {
  const aria = member('1', 'Aria')
  const empty = withEncounter('Strahd')
  const start = { ...empty, parties: [newGroup('Party', [aria, member('2', 'Borin')])] }
  const fighting = fight(start, (c) => start.parties[0].members.reduce(addMember, c))
  const id = combatOf(fighting).combatants.find((c) => c.name === 'Aria')!.id
  const hpOf = (a: typeof start) => [a.parties[0].members[0].hp, a.parties[0].members[0].tempHp]

  it('follow the combat, also through undo and clearing', () => {
    let a = fight(fighting, (c) => damage(setTempHp(c, id, 3), id, 10))
    expect(hpOf(a)).toEqual([13, undefined])
    a = fight(a, (c) => setTempHp(c, id, 5))
    expect(hpOf(a)).toEqual([13, 5])
    expect(hpOf(back(back(a)))).toEqual([undefined, undefined])
    a = fight(a, () => emptyCombat)
    expect(hpOf(a)).toEqual([13, 5])
    const again = addMember(combatOf(a), a.parties[0].members[0]).combatants[0]
    expect([again.hp, again.tempHp, again.maxHp]).toEqual([13, 5, 20])
  })

  it('become full again through healing or a long rest', () => {
    const hurt = fight(fighting, (c) => damage(c, id, 10))
    expect(hpOf(fight(hurt, (c) => heal(c, id, 99)))).toEqual([undefined, undefined])
    const cleared = fight(hurt, () => emptyCombat)
    expect(longRest(cleared, cleared.parties[0].id).parties).toEqual(start.parties)
  })

  it('still arrive after the character was updated during the combat', () => {
    let a = saveMember(fighting, fighting.parties[0].id, member('9', 'Aria', 30), 'e')
    a = fight(a, (c) => setTempHp(c, id, 1))
    expect(hpOf(a)).toEqual([undefined, 1])
    a = fight(a, (c) => damage(c, id, 6))
    expect(hpOf(a)).toEqual([15, undefined])
  })

  it('rise in a short rest by what was rolled, but not for the unconscious', () => {
    const group = newGroup('Party', [
      { ...aria, hp: 5, tempHp: 2, exhaustion: 1 }, { ...member('2', 'Borin'), hp: 15 }, member('3', 'Cade'),
      { ...member('4', 'Mira'), hp: 0, deathSaves: { successes: 3, failures: 0 } },
    ])
    const a = { ...start, parties: [group] }
    const rested = shortRest(a, group.id, ['1', '2', '3', '4'].map((id) => ({ id, hp: 8 }))).parties[0].members
    expect(rested[0]).toMatchObject({ hp: 13, tempHp: 2, exhaustion: 1 })
    expect(rested[1]).toEqual(member('2', 'Borin'))
    expect(rested.slice(2)).toEqual(group.members.slice(2))
    expect(shortRest(a, group.id, [{ id: '1', hp: -3 }]).parties).toEqual(a.parties)
  })

  it('keep exhaustion, which a long rest lowers by one', () => {
    const levelOf = (a: typeof start) => a.parties[0].members[0].exhaustion
    const tire = (a: typeof start) => fight(a, (c) => setCondition(c, id, 'Exhaustion'))
    const tired = tire(tire(fighting))
    expect([levelOf(tired), levelOf(back(tired))]).toEqual([2, 1])
    expect(levelOf(fight(tired, (c) => removeCondition(c, id, 'Exhaustion')))).toBe(undefined)

    const cleared = fight(tired, () => emptyCombat)
    const again = addMember(combatOf(cleared), cleared.parties[0].members[0]).combatants[0]
    expect(again.conditions).toEqual([{ name: 'Exhaustion', level: 2 }])
    const group = cleared.parties[0].id
    const rested = longRest(cleared, group)
    expect([levelOf(rested), levelOf(longRest(rested, group))]).toEqual([1, undefined])
  })

  it('keep exhaustion when the character is updated, unless it is changed', () => {
    const group = start.parties[0].id
    const tired = saveMember(start, group, { ...aria, exhaustion: 3 })
    const levelAfter = (m: PartyMember) => saveMember(tired, group, m).parties[0].members[0].exhaustion
    expect([levelAfter(aria), levelAfter({ ...aria, exhaustion: 0 }), levelAfter({ ...aria, exhaustion: 9 })])
      .toEqual([3, undefined, 6])
  })

  it('tell who is dying, stable or dead, also through undo, and in the next combat', () => {
    const party = (a: typeof start) => a.parties[0]
    const state = (a: typeof start) => downState(party(a).members[0])
    const dying = fight(fighting, (c) => damage(c, id, 20))
    const stable = fight(dying, (c) => setDeathSaves(c, id, 'successes', 3))
    const dead = fight(stable, (c) => damage(c, id, 20))
    expect([fighting, dying, stable, dead, back(dead)].map(state)).toEqual([null, 'dying', 'stable', 'dead', 'stable'])
    expect(deathState(addMember(emptyCombat, party(dead).members[0]).combatants[0])).toBe('dead')

    expect(state(fight(stable, (c) => heal(c, id, 1)))).toBe(null)
    const rested = (a: typeof start) => longRest(a, party(a).id)
    expect([rested(dying).parties, rested(stable).parties]).toEqual([start.parties, start.parties])
    const tired = fight(dead, (c) => damage(setCondition(c, id, 'Exhaustion'), combatOf(dead).combatants.find((c) => c.name === 'Borin')!.id, 5))
    expect(rested(tired).parties[0].members).toEqual([party(tired).members[0], party(start).members[1]])
    expect([needsRest(party(tired).members[0]), needsRest(party(tired).members[1])]).toEqual([false, true])
    const edited = (hp: number) => saveMember(dead, party(dead).id, { ...aria, hp })
    expect([state(edited(0)), state(edited(5)), party(edited(5)).members[0].deathSaves]).toEqual(['dead', null, undefined])
    expect(state(saveMember(start, party(start).id, { ...aria, hp: 0 }))).toBe('dying')
    // Aus einem älteren Stand
    expect(downState({ ...aria, hp: 0 })).toBe('down')
  })

  it('die at exhaustion 6 and come back with one level less', () => {
    const party = (a: typeof start) => a.parties[0]
    const ariaOf = (a: typeof start) => party(a).members[0]
    let dead = fighting
    for (let i = 0; i < 6; i++) dead = fight(dead, (c) => setCondition(c, id, 'Exhaustion'))
    expect([downState(ariaOf(dead)), ariaOf(dead).exhaustion, downState(ariaOf(back(dead)))]).toEqual(['dead', 6, null])
    expect(ariaOf(longRest(dead, party(dead).id))).toBe(ariaOf(dead))

    const cleared = fight(dead, () => emptyCombat)
    expect(deathState(addMember(combatOf(cleared), ariaOf(cleared)).combatants[0])).toBe('dead')
    expect(ariaOf(fight(dead, (c) => heal(c, id, 1)))).toMatchObject({ hp: 1, exhaustion: 5 })
    const edited = (m: Partial<PartyMember>) => ariaOf(saveMember(cleared, party(cleared).id, { ...ariaOf(cleared), ...m }))
    expect(edited({ hp: 4 })).toMatchObject({ hp: 4, exhaustion: 5 })
    expect(edited({ hp: 4, exhaustion: 2 })).toMatchObject({ hp: 4, exhaustion: 2 })
    expect(downState(edited({ ac: 18 }))).toBe('dead')
    expect(downState(ariaOf(saveMember(start, party(start).id, { ...aria, exhaustion: 6 })))).toBe('dead')
  })

  it('leave level and XP alone', () => {
    const a = saveMember(fighting, fighting.parties[0].id, { ...aria, level: 3, totalXp: 1000 }, 'e')
    const hurt = fight(a, (c) => damage(c, id, 5))
    for (const x of [hurt, back(hurt), longRest(fight(hurt, () => emptyCombat), a.parties[0].id)]) {
      expect(x.parties[0].members[0]).toMatchObject({ level: 3, totalXp: 1000 })
    }
    expect(combatOf(hurt).combatants.some((c) => 'level' in c || 'totalXp' in c)).toBe(false)
  })

  it('leave passive scores alone and out of the combat', () => {
    const scores = { passive: { perception: 14 }, spellDc: 15 }
    const a = saveMember(start, start.parties[0].id, { ...aria, ...scores })
    const hurt = fight(fight(a, (c) => a.parties[0].members.reduce(addMember, c)), (c) => damage(c, c.combatants[0].id, 5))
    expect(hurt.parties[0].members[0]).toMatchObject({ hp: 15, ...scores })
    expect(combatOf(hurt).combatants.some((c) => 'passive' in c || 'spellDc' in c)).toBe(false)
  })

  it('adds nobody twice', () => {
    expect(addMember(combatOf(fighting), aria)).toBe(combatOf(fighting))
    const old = addCombatants(emptyCombat, aria)
    expect(addMember(old, aria)).toBe(old)
  })
})
