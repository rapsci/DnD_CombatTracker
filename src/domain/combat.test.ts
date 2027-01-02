import { describe, expect, it } from 'vitest'
import { newAdventure } from './adventures'
import {
  addCombatants, addCounter, canMove, concentrationDc, damage, damageMany, deathState, editCombatant, emptyCombat, enemiesDown,
  expiryRound, failSave, heal, keepConcentration, missingInitiative, move, nextTurn, previousTurn, removeCombatant, removeCondition, removeCounter,
  sameKind, setCondition, setCounterUsed, setDeathSaves, setNote, setRoll, setRollForAll, setTempHp, sideOf, standing, toggleReaction, toTemplate,
  upNext,
} from './combat'
import { addEncounter, newEncounter } from './encounters'
import { applyCombat, undo } from './history'
import { hasMonster, mergeMonsters, saveMonster, searchMonsters } from './monsters'
import type { Combat, Kind } from './types'

const template = (name: string, kind: Kind = 'monster') => ({ name, kind, maxHp: 10, ac: 12, initiativeBonus: 1 })
const names = (c: Combat) => c.combatants.map((x) => x.name)
const byName = (c: Combat, name: string) => c.combatants.find((x) => x.name === name)!
const active = (c: Combat) => c.combatants.find((x) => x.id === c.activeId)?.name

/** A (20), B (15), C (10) */
function three(): Combat {
  let c = emptyCombat
  for (const n of ['C', 'A', 'B']) c = addCombatants(c, template(n))
  for (const [n, i] of [['A', 20], ['B', 15], ['C', 10]] as const) c = setRoll(c, byName(c, n).id, i)
  return c
}

describe('adding and ordering', () => {
  it('numbers duplicates, including the first one', () => {
    let c = addCombatants(emptyCombat, template('Goblin'))
    expect(names(c)).toEqual(['Goblin'])
    c = addCombatants(c, template('Goblin'), 2)
    expect(names(c)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])
  })

  it('sorts by initiative and only moves within a tie', () => {
    let c = three()
    expect(names(c)).toEqual(['A', 'B', 'C'])
    expect(canMove(c, byName(c, 'B').id, -1)).toBe(false)
    c = setRoll(c, byName(c, 'B').id, 20)
    c = move(c, byName(c, 'B').id, -1)
    expect(names(c)).toEqual(['B', 'A', 'C'])
  })
})

describe('exhaustion 6', () => {
  const tire = (c: Combat, id: string) => Array.from({ length: 6 }).reduce<Combat>((acc) => setCondition(acc, id, 'Exhaustion'), c)

  it('defeats a monster, ends its concentration and skips its turn', () => {
    const start = nextTurn(three())
    const b = byName(start, 'B').id
    const c = tire(setCondition(start, b, 'Concentration'), b)
    expect(byName(c, 'B')).toMatchObject({ hp: 0, conditions: [{ name: 'Exhaustion', level: 6 }] })
    expect(active(nextTurn(c))).toBe('C')
    expect(byName(heal(c, b, 3), 'B')).toMatchObject({ hp: 3, conditions: [{ name: 'Exhaustion', level: 5 }] })
  })

  it('leaves the level alone when somebody is only unconscious', () => {
    const c = addCombatants(emptyCombat, template('Mira', 'pc'))
    const id = c.combatants[0].id
    const down = damage(setCondition(c, id, 'Exhaustion'), id, 10)
    expect(heal(down, id, 1).combatants[0].conditions).toEqual([{ name: 'Exhaustion', level: 1 }])
    expect(heal(setDeathSaves(down, id, 'failures', 3), id, 1).combatants[0].conditions).toEqual([])
  })
})

