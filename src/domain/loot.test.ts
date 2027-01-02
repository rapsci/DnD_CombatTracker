import { describe, expect, it } from 'vitest'
import { deleteGroup, deleteMember, newAdventure, newGroup } from './adventures'
import {
  addCoins, addItem, coinsText, emptyPocket, findTreasures, giveItem, hiddenAt, MAX_AMOUNT, pay, pocketOf, pocketText,
  readCost, removeItem, saveTreasure, sellItem, shareCoins, splitCoins, updatePocket, worthOf,
} from './loot'
import type { Coins, Loot, LootItem, PartyMember, Treasure } from './types'

const rope: LootItem = { id: 'rope', name: 'Rope', worth: 100 }
const potions: LootItem = { id: 'potions', name: 'Potion of Healing', count: 3, entry: { kind: 'item', name: 'Potion of Healing' } }
const ring: LootItem = { id: 'ring', name: 'Ring of Protection', attuned: true }
const empty: Loot = { stash: emptyPocket, carried: [], treasures: [] }
const chest: Treasure = { id: 't1', name: 'Chest', coins: { gp: 120 }, items: [potions], encounter: 'e1' }

describe('coins', () => {
  it('add up without keeping zeros and never leave the allowed range', () => {
    expect(addCoins({ gp: 5, sp: 2 }, { gp: 1, cp: 0 })).toEqual({ gp: 6, sp: 2 })
    expect(addCoins({ gp: 5 }, { gp: -9 })).toEqual({})
    expect(addCoins({ gp: MAX_AMOUNT }, { gp: 1, sp: NaN })).toEqual({ gp: MAX_AMOUNT })
    expect(worthOf({ pp: 1, gp: 1, ep: 1, sp: 1, cp: 1 })).toBe(1161)
  })

  it('are read and written', () => {
    expect(coinsText({ cp: 3, gp: 1500, pp: 2 })).toBe('2 PP · 1,500 GP · 3 CP')
    expect(['1,500 GP', '5 SP', '2 CP', 'Varies', 'Cantrip, 30 GP; Level 1, 50 GP'].map(readCost))
      .toEqual([150000, 50, 2, undefined, undefined])
  })

  it('pay with the named coins when there are enough', () => {
    expect(pay({ gp: 10, sp: 5 }, { sp: 5 })).toEqual({ gp: 10 })
    expect(pay({ gp: 1 }, { gp: 1 })).toEqual({})
  })

  it('pay with change otherwise, never losing value', () => {
    expect(pay({ gp: 10, cp: 5 }, { sp: 3 })).toEqual({ gp: 9, sp: 7, cp: 5 })
    const purses: Coins[] = [{ pp: 1 }, { ep: 3, cp: 7 }, { gp: 2, sp: 9, cp: 9 }, { pp: 2, ep: 1, sp: 3 }]
    for (const purse of purses) {
      for (const price of [{ cp: 1 }, { sp: 13 }, { gp: 1, sp: 5 }, { ep: 1, cp: 3 }, { pp: 1 }] as Coins[]) {
        const left = pay(purse, price)
        if (worthOf(purse) < worthOf(price)) expect(left).toBeNull()
        else expect(worthOf(left!)).toBe(worthOf(purse) - worthOf(price))
      }
    }
  })

  it('are split evenly with change, only copper stays', () => {
    expect(splitCoins({ gp: 100 }, 3)).toEqual({ each: { gp: 33, sp: 3, cp: 3 }, rest: { cp: 1 } })
    expect(splitCoins({ pp: 1, ep: 1 }, 4)).toEqual({ each: { gp: 2, sp: 6, cp: 2 }, rest: { cp: 2 } })
    expect(splitCoins({ gp: 5 }, 0)).toEqual({ each: {}, rest: { gp: 5 } })
    for (const people of [1, 2, 3, 5, 7]) {
      const { each, rest } = splitCoins({ pp: 3, gp: 17, ep: 5, sp: 9, cp: 8 }, people)
      expect(worthOf(each) * people + worthOf(rest)).toBe(3000 + 1700 + 250 + 90 + 8)
      expect(worthOf(rest)).toBeLessThan(people)
    }
  })
})

