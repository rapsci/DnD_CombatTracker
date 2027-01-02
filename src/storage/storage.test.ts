import { describe, expect, it } from 'vitest'
import { newAdventure, newGroup } from '../domain/adventures'
import { addCombatants, addMember, damage, emptyCombat, setCondition } from '../domain/combat'
import { newEncounter } from '../domain/encounters'
import type { StatBlock } from '../domain/srd'
import type { Adventure, AppData, Encounter, Loot, Sheet } from '../domain/types'
import {
  BACKUP_KEY, backupOverdue, daysSinceExport, deserialize, emptyData, load, markExport, readForeign, save, serialize, STORAGE_KEY,
  unreadableText,
} from './storage'

const fake = (initial: Record<string, string> = {}) => {
  const map = new Map(Object.entries(initial))
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
}

const wolf = { name: 'Wolf', kind: 'monster' as const, maxHp: 11, ac: 12, initiativeBonus: 2 }
const aria = { name: 'Aria', kind: 'pc' as const, maxHp: 20, ac: 15, initiativeBonus: 2 }

/** Stand mit einem Adventure und einem Encounter */
const withAdventure = ({ parties, ...encounter }: Partial<Encounter> & Partial<Pick<Adventure, 'parties'>>): AppData => ({
  ...emptyData(),
  adventures: [{
    ...newAdventure('Strahd'), ...(parties ? { parties } : {}), encounters: [{ ...newEncounter('Ambush'), ...encounter }],
  }],
})