describe('initiative', () => {
  it('adds the bonus to the roll, also after the bonus changes', () => {
    let c = addCombatants(three(), template('D'))
    const id = byName(c, 'D').id
    c = setRoll(c, id, 12)
    expect([byName(c, 'D').roll, byName(c, 'D').initiative]).toEqual([12, 13])
    expect(names(c)).toEqual(['A', 'B', 'D', 'C'])
    c = editCombatant(c, id, { ...byName(c, 'D'), initiativeBonus: 10 })
    expect(byName(c, 'D').initiative).toBe(22)
    expect(names(c)).toEqual(['D', 'A', 'B', 'C'])
    c = setRoll(c, id, null)
    expect([byName(c, 'D').roll, byName(c, 'D').initiative]).toEqual([undefined, null])
  })
})

describe('one roll for a group', () => {
  const group = () => {
    let c = addCombatants(three(), template('Goblin'), 3)
    c = addCombatants(c, { ...template('Goblin'), side: 'ally' })
    return addCombatants(c, template('Goblin Boss'))
  }

  it('reaches all monsters of the same kind and side in order', () => {
    const c = group()
    const id = byName(c, 'Goblin 2').id
    expect(sameKind(c, id).map((x) => x.name)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])
    const rolled = setRollForAll(c, id, 16)
    expect(names(rolled)).toEqual(['A', 'Goblin 1', 'Goblin 2', 'Goblin 3', 'B', 'C', 'Goblin 4', 'Goblin Boss'])
    expect(byName(rolled, 'Goblin 3')).toMatchObject({ roll: 16, initiative: 17 })
  })

  it('leaves player characters alone', () => {
    const c = addCombatants(emptyCombat, template('Hero', 'pc'), 2)
    expect(sameKind(c, c.combatants[0].id)).toHaveLength(1)
  })
})

describe('notes and counters', () => {
  it('count uses up to the maximum and refill each turn only where wanted', () => {
    let c = nextTurn(three())
    const id = byName(c, 'B').id
    c = addCounter(c, id, { name: 'Legendary Resistance', max: 3 })
    c = addCounter(c, id, { name: 'Legendary Actions', max: 99, eachTurn: true })
    expect(byName(c, 'B').counters!.map((k) => k.max)).toEqual([3, 10])
    c = setCounterUsed(setCounterUsed(c, id, 'Legendary Resistance', 5), id, 'Legendary Actions', 2)
    expect(byName(c, 'B').counters!.map((k) => k.used)).toEqual([3, 2])
    c = nextTurn(c)
    expect([active(c), ...byName(c, 'B').counters!.map((k) => k.used)]).toEqual(['B', 3, undefined])
    c = removeCounter(removeCounter(c, id, 'Legendary Resistance'), id, 'Legendary Actions')
    expect(byName(c, 'B')).not.toHaveProperty('counters')
  })

  it('ask for the recharge roll at the start of each turn until it works', () => {
    const start = nextTurn(three())
    const id = byName(start, 'B').id
    const breath = (c: Combat) => byName(c, 'B').counters![0]
    const round = (c: Combat) => nextTurn(nextTurn(nextTurn(c)))
    const ready = nextTurn(addCounter(start, id, { name: 'Breath', max: 1, recharge: 5 }))
    expect(breath(round(ready)).due).toBeUndefined()
    const spent = setCounterUsed(ready, id, 'Breath', 1)
    expect([breath(spent).due, breath(nextTurn(spent)).due, breath(round(spent)).due]).toEqual([undefined, undefined, true])
    const failed = setCounterUsed(round(spent), id, 'Breath', 1)
    expect(breath(failed)).toEqual({ name: 'Breath', max: 1, recharge: 5, used: 1 })
    expect(breath(round(failed)).due).toBe(true)
    const back = setCounterUsed(round(spent), id, 'Breath', 0)
    expect([breath(back).used, breath(back).due, breath(round(back)).due]).toEqual([0, undefined, undefined])
    expect(breath(round(damage(spent, id, 10))).due).toBeUndefined()
    expect(toTemplate(byName(round(spent), 'B')).counters).toEqual([{ name: 'Breath', max: 1, recharge: 5 }])
  })

  it('stay in a template without the uses', () => {
    let c = three()
    const id = byName(c, 'A').id
    c = setNote(addCounter(c, id, { name: 'Breath', max: 1 }), id, ' flees at 5 HP ')
    c = setCounterUsed(c, id, 'Breath', 1)
    expect(toTemplate(byName(c, 'A'))).toEqual({
      ...template('A'), note: 'flees at 5 HP', counters: [{ name: 'Breath', max: 1 }],
    })
    expect(byName(setNote(c, id, ' '), 'A')).not.toHaveProperty('note')
  })
})

