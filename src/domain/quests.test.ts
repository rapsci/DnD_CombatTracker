import { describe, expect, it } from 'vitest'
import { newAdventure, newGroup } from './adventures'
import { emptyPocket, saveTreasure } from './loot'
import { completeQuest, deleteQuest, failQuest, questsOf, questStatus, reopenQuest, saveQuest } from './quests'
import type { Adventure, PartyMember, Quest } from './types'

const pc = (id: string, totalXp: number): PartyMember =>
  ({ id, name: id, kind: 'pc', maxHp: 9, ac: 9, initiativeBonus: 0, level: 1, totalXp })
const rats: Quest = { id: 'q', name: 'Rats in the cellar', giver: 'Olga', xp: 50 }
const loot = saveTreasure(
  { stash: emptyPocket, carried: [], treasures: [] }, { id: 't', name: 'Reward', coins: { gp: 25 }, items: [], quest: 'q' })
const start: Adventure = saveQuest({ ...newAdventure('Crypt'), parties: [newGroup('Heroes', [pc('mira', 10), pc('sable', 0)])], loot }, rats)
const xp = (a: Adventure) => a.parties[0].members.map((m) => m.totalXp)
const status = (a: Adventure) => questStatus(questsOf(a)[0])

describe('quests', () => {
  it('give XP and loot once when they are completed', () => {
    const done = completeQuest(start, 'q', ['mira'])
    expect([status(done), xp(done), done.loot!.stash.coins]).toEqual(['done', [60, 0], { gp: 25 }])
    expect(completeQuest(done, 'q', ['mira', 'sable'])).toBe(done)
  })

  it('take the XP back when they are opened again, but not the loot', () => {
    const again = reopenQuest(completeQuest(start, 'q', ['mira', 'sable']), 'q')
    expect([status(again), xp(again), questsOf(again)]).toEqual(['open', [10, 0], [rats]])
    expect(completeQuest(again, 'q', ['mira']).loot!.stash.coins).toEqual({ gp: 25 })
    expect(reopenQuest(start, 'q')).toBe(start)
  })

  it('can fail without any reward and only while they are open', () => {
    const failed = failQuest(start, 'q')
    expect([status(failed), xp(failed), failed.loot]).toEqual(['failed', [10, 0], start.loot])
    expect(completeQuest(failed, 'q', ['mira'])).toBe(failed)
    expect(status(reopenQuest(failed, 'q'))).toBe('open')
  })

  it('work without XP, loot or anyone to reward', () => {
    const plain = saveQuest(newAdventure('Crypt'), { id: 'q', name: 'Talk' })
    expect(completeQuest(plain, 'q', [])).toEqual({ ...plain, quests: [{ id: 'q', name: 'Talk', status: 'done' }] })
    expect(questsOf(completeQuest(start, 'q', []))[0].awarded).toBeUndefined()
  })

  it('are replaced by the same id and can be deleted', () => {
    expect(questsOf(saveQuest(start, { ...rats, name: 'Wolves' })).map((q) => q.name)).toEqual(['Wolves'])
    expect(questsOf(deleteQuest(start, 'q'))).toEqual([])
  })
})
