import { describe, expect, it } from 'vitest'
import { addCombatants, emptyCombat, setCondition } from '../domain/combat'
import { BACKUP_KEY, deserialize, emptyData, load, save, serialize, STORAGE_KEY } from './storage'

const fake = (initial: Record<string, string> = {}) => {
  const map = new Map(Object.entries(initial))
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
}

describe('storage', () => {
  it('round-trips saved data', () => {
    const template = { name: 'Aria', kind: 'pc' as const, maxHp: 20, ac: 15, initiativeBonus: 2 }
    const data = { ...emptyData(), combat: addCombatants(emptyCombat, template), party: [{ ...template, id: 'p1' }] }
    const storage = fake()
    expect(save(storage, data)).toBe(true)
    expect(load(storage)).toEqual({ data })
  })

  it('rejects foreign or broken files', () => {
    expect(() => deserialize('{"version":1}')).toThrow()
    expect(() => deserialize(serialize(emptyData()).replace('"version":1', '"version":2'))).toThrow()
  })

  it('loads data with and without a side and rejects unknown sides', () => {
    const template = { name: 'Wolf', kind: 'monster' as const, maxHp: 11, ac: 12, initiativeBonus: 2 }
    const data = { ...emptyData(), combat: addCombatants(addCombatants(emptyCombat, template), { ...template, side: 'ally' }) }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"side":"ally"', '"side":"neutral"'))).toThrow()
  })

  it('keeps creature type and class, loads data without them and rejects unknown values', () => {
    const wolf = { name: 'Wolf', kind: 'monster' as const, maxHp: 11, ac: 12, initiativeBonus: 2 }
    const aria = { name: 'Aria', kind: 'pc' as const, maxHp: 20, ac: 15, initiativeBonus: 2 }
    const old = { ...emptyData(), combat: addCombatants(emptyCombat, wolf), party: [{ ...aria, id: 'p1' }] }
    expect(deserialize(serialize(old))).toEqual(old)

    const data = {
      ...emptyData(),
      combat: addCombatants(emptyCombat, { ...wolf, type: 'beast' }),
      party: [{ ...aria, id: 'p1', class: 'bard' as const }],
      monsters: [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3, type: 'aberration' as const }],
    }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    for (const value of ['beast', 'bard', 'aberration']) {
      expect(() => deserialize(text.replace(`"${value}"`, '"robot"'))).toThrow()
    }
  })

  it('keeps own monsters, loads data from before they existed and rejects broken ones', () => {
    const data = { ...emptyData(), monsters: [{ name: 'Eye Tyrant', hp: 100, ac: 15, init: 3 }] }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    const { monsters: _, ...old } = JSON.parse(text)
    expect(deserialize(JSON.stringify(old))).toEqual(emptyData())
    expect(() => deserialize(text.replace('"hp":100', '"hp":"100"'))).toThrow()
  })

  it('keeps conditions with known names and own texts and rejects empty names', () => {
    let combat = addCombatants(emptyCombat, { name: 'Aria', kind: 'pc', maxHp: 20, ac: 15, initiativeBonus: 2 })
    const id = combat.combatants[0].id
    combat = setCondition(setCondition(combat, id, 'Poisoned', { rounds: 2 }), id, 'On fire')
    const data = { ...emptyData(), combat }
    const text = serialize(data)
    expect(deserialize(text)).toEqual(data)
    expect(() => deserialize(text.replace('"On fire"', '" "'))).toThrow()
  })

  it('keeps unreadable data aside', () => {
    const storage = fake({ [STORAGE_KEY]: 'garbage' })
    expect(load(storage).warning).toBeTruthy()
    expect(storage.map.get(BACKUP_KEY)).toBe('garbage')
  })
})