describe('repeated saves', () => {
  const start = nextTurn(three())
  const [a, b] = ['A', 'B'].map((n) => byName(start, n).id)
  const fear = (c: Combat, name = 'B') => byName(c, name).conditions[0]
  const save = { ability: 'WIS', dc: 15 } as const

  it('are due from the start of each turn of the target until answered', () => {
    const scared = setCondition(start, b, 'Frightened', { save })
    expect(fear(scared)).toEqual({ name: 'Frightened', save })
    const turn = nextTurn(scared)
    expect(fear(turn).saveDue).toBe(true)
    const failed = failSave(turn, b, 'Frightened')
    expect(fear(failed)).toEqual({ name: 'Frightened', save })
    expect(fear(nextTurn(nextTurn(nextTurn(failed)))).saveDue).toBe(true)
    expect(byName(removeCondition(turn, b, 'Frightened'), 'B').conditions).toEqual([])
    expect(fear(damage(nextTurn(damage(scared, b, 10)), b, 1)).saveDue).toBeUndefined()
  })

  it('are due at once in the own turn, unless they come at its start', () => {
    expect(fear(setCondition(start, a, 'Frightened', { save }), 'A').saveDue).toBe(true)
    expect(fear(setCondition(start, a, 'Frightened', { save: { ...save, at: 'start' } }), 'A').saveDue).toBeUndefined()
  })

  it('end together with the duration', () => {
    const scared = nextTurn(setCondition(start, b, 'Frightened', { rounds: 1, save }))
    expect(fear(scared)).toMatchObject({ rounds: 1, saveDue: true })
    expect(byName(nextTurn(scared), 'B').conditions).toEqual([])
  })
})

describe('reactions', () => {
  it('come back at the start of the own turn', () => {
    const start = nextTurn(three())
    const used = toggleReaction(start, byName(start, 'C').id)
    expect(byName(nextTurn(used), 'C').reacted).toBe(true)
    expect(byName(nextTurn(nextTurn(used)), 'C')).not.toHaveProperty('reacted')
    expect(toggleReaction(used, byName(start, 'C').id)).toEqual(start)
  })
})

describe('sides', () => {
  it('treats players as allies and monsters as enemies unless set', () => {
    expect(sideOf(template('Hero', 'pc'))).toBe('ally')
    expect(sideOf(template('Goblin'))).toBe('enemy')
    expect(sideOf({ ...template('Wolf'), side: 'ally' })).toBe('ally')
  })

  it('keeps the side when adding and allows changing it', () => {
    let c = addCombatants(emptyCombat, { ...template('Wolf'), side: 'ally' })
    const wolf = byName(c, 'Wolf')
    expect(wolf.side).toBe('ally')
    c = editCombatant(c, wolf.id, { ...wolf, side: 'enemy' })
    expect(byName(c, 'Wolf').side).toBe('enemy')
  })
})