describe('storage', () => {
  it('round-trips saved data', () => {
    const data = withAdventure({
      combat: addCombatants(emptyCombat, aria),
      history: [emptyCombat],
      parties: [newGroup('Heroes', [{ ...aria, id: 'p1' }]), newGroup('Hirelings')],
      finished: true,
      xpForAll: true,
    })
    data.adventures[0].encounters.push(newEncounter('Lair', [wolf]))
    data.adventures.push(newAdventure('Phandelver'))
    const storage = fake()
    expect(save(storage, data)).toBe(serialize(data))
    expect(load(storage)).toEqual({ data })
  })

  it('keeps character sheets and rejects broken ones', () => {
    const sheet: Sheet = {
      species: 'Elf', speed: '30 feet', abilities: [10, 14, 12, 17, 13, 8], saves: ['INT', 'WIS'],
      skills: [{ name: 'Arcana' }, { name: 'History', expertise: true }],
      attacks: [{ id: 'a', name: 'Quarterstaff', bonus: -1, damage: '1d6', note: 'Topple', entry: 'Quarterstaff' }],
      spells: [{ id: 's', name: 'Shield', level: 1, entry: 'Shield', unprepared: true }],
      features: [{ id: 'f', name: 'Ritual Adept', text: 'Casts rituals', entry: 'Ritual Adept' }], byModifier: true, restHp: 4,
      uses: [{ name: 'Wand', max: 3, short: 1 }], spent: [{ name: '__proto__', used: 1 }],
    }
    const withSheet = (s: unknown) =>
      serialize(withAdventure({ parties: [newGroup('Heroes', [{ ...aria, id: 'p1', inspired: true, sheet: s as Sheet }])] }))
    expect(deserialize(withSheet(sheet)).adventures[0].parties[0].members[0]).toMatchObject({ inspired: true, sheet })
    const broken: unknown[] = [
      [], { abilities: [10] }, { abilities: [1, 2, 3, 4, 5, '6'] }, { saves: ['LUCK'] }, { skills: [{ name: 'Cooking' }] },
      { attacks: [{ id: 'a', name: 'X', bonus: '5' }] }, { attacks: [{ name: 'X' }] }, { spells: [{ id: 's', name: 'X', level: 10 }] },
      { features: [{ id: 'f', name: {} }] }, { uses: [{ name: 'X', max: -1 }] }, { uses: [{ name: 'X', max: 1e300 }] },
      { uses: [{ name: 'X', max: 1, short: 2 }] }, { spent: { Rage: 1 } }, { speed: 30 },
      { byModifier: 1 }, { restHp: -4 }, { features: [{ id: 'f', name: 'X', entry: 1 }] },
    ]
    for (const s of broken) expect(() => deserialize(withSheet(s)), JSON.stringify(s)).toThrow()
  })

  it('rejects foreign or broken files', () => {
    const text = serialize(withAdventure({}))
    expect(() => deserialize('{"version":1}')).toThrow()
    expect(() => deserialize('{"version":2}')).toThrow()
    expect(() => deserialize('{"version":3}')).toThrow()
    expect(() => deserialize(text.replace('"version":3', '"version":4'))).toThrow()
    expect(() => deserialize(text.replace('"history":[]', '"history":[],"finished":"yes"'))).toThrow()
    expect(() => deserialize(text.replace('"parties"', '"party"'))).toThrow()
    expect(() => deserialize(text.replace('"members":[]', '"members":[{"name":"Aria"}]'))).toThrow()
  })

  it('keeps the origin of renamed monsters and rejects broken ones', () => {
    const snag = { name: 'Snag', hp: 7, ac: 13, init: 1, basedOn: 'Goblin Boss', legendary: { actions: 3 } }
    const data = {
      ...withAdventure({ combat: addCombatants(emptyCombat, { ...wolf, name: 'Fang', basedOn: 'Wolf' }) }), monsters: [snag],
    }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"basedOn":"Wolf"', '"basedOn":1'))).toThrow()
    expect(() => deserialize(text.replace('"legendary":{"actions":3}', '"legendary":{"actions":"3"}'))).toThrow()
  })

  it('keeps pasted stat blocks and rejects broken ones', () => {
    const stats: StatBlock = {
      line: 'Large Ooze, Unaligned', ac: '8', initiative: '−2 (8)', hp: '30 (4d10 + 8)', speed: '20 ft.',
      abilities: [[14, 2], [6, -2], [15, 2], [1, -5], [6, -2], [1, -5]], details: [['CR', '1 (XP 200; PB +2)']],
      sections: [{ name: 'Actions', entries: [['Slam', '_Hit:_ 5 Acid damage.']] }],
    }
    const data = { ...emptyData(), monsters: [{ name: 'Mud', hp: 30, ac: 8, init: -2, stats }] }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"Slam",', ''))).toThrow()
    expect(() => deserialize(text.replace('[14,2]', '[14,"2"]'))).toThrow()
    expect(() => deserialize(text.replace('"sections"', '"parts"'))).toThrow()
  })

  it('loads data with and without a side and rejects unknown sides', () => {
    const data = withAdventure({ combat: addCombatants(addCombatants(emptyCombat, wolf), { ...wolf, side: 'ally' }) })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"side":"ally"', '"side":"neutral"'))).toThrow()
  })

  it('keeps creature type and class, loads data without them and rejects unknown values', () => {
    const old = withAdventure({
      combat: addCombatants(emptyCombat, wolf),
      parties: [newGroup('Party', [{ ...aria, id: 'p1' }])],
    })
    expect(deserialize(serialize(old))).toEqual(old)

    const data = {
      ...withAdventure({
        combat: addCombatants(emptyCombat, { ...wolf, type: 'beast' }),
        parties: [newGroup('Party', [{ ...aria, id: 'p1', class: 'bard' }])],
      }),
      monsters: [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3, type: 'aberration' as const }],
    }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    for (const value of ['beast', 'bard', 'aberration']) {
      expect(() => deserialize(text.replace(`"${value}"`, '"robot"'))).toThrow()
    }
  })

  it('keeps own monsters and rejects broken ones', () => {
    const data = { ...emptyData(), monsters: [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }] }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"hp":100', '"hp":"100"'))).toThrow()
  })

  it('keeps challenge rating and XP and rejects unknown ratings', () => {
    const data = {
      ...withAdventure({ combat: addCombatants(emptyCombat, { ...wolf, cr: '1/4', xp: 0 }) }),
      monsters: [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3, cr: '13' as const, xp: 11500 }],
    }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    for (const [value, broken] of [['"1/4"', '"1/3"'], ['"13"', '13'], ['11500', '"11500"']]) {
      expect(() => deserialize(text.replace(value, broken))).toThrow()
    }
  })

  it('keeps conditions with known names and own texts and rejects empty names', () => {
    let combat = addCombatants(emptyCombat, aria)
    const id = combat.combatants[0].id
    combat = setCondition(setCondition(combat, id, 'Poisoned', { rounds: 2 }), id, 'On fire')
    const data = withAdventure({ combat })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"On fire"', '" "'))).toThrow()
  })

  it('keeps open concentration saves and rejects broken ones', () => {
    let combat = addCombatants(emptyCombat, aria)
    const id = combat.combatants[0].id
    combat = damage(setCondition(combat, id, 'Concentration'), id, 3)
    const data = withAdventure({ combat })
    const text = serialize(data)
    expect(text).toContain('"concentrationDcs":[10]')
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"concentrationDcs":[10]', '"concentrationDcs":["10"]'))).toThrow()
  })

  it('keeps the HP of characters and rejects broken ones', () => {
    const hurt = { ...aria, id: 'p1', hp: 7, tempHp: 2 }
    const data = withAdventure({ combat: addMember(emptyCombat, hurt), parties: [newGroup('Party', [hurt])] })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"memberId":"p1"', '"memberId":1'))).toThrow()
    expect(() => deserialize(text.replaceAll('"tempHp":2', '"tempHp":"2"'))).toThrow()
  })

  it('keeps whose turn ends an effect and rejects unknown moments', () => {
    let combat = addCombatants(addCombatants(emptyCombat, aria), wolf)
    const [a, w] = combat.combatants.map((c) => c.id)
    combat = setCondition(combat, w, 'Stunned', { rounds: 1, by: a, at: 'start' })
    const data = withAdventure({ combat })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"at":"start"', '"at":"noon"'))).toThrow()
  })

  it('keeps repeated saves and reactions and rejects broken ones', () => {
    const fight = addCombatants(emptyCombat, wolf)
    const combat = setCondition(fight, fight.combatants[0].id, 'Frightened', { save: { ability: 'WIS', dc: 15, at: 'start' } })
    combat.combatants[0].conditions[0].saveDue = true
    combat.combatants[0].reacted = true
    const data = withAdventure({ combat })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    for (const [from, to] of [['"WIS"', '"LUCK"'], ['"dc":15', '"dc":"15"'], ['"at":"start"', '"at":"noon"'], ['"saveDue":true', '"saveDue":1'], ['"reacted":true', '"reacted":1']]) {
      expect(() => deserialize(text.replace(from, to))).toThrow()
    }
  })

  it('keeps notes and counters and rejects broken ones', () => {
    const counters = [
      { name: 'Legendary Actions', max: 3, used: 1, eachTurn: true as const },
      { name: 'Breath', max: 1, used: 1, recharge: 5, due: true as const },
    ]
    const data = withAdventure({ combat: addCombatants(emptyCombat, { ...wolf, note: 'flees' }) })
    data.adventures[0].encounters[0].combat.combatants[0].counters = counters
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"max":3', '"max":"3"'))).toThrow()
    expect(() => deserialize(text.replace('"note":"flees"', '"note":1'))).toThrow()
    expect(() => deserialize(text.replace('"recharge":5', '"recharge":50'))).toThrow()
    expect(() => deserialize(text.replace('"due":true', '"due":1'))).toThrow()
  })

  it('keeps exhaustion and effects held by concentration', () => {
    const fight = addCombatants(emptyCombat, wolf)
    const id = fight.combatants[0].id
    const data = withAdventure({
      combat: setCondition(setCondition(fight, id, 'Concentration'), id, 'Haste', { heldBy: id }),
      parties: [newGroup('Party', [{ ...aria, id: 'p1', exhaustion: 2 }])],
    })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"exhaustion":2', '"exhaustion":"2"'))).toThrow()
    expect(() => deserialize(text.replace(`"heldBy":"${id}"`, '"heldBy":1'))).toThrow()
  })

  it('lets nobody live on with exhaustion 6 from older data', () => {
    const tired = { ...addCombatants(emptyCombat, aria).combatants[0], conditions: [{ name: 'Exhaustion', level: 6 }] }
    const combat = { ...emptyCombat, combatants: [tired] }
    const data = withAdventure({ combat, parties: [newGroup('Party', [{ ...aria, id: 'p1', exhaustion: 6 }])] })
    data.adventures[0].encounters.push({ ...newEncounter('Over'), combat, finished: true })
    const [{ parties, encounters }] = deserialize(serialize(data)).adventures
    expect(parties[0].members[0]).toMatchObject({ hp: 0, deathSaves: { failures: 3 } })
    expect(encounters.map((e) => e.combat.combatants[0].hp)).toEqual([0, 20])
  })

  it('keeps passive scores and the spell save DC', () => {
    const data = withAdventure({
      parties: [newGroup('Party', [{ ...aria, id: 'p1', passive: { perception: 14, insight: 11 }, spellDc: 15 }])],
    })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"insight":11', '"insight":"11"'))).toThrow()
    expect(() => deserialize(text.replace('"spellDc":15', '"spellDc":[]'))).toThrow()
  })

  it('keeps death saves of the party', () => {
    const data = withAdventure({
      parties: [newGroup('Party', [{ ...aria, id: 'p1', hp: 0, deathSaves: { successes: 3, failures: 1 } }])],
    })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"successes":3', '"successes":"3"'))).toThrow()
  })

  it('takes missing death saves of older data from the combat', () => {
    const down = { ...aria, id: 'p1', hp: 0 }
    const fought = (failures: number, rest: Partial<Encounter> = {}) =>
      ({ ...newEncounter('Ambush'), combat: addMember(emptyCombat, { ...down, deathSaves: { successes: 0, failures } }), ...rest })
    const loaded = (...encounters: Encounter[]) => {
      const data = withAdventure({ parties: [newGroup('Party', [down])] })
      data.adventures[0].encounters = encounters
      return deserialize(serialize(data)).adventures[0].parties[0].members[0].deathSaves?.failures
    }
    expect(loaded(fought(3, { finished: true }))).toBe(3)
    expect(loaded(fought(3, { history: [emptyCombat] }), fought(1))).toBe(3)
    expect([loaded(), loaded(fought(3), fought(1))]).toEqual([undefined, undefined])
  })

  it('keeps what can be redone', () => {
    const data = withAdventure({ redo: [addCombatants(emptyCombat, wolf)] })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"redo":[', '"redo":[1,'))).toThrow()
  })

  it('keeps level, XP and what was awarded', () => {
    const data = withAdventure({
      parties: [newGroup('Party', [{ ...aria, id: 'p1', level: 4, totalXp: 2900 }])],
      finished: true,
      awarded: { each: 200, members: ['p1'] },
    })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    for (const [value, broken] of [
      ['"level":4', '"level":21'], ['"level":4', '"level":1.5'], ['"level":4', '"level":"4"'],
      ['"totalXp":2900', '"totalXp":"2900"'], ['"each":200', '"each":null'], ['"members":["p1"]', '"members":[1]'],
    ]) {
      expect(text).toContain(value)
      expect(() => deserialize(text.replace(value, broken))).toThrow()
    }
  })

  it('keeps defeated enemies who were removed', () => {
    const data = withAdventure({ combat: { ...emptyCombat, round: 2, defeated: [{ name: 'Ogre' }, { name: 'Spore', cr: '0', xp: 0 }] } })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"cr":"0"', '"cr":"99"'))).toThrow()
  })

  it('keeps loot and rejects amounts that are broken or out of range', () => {
    const loot: Loot = {
      stash: { coins: { gp: 340, cp: 2 }, items: [{ id: 'i1', name: 'Idol', count: 2, worth: 2500, note: 'heavy' }] },
      carried: [{ member: 'p1', coins: {}, items: [{ id: 'i2', name: 'My ring', entry: { kind: 'item', name: 'Ring of Warmth' }, attuned: true }] }],
      treasures: [{ id: 't1', name: 'Chest', note: 'trapped', encounter: 'e1', found: true, coins: { pp: 1 }, items: [] }],
    }
    const data = withAdventure({})
    data.adventures[0].loot = loot
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    const broken = [
      ['"gp":340', '"gp":-340'], ['"gp":340', '"gp":1e99'], ['"gp":340', '"gp":0.5'], ['"gp":340', '"gp":"340"'],
      ['"count":2', '"count":0'], ['"worth":2500', '"worth":-1'], ['"kind":"item"', '"kind":"html"'],
      ['"member":"p1"', '"member":1'], ['"found":true', '"found":"yes"'], ['"carried":[', '"carried":{"__proto__":[],"x":['],
    ]
    for (const [from, to] of broken) {
      expect(text).toContain(from)
      expect(() => deserialize(text.replace(from, to)), to).toThrow()
    }
  })

  it('keeps quests, NPCs and notes, also with HTML as plain text, and rejects broken ones', () => {
    const data = withAdventure({})
    Object.assign(data.adventures[0], {
      quests: [{ id: 'q1', name: 'Rats', giver: 'Olga', note: 'x', xp: 50, status: 'done', awarded: { each: 50, members: ['p1'] } }],
      npcs: [{ id: 'n1', name: 'Olga', role: 'Innkeeper', place: 'Mill', attitude: 'friendly', dead: true, monster: 'Ogre' }],
      notes: [{ id: 'o1', title: 'Session 1', text: '<img src=x onerror=alert(1)>', date: '2027-01-02' }],
    })
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    const broken = [
      ['"xp":50', '"xp":-50'], ['"each":50', '"each":1e300'], ['"status":"done"', '"status":"won"'],
      ['"attitude":"friendly"', '"attitude":1'], ['"monster":"Ogre"', '"monster":1'], ['"date":"2027-01-02"', '"date":"soon"'], ['"title":"Session 1"', '"title":{}'],
    ]
    for (const [from, to] of broken) expect(() => deserialize(text.replace(from, to)), to).toThrow()
  })

  it('remembers when the last backup was made', () => {
    const storage = fake()
    const day = 24 * 60 * 60 * 1000
    expect(daysSinceExport(storage, 0)).toBe(null)
    markExport(storage, 5 * day)
    expect([5 * day, 5.9 * day, 19 * day, 0].map((now) => daysSinceExport(storage, now))).toEqual([0, 0, 14, 0])
    expect(daysSinceExport(fake({ 'dnd-combat-tracker-last-export': 'x' }), 0)).toBe(null)
  })

  it('reminds of a backup after two weeks, but not without adventures', () => {
    const day = 86_400_000
    const data = { ...emptyData(), adventures: [newAdventure('A')] }
    const storage = fake()
    expect(backupOverdue(storage, data, 0)).toBe(true)
    expect(backupOverdue(storage, { ...data, adventures: [] }, 0)).toBe(false)
    markExport(storage, 0)
    expect([13 * day, 14 * day].map((now) => backupOverdue(storage, data, now))).toEqual([false, true])
  })

  it('keeps unreadable data aside', () => {
    const storage = fake({ [STORAGE_KEY]: 'garbage' })
    expect(load(storage).warning).toBeTruthy()
    expect(storage.map.get(BACKUP_KEY)).toBe('garbage')
    expect(unreadableText(storage)).toBe('garbage')
    expect(unreadableText(fake())).toBe(null)
  })

  it('reports when the browser refuses to save', () => {
    const full = { setItem: () => { throw new Error('quota') } }
    expect(save(full, emptyData())).toBe(null)
  })

  it('notices what another window saved', () => {
    const storage = fake()
    const own = save(storage, withAdventure({}))
    expect(readForeign(storage, own)).toBe(null)
    const other = withAdventure({ combat: addCombatants(emptyCombat, wolf) })
    const text = save(storage, other)
    expect(readForeign(storage, own)).toEqual({ text, data: other })
  })

  it('keeps the own state when the other one is gone or unreadable', () => {
    expect(readForeign(fake(), 'own')).toBe(null)
    expect(readForeign(fake({ [STORAGE_KEY]: 'garbage' }), 'own')).toBe(null)
  })
})