describe('items', () => {
  it('stack when they are the same', () => {
    expect(addItem([rope], { ...rope, id: 'x', count: 2 })).toEqual([{ ...rope, count: 3 }])
    expect(addItem([rope], { ...rope, id: 'x', note: 'cut' })).toHaveLength(2)
    expect(addItem([ring], { ...ring, id: 'x' })).toHaveLength(2)
  })

  it('are used up one by one', () => {
    expect(removeItem([potions], 'potions', 1)).toEqual([{ ...potions, count: 2 }])
    expect(removeItem([{ ...potions, count: 2 }], 'potions', 1)[0]).not.toHaveProperty('count')
    expect(removeItem([potions], 'potions', 3)).toEqual([])
  })

  it('go from one to the other and lose their attunement', () => {
    const loot = updatePocket(empty, 'mira', () => ({ coins: {}, items: [potions, ring] }))
    const given = giveItem(giveItem(loot, 'mira', 'thoren', 'potions', 1), 'mira', null, 'ring', 1)
    expect(pocketOf(given, 'mira').items).toEqual([{ ...potions, count: 2 }])
    expect(pocketOf(given, 'thoren').items).toEqual([{ id: expect.not.stringMatching('potions'), name: potions.name, entry: potions.entry }])
    expect(pocketOf(given, null).items).toEqual([{ id: 'ring', name: ring.name }])
    expect(giveItem(loot, 'mira', 'mira', 'ring', 1)).toBe(loot)
    expect(giveItem(loot, 'mira', null, 'gone', 1)).toBe(loot)
  })

  it('cannot be given or sold twice', () => {
    const loot = updatePocket(empty, 'mira', () => ({ coins: {}, items: [rope] }))
    const sold = sellItem(loot, 'mira', 'rope', 1, 55)
    expect(pocketOf(sold, 'mira')).toMatchObject({ coins: { sp: 5, cp: 5 }, items: [] })
    expect(pocketOf(sellItem(sold, 'mira', 'rope', 1, 55), 'mira')).toEqual(pocketOf(sold, 'mira'))
    const given = giveItem(loot, 'mira', null, 'rope', 99)
    expect(given.carried).toEqual([])
    expect(giveItem(given, 'mira', null, 'rope', 1)).toBe(given)
  })

})

describe('the stash', () => {
  it('shares its coins and keeps the rest', () => {
    const loot = { ...empty, stash: { coins: { gp: 10 }, items: [rope] } }
    const shared = shareCoins(loot, ['mira', 'thoren', 'sable'])
    expect(shared.stash).toEqual({ coins: { cp: 1 }, items: [rope] })
    expect(shared.carried.map((p) => p.coins)).toEqual(Array(3).fill({ gp: 3, sp: 3, cp: 3 }))
    expect(shareCoins(shared, ['mira', 'thoren', 'sable'])).toBe(shared)
    expect(shareCoins(loot, [])).toBe(loot)
  })

  it('takes back the loot of deleted characters', () => {
    const pc = (id: string): PartyMember => ({ id, name: id, kind: 'pc', maxHp: 9, ac: 9, initiativeBonus: 0 })
    const group = newGroup('Heroes', [pc('mira'), pc('thoren')])
    const loot = updatePocket(
      updatePocket(empty, 'mira', () => ({ coins: { gp: 4 }, items: [ring] })), 'thoren', () => ({ coins: { gp: 1 }, items: [] }))
    const adventure = { ...newAdventure('Crypt'), parties: [group], loot }
    const one = deleteMember(adventure, group.id, 'mira')
    expect(one.loot).toEqual({ ...empty, stash: { coins: { gp: 4 }, items: [{ id: 'ring', name: ring.name }] }, carried: [loot.carried[1]] })
    expect(one.parties[0].members.map((m) => m.id)).toEqual(['thoren'])
    expect(deleteGroup(adventure, group.id).loot!.stash.coins).toEqual({ gp: 5 })
    expect(deleteMember({ ...adventure, loot: undefined }, group.id, 'mira').loot).toBeUndefined()
  })
})

describe('treasures', () => {
  it('are found only once and stay as a memory', () => {
    const hidden = saveTreasure(empty, chest)
    expect(hiddenAt(hidden, 'encounter', 'e1')).toEqual([chest])
    const found = findTreasures(hidden, ['t1'])
    expect(pocketText(found.stash)).toBe('120 GP · 3 × Potion of Healing')
    expect(found.stash.items[0].id).not.toBe('potions')
    expect(found.treasures).toEqual([{ ...chest, found: true }])
    expect(findTreasures(found, ['t1'])).toBe(found)
    expect(hiddenAt(found, 'encounter', 'e1')).toEqual([])
  })

  it('are replaced by the same id', () => {
    expect(saveTreasure(saveTreasure(empty, chest), { ...chest, name: 'Box' }).treasures.map((t) => t.name)).toEqual(['Box'])
  })
})