describe('renaming a monster', () => {
  it('remembers where it came from, also in a copied encounter', () => {
    let c = addCombatants(emptyCombat, template('Wolf'), 2)
    const [first] = c.combatants
    c = editCombatant(c, first.id, { ...first, name: 'Fang' })
    expect(c.combatants[0].basedOn).toBe('Wolf')
    c = editCombatant(c, first.id, { ...c.combatants[0], name: 'Old Fang' })
    expect(toTemplate(c.combatants[0]).basedOn).toBe('Wolf')
  })

  it('does not count a new number or other values as a new name', () => {
    let c = addCombatants(emptyCombat, template('Wolf'), 2)
    const [first] = c.combatants
    c = editCombatant(c, first.id, { ...first, name: 'Wolf 7', maxHp: 20 })
    expect(c.combatants[0].basedOn).toBeUndefined()
  })
})

describe('turns', () => {
  it('starts, wraps into the next round and goes back', () => {
    let c = nextTurn(three())
    expect([c.round, active(c)]).toEqual([1, 'A'])
    c = nextTurn(nextTurn(nextTurn(c)))
    expect([c.round, active(c)]).toEqual([2, 'A'])
    c = previousTurn(c)
    expect([c.round, active(c)]).toEqual([1, 'C'])
  })

  it('starts only when everyone has an initiative, later additions do not block', () => {
    let c = addCombatants(three(), template('D'))
    const id = byName(c, 'D').id
    expect(missingInitiative(c).map((x) => x.name)).toEqual(['D'])
    expect(nextTurn(c)).toBe(c)
    c = nextTurn(setRoll(c, id, 1))
    expect([c.round, active(c)]).toEqual([1, 'A'])
    expect(active(nextTurn(addCombatants(c, template('E'))))).toBe('B')
  })

  it('does not go back before the first turn', () => {
    const c = nextTurn(three())
    expect(previousTurn(c)).toBe(c)
  })

  it('skips defeated monsters but not player characters', () => {
    let c = addCombatants(three(), template('Hero', 'pc'))
    c = setRoll(c, byName(c, 'Hero').id, 1)
    c = damage(damage(c, byName(c, 'B').id, 99), byName(c, 'Hero').id, 10)
    c = nextTurn(nextTurn(c))
    expect(active(c)).toBe('C')
    expect(active(nextTurn(c))).toBe('Hero')
  })

  it('counts condition rounds down at the end of the target turn', () => {
    let c = nextTurn(three())
    c = setCondition(c, byName(c, 'A').id, 'Poisoned', { rounds: 2 })
    c = nextTurn(c)
    expect(byName(c, 'A').conditions).toEqual([{ name: 'Poisoned', rounds: 1 }])
    c = nextTurn(nextTurn(nextTurn(c)))
    expect(byName(c, 'A').conditions).toEqual([])
  })

  it('passes the turn on when the active combatant is removed', () => {
    let c = nextTurn(three())
    c = removeCombatant(c, byName(c, 'A').id)
    expect([c.round, active(c)]).toEqual([1, 'B'])
    c = nextTurn(c)
    c = removeCombatant(c, byName(c, 'C').id)
    expect([c.round, active(c)]).toEqual([2, 'B'])
    expect(removeCombatant(c, byName(c, 'B').id)).toEqual(emptyCombat)
  })
})

describe('hit points', () => {
  it('uses temp HP first, stops at 0 and caps healing', () => {
    let c = three()
    const id = byName(c, 'A').id
    c = damage(setTempHp(c, id, 5), id, 8)
    expect([byName(c, 'A').tempHp, byName(c, 'A').hp]).toEqual([0, 7])
    c = damage(c, id, 50)
    expect(byName(c, 'A').hp).toBe(0)
    c = heal(c, id, 50)
    expect(byName(c, 'A').hp).toBe(10)
  })

  it('adds a death save failure for damage at 0 HP and resets on healing', () => {
    let c = addCombatants(emptyCombat, template('Hero', 'pc'))
    const id = byName(c, 'Hero').id
    c = damage(damage(c, id, 10), id, 1)
    expect(byName(c, 'Hero').deathSaves.failures).toBe(1)
    c = heal(c, id, 1)
    expect(byName(c, 'Hero').deathSaves.failures).toBe(0)
  })
})