describe('data from version 2', () => {
  const v2 = (fields: object) => JSON.stringify({
    version: 2, monsters: [],
    adventures: [{ id: 'a1', name: 'Strahd', combat: emptyCombat, history: [], parties: [], encounters: [], ...fields }],
  })
  const creatures = [{ ...wolf, name: 'Wolf 1' }, { ...wolf, name: 'Wolf 2', note: 'hides' }]

  it('turns lists of monsters into prepared encounters and the combat into another one', () => {
    const combat = { ...addCombatants(emptyCombat, aria), round: 2 }
    const text = v2({
      combat, history: [emptyCombat], redo: [combat], parties: [newGroup('Party')],
      encounters: [{ id: 'e1', name: 'Ambush', creatures }, { id: 'e2', name: 'Empty', creatures: [] }],
    })
    const [adventure] = deserialize(text).adventures
    expect(Object.keys(adventure).sort()).toEqual(['encounters', 'id', 'name', 'parties'])
    expect(adventure.encounters.map((e) => [e.name, e.combat.round, e.combat.combatants.map((c) => c.name)])).toEqual([
      ['Ambush', 0, ['Wolf 1', 'Wolf 2']], ['Empty', 0, []], ['Current combat', 2, ['Aria']],
    ])
    expect(adventure.encounters[0].combat.combatants[1]).toMatchObject({ note: 'hides', hp: 11 })
    expect(adventure.encounters[2]).toMatchObject({ combat, history: [emptyCombat], redo: [combat] })
    expect(deserialize(serialize({ adventures: [adventure], monsters: [] })).adventures).toEqual([adventure])
  })

  it('adds no encounter for an empty combat and is rejected when broken', () => {
    expect(deserialize(v2({ history: [emptyCombat] })).adventures[0].encounters).toEqual([])
    expect(() => deserialize(v2({ combat: null }))).toThrow()
    expect(() => deserialize(v2({ encounters: [{ id: 'e1', name: 'Ambush' }] }))).toThrow()
  })
})