describe('several targets', () => {
  it('deals full or half damage, rounded down, and spares the others', () => {
    const c = three()
    const hit = damageMany(c, [{ id: byName(c, 'A').id, share: 'full' }, { id: byName(c, 'B').id, share: 'half' }], 7)
    expect(hit.combatants.map((x) => x.hp)).toEqual([3, 7, 10])
  })

  it('ignores targets that are gone', () => {
    const c = three()
    expect(damageMany(c, [{ id: 'gone', share: 'full' }], 7)).toEqual(c)
    expect(byName(damageMany(c, [{ id: byName(c, 'A').id, share: 'double' }], 3), 'A').hp).toBe(4)
  })
})

describe('concentration', () => {
  const caster = () => {
    const c = addCombatants(emptyCombat, { ...template('Mage'), maxHp: 100 })
    return { c: setCondition(c, c.combatants[0].id, 'Concentration'), id: c.combatants[0].id }
  }

  it('sets the DC to half the damage between 10 and 30', () => {
    expect([1, 21, 22, 29, 60, 90].map(concentrationDc)).toEqual([10, 10, 11, 14, 30, 30])
  })

  it('asks for one save per hit, also when temp HP absorb it', () => {
    const { c, id } = caster()
    let hit = damage(damage(setTempHp(c, id, 30), id, 28), id, 5)
    expect(byName(hit, 'Mage').concentrationDcs).toEqual([14, 10])
    hit = keepConcentration(hit, id)
    expect(byName(hit, 'Mage').concentrationDcs).toEqual([10])
    hit = keepConcentration(hit, id)
    expect(byName(hit, 'Mage')).not.toHaveProperty('concentrationDcs')
    expect(byName(hit, 'Mage').conditions).toEqual([{ name: 'Concentration' }])
  })

  it('drops open saves when concentration ends or starts anew', () => {
    const { c, id } = caster()
    const hit = damage(c, id, 5)
    expect(byName(removeCondition(hit, id, 'Concentration'), 'Mage')).not.toHaveProperty('concentrationDcs')
    expect(byName(setCondition(hit, id, 'Concentration'), 'Mage')).not.toHaveProperty('concentrationDcs')
  })

  it('ends at 0 HP and asks nobody else for a save', () => {
    const { c, id } = caster()
    const down = byName(damage(damage(c, id, 5), id, 200), 'Mage')
    expect(down.conditions).toEqual([])
    expect(down).not.toHaveProperty('concentrationDcs')
    const other = three()
    expect(byName(damage(other, byName(other, 'A').id, 3), 'A')).not.toHaveProperty('concentrationDcs')
  })
})

describe('effects held by concentration', () => {
  /** A konzentriert sich und hält Bless auf B und C; C hat zusätzlich einen eigenen Effekt */
  const blessed = () => {
    let c = three()
    const a = byName(c, 'A').id
    c = setCondition(c, a, 'Concentration', { rounds: 2 })
    for (const n of ['B', 'C']) c = setCondition(c, byName(c, n).id, 'Bless', { heldBy: a })
    return { c: setCondition(c, byName(c, 'C').id, 'Prone'), a }
  }
  const effects = (c: Combat) => ['B', 'C'].map((n) => byName(c, n).conditions.map((k) => k.name))

  it('stay while the caster keeps concentrating', () => {
    const { c, a } = blessed()
    expect(effects(keepConcentration(damage(c, a, 5), a))).toEqual([['Bless'], ['Bless', 'Prone']])
  })

  it('end on all targets however the concentration ends', () => {
    const { c, a } = blessed()
    const ends: Combat[] = [
      removeCondition(c, a, 'Concentration'),
      damage(c, a, 99),
      setCondition(c, a, 'Stunned'),
      setCondition(c, a, 'Concentration'),
      removeCombatant(c, a),
      // zwei Runden, gezählt am Ende des Zuges von A
      [1, 2, 3, 4, 5].reduce(nextTurn, c),
    ]
    for (const ended of ends) expect(effects(ended)).toEqual([[], ['Prone']])
  })

  it('leave the effects of other casters alone', () => {
    const { c, a } = blessed()
    const b = byName(c, 'B').id
    let both = setCondition(c, b, 'Concentration')
    both = setCondition(both, a, 'Haste', { heldBy: b })
    both = removeCondition(both, a, 'Concentration')
    expect(byName(both, 'A').conditions).toEqual([{ name: 'Haste', heldBy: b }])
  })

  it('end concentration only when the condition incapacitates', () => {
    const { c, a } = blessed()
    const keeps = (name: string) => byName(setCondition(c, a, name), 'A').conditions.some((k) => k.name === 'Concentration')
    expect(['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'].filter(keeps)).toEqual([])
    expect(keeps('Poisoned')).toBe(true)
  })
})

describe('death saves', () => {
  const dying = () => {
    const c = addCombatants(emptyCombat, template('Hero', 'pc'))
    return { c: damage(c, c.combatants[0].id, 10), id: c.combatants[0].id }
  }
  const state = (c: Combat) => deathState(byName(c, 'Hero'))

  it('end stable or dead after three', () => {
    const { c, id } = dying()
    expect(state(c)).toBe('dying')
    const stable = setDeathSaves(setDeathSaves(c, id, 'failures', 2), id, 'successes', 3)
    expect(state(stable)).toBe('stable')
    expect(state(setDeathSaves(c, id, 'failures', 3))).toBe('dead')
    expect(state(heal(stable, id, 1))).toBe(null)
  })

  it('keep the other row when one is full', () => {
    const { c, id } = dying()
    const stable = setDeathSaves(setDeathSaves(c, id, 'failures', 2), id, 'successes', 3)
    expect(byName(stable, 'Hero').deathSaves).toEqual({ successes: 3, failures: 2 })
    const two = setDeathSaves(c, id, 'successes', 2)
    expect(byName(setDeathSaves(two, id, 'failures', 3), 'Hero').deathSaves).toEqual({ successes: 2, failures: 3 })
    expect(byName(damage(two, id, 10), 'Hero').deathSaves).toEqual({ successes: 2, failures: 3 })
  })

  it('start again when a stable character takes damage', () => {
    const { c, id } = dying()
    const hit = damage(setDeathSaves(setDeathSaves(c, id, 'failures', 2), id, 'successes', 3), id, 1)
    expect(byName(hit, 'Hero').deathSaves).toEqual({ successes: 0, failures: 1 })
  })

  it('count a critical hit at 0 HP twice, but not before', () => {
    const { c, id } = dying()
    expect(byName(damage(c, id, 1, true), 'Hero').deathSaves.failures).toBe(2)
    const healthy = heal(c, id, 5)
    expect(byName(damage(healthy, id, 5, true), 'Hero').deathSaves.failures).toBe(0)
  })

  it('are skipped when the remaining damage reaches the HP maximum', () => {
    const { c, id } = dying()
    expect(state(damage(heal(c, id, 4), id, 13))).toBe('dying')
    expect(state(damage(heal(c, id, 4), id, 14))).toBe('dead')
    expect(state(damage(c, id, 10))).toBe('dead')
  })

  it('give the dead no more turns', () => {
    let c = addCombatants(three(), template('Hero', 'pc'))
    const id = byName(c, 'Hero').id
    c = setRoll(c, id, 17)
    c = nextTurn(damage(c, id, 50))
    expect(active(nextTurn(c))).toBe('B')
  })
})