describe('data from version 1', () => {
  const v1 = (fields: object) =>
    JSON.stringify({ version: 1, combat: emptyCombat, history: [], party: [], encounters: [], ...fields })

  it('becomes one adventure with one group', () => {
    const combat = { ...addCombatants(emptyCombat, wolf), round: 2 }
    const party = [{ ...aria, id: 'p1', class: 'bard' }]
    const encounters = [{ id: 'e1', name: 'Ambush', creatures: [wolf] }]
    const monsters = [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }]
    const storage = fake({ [STORAGE_KEY]: v1({ combat, history: [emptyCombat], party, encounters, monsters }) })
    const { data, warning } = load(storage)
    expect(warning).toBeUndefined()
    expect(data).toEqual({
      adventures: [{
        id: expect.any(String), name: 'My adventure',
        encounters: [
          { id: 'e1', name: 'Ambush', combat: { ...emptyCombat, combatants: [expect.objectContaining(wolf)] }, history: [] },
          { id: expect.any(String), name: 'Current combat', combat, history: [emptyCombat] },
        ],
        parties: [{ id: expect.any(String), name: 'Party', members: party }],
      }],
      monsters,
    })
    expect(deserialize(serialize(data))).toEqual(data)
  })

  it('stays empty without content, also from before own monsters existed', () => {
    expect(deserialize(v1({}))).toEqual(emptyData())
    const monsters = [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }]
    expect(deserialize(v1({ monsters }))).toEqual({ adventures: [], monsters })
  })

  it('is rejected when broken', () => {
    expect(() => deserialize(v1({ party: [aria] }))).toThrow()
    expect(() => deserialize(v1({ combat: null }))).toThrow()
  })
})