describe('effects counted on another turn', () => {
  /** Kampf läuft, A ist dran */
  const running = () => nextTurn(three())
  const rounds = (c: Combat, name: string) => byName(c, name).conditions[0]?.rounds

  it('end at the start of the next turn of the caster', () => {
    let c = running()
    c = setCondition(c, byName(c, 'B').id, 'Stunned', { rounds: 1, by: byName(c, 'A').id, at: 'start' })
    c = nextTurn(nextTurn(c))
    expect([active(c), rounds(c, 'B')]).toEqual(['C', 1])
    c = nextTurn(c)
    expect([active(c), rounds(c, 'B')]).toEqual(['A', undefined])
  })

  it('count the running turn of the caster when they end with it', () => {
    let c = running()
    c = setCondition(c, byName(c, 'B').id, 'Stunned', { rounds: 2, by: byName(c, 'A').id })
    c = nextTurn(c)
    expect(rounds(c, 'B')).toBe(1)
    c = nextTurn(nextTurn(c))
    expect([active(c), rounds(c, 'B')]).toEqual(['A', 1])
    expect(rounds(nextTurn(c), 'B')).toBe(undefined)
  })

  it('run on when the caster is defeated or removed', () => {
    let c = running()
    const b = byName(c, 'B').id
    c = setCondition(c, byName(c, 'C').id, 'Stunned', { rounds: 1, by: b, at: 'start' })
    expect(rounds(nextTurn(damage(c, b, 99)), 'C')).toBe(undefined)
    c = removeCombatant(c, b)
    expect(byName(c, 'C').conditions).toEqual([{ name: 'Stunned', rounds: 1 }])
  })

  it('predict the round they end in', () => {
    const c = nextTurn(running())
    const at = (name: string, moment: 'start' | 'end', n: number) => expiryRound(c, byName(c, name).id, moment, n)
    expect([at('A', 'end', 1), at('B', 'end', 1), at('B', 'start', 1), at('C', 'start', 1)]).toEqual([2, 1, 2, 1])
    for (const moment of ['start', 'end'] as const) {
      for (const by of ['A', 'B', 'C']) {
        let now = setCondition(c, byName(c, 'C').id, 'Stunned', {
          rounds: 2, by: byName(c, by).id, ...(moment === 'start' ? { at: moment } : {}),
        })
        let last = now.round
        while (byName(now, 'C').conditions.length) {
          last = now.round
          now = nextTurn(now)
        }
        // Am Zugende endet er noch in der alten Runde, am Zuganfang schon in der neuen
        expect(moment === 'end' ? last : now.round).toBe(at(by, moment, 2))
      }
    }
    expect(expiryRound(three(), 'x', 'end', 1)).toBe(null)
  })
})

describe('overview', () => {
  it('names who is up next, skipping the defeated', () => {
    const c = three()
    const nextName = (s: Combat) => s.combatants.find((x) => x.id === upNext(s))?.name
    expect(upNext(c)).toBe(null)
    const a = nextTurn(c)
    expect([nextName(a), nextName(nextTurn(nextTurn(a)))]).toEqual(['B', 'A'])
    const withoutB = damage(a, byName(a, 'B').id, 99)
    expect(nextName(withoutB)).toBe('C')
    expect(upNext(damage(withoutB, byName(a, 'C').id, 99))).toBe(null)
  })

  it('lists who still stands on a side, including the dying', () => {
    let c = addCombatants(three(), template('Hero', 'pc'))
    c = addCombatants(c, { ...template('Dog'), side: 'ally' })
    const dying = damage(damage(c, byName(c, 'Hero').id, 10), byName(c, 'B').id, 99)
    const on = (s: Combat, side: 'ally' | 'enemy') => standing(s, side).map((x) => x.name)
    expect([on(dying, 'enemy'), on(dying, 'ally')]).toEqual([['A', 'C'], ['Hero', 'Dog']])
    expect(on(damage(dying, byName(c, 'Hero').id, 99), 'ally')).toEqual(['Dog'])
  })

  it('notices when no enemy is left standing in a running combat', () => {
    const start = addCombatants(three(), { ...template('Dog'), side: 'ally' })
    const kill = (c: Combat, ...list: string[]) => list.reduce((acc, n) => damage(acc, byName(acc, n).id, 99), c)
    const running = nextTurn(setRoll(start, byName(start, 'Dog').id, 1))
    expect([enemiesDown(kill(start, 'A', 'B', 'C')), enemiesDown(kill(running, 'A', 'B'))]).toEqual([false, false])
    const won = kill(running, 'A', 'B', 'C')
    expect(enemiesDown(won)).toBe(true)
    expect(enemiesDown(addCombatants(won, template('Wolf')))).toBe(false)
    expect(enemiesDown(heal(won, byName(won, 'A').id, 1))).toBe(false)
    // Entfernte zählen nur, wenn sie vorher besiegt waren
    const clear = (c: Combat) => ['A', 'B', 'C'].reduce((acc, n) => removeCombatant(acc, byName(acc, n).id), c)
    expect([enemiesDown(clear(won)), enemiesDown(clear(running))]).toEqual([true, false])
  })
})

describe('undo', () => {
  it('restores the previous combat and ignores changes without effect', () => {
    const start = addEncounter(newAdventure('Test'), { ...newEncounter('Ambush'), id: 'e', combat: three() })
    const same = applyCombat(start, 'e', (c) => damage(c, 'unknown', 3))
    expect(same).toBe(start)
    const hit = applyCombat(start, 'e', (c) => damage(c, byName(c, 'A').id, 3))
    expect(undo(hit, 'e').encounters[0].combat).toEqual(start.encounters[0].combat)
  })
})

describe('monster search', () => {
  const list = ['Ankheg', 'Giant Ape', 'Kobold Warrior', 'Ape'].map((name) => ({ name, hp: 1, ac: 1, init: 0 }))
  it('ranks name start before word start before substring', () => {
    expect(searchMonsters(list, 'kob').map((m) => m.name)).toEqual(['Kobold Warrior'])
    expect(searchMonsters(list, 'ap').map((m) => m.name)).toEqual(['Ape', 'Giant Ape'])
    expect(searchMonsters(list, 'k')).toEqual([])
    const many = Array.from({ length: 20 }, (_, i) => ({ ...list[0], name: `Dragon ${i}` }))
    expect(searchMonsters(many, 'dragon')).toHaveLength(20)
  })

  it('saves own monsters and replaces the same name', () => {
    const zed = { name: 'Zed', hp: 5, ac: 10, init: 0 }
    const eye = { name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }
    const own = saveMonster(saveMonster([], zed), eye)
    expect(own).toEqual([eye, zed])
    const updated = { ...eye, name: 'eye tyrant', hp: 120 }
    expect(saveMonster(own, updated)).toEqual([updated, zed])
  })

  it('finds own monsters and prefers them over bundled ones', () => {
    const ape = { name: 'Ape', hp: 19, ac: 12, init: 2 }
    const ownApe = { ...ape, hp: 50 }
    const apex = { name: 'Apex Horror', hp: 90, ac: 17, init: 4 }
    expect(searchMonsters(mergeMonsters([ape], [ownApe, apex]), 'ape')).toEqual([ownApe, apex])
  })

  it('recognizes a monster only when every value is the same', () => {
    const ape = { name: 'Ape', hp: 19, ac: 12, init: 2, type: 'beast' as const }
    expect(hasMonster([ape], { ...ape })).toBe(true)
    for (const change of [{ name: 'Ape Chief' }, { hp: 20 }, { ac: 13 }, { init: 3 }, { type: undefined }]) {
      expect(hasMonster([ape], { ...ape, ...change })).toBe(false)
    }
  })

  it('lets the bundled values be saved again over a changed own monster', () => {
    const ape = { name: 'Ape', hp: 19, ac: 12, init: 2 }
    expect(hasMonster(mergeMonsters([ape], [{ ...ape, hp: 50 }]), ape)).toBe(false)
  })
})
