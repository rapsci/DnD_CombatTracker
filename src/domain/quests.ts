import { addXp } from './adventures'
import { findTreasures, hiddenAt, lootOf } from './loot'
import type { Adventure, Quest } from './types'

export const questsOf = (adventure: Adventure): Quest[] => adventure.quests ?? []

export type QuestStatus = 'open' | 'done' | 'failed'

export const questStatus = (q: Quest): QuestStatus => q.status ?? 'open'

const update = (adventure: Adventure, id: string, fn: (q: Quest) => Quest): Adventure =>
  ({ ...adventure, quests: questsOf(adventure).map((q) => (q.id === id ? fn(q) : q)) })

/** Gleiche ID ersetzt die Quest. */
export const saveQuest = (adventure: Adventure, quest: Quest): Adventure =>
  questsOf(adventure).some((q) => q.id === quest.id)
    ? update(adventure, quest.id, () => quest)
    : { ...adventure, quests: [...questsOf(adventure), quest] }

export const deleteQuest = (adventure: Adventure, id: string): Adventure =>
  ({ ...adventure, quests: questsOf(adventure).filter((q) => q.id !== id) })

const openQuest = (adventure: Adventure, id: string) => questsOf(adventure).find((q) => q.id === id && !q.status)

/** Schreibt den gewählten Charakteren die XP gut und legt die Belohnung in den Vorrat. Geht nur einmal, bis sie wieder offen ist. */
export function completeQuest(adventure: Adventure, id: string, members: string[]): Adventure {
  const quest = openQuest(adventure, id)
  if (!quest) return adventure
  const awarded = quest.xp && members.length ? { each: quest.xp, members } : undefined
  const loot = lootOf(adventure)
  const treasures = hiddenAt(loot, 'quest', id).map((t) => t.id)
  const paid = awarded ? addXp(adventure, awarded.members, awarded.each) : adventure
  return update(
    treasures.length ? { ...paid, loot: findTreasures(loot, treasures) } : paid,
    id, (q) => ({ ...q, status: 'done', ...(awarded ? { awarded } : {}) }),
  )
}

export const failQuest = (adventure: Adventure, id: string): Adventure =>
  openQuest(adventure, id) ? update(adventure, id, (q) => ({ ...q, status: 'failed' })) : adventure

/** Nimmt die XP zurück, sonst gäbe es sie ein zweites Mal. Gefundener Loot bleibt, er kann längst verteilt sein. */
export function reopenQuest(adventure: Adventure, id: string): Adventure {
  const quest = questsOf(adventure).find((q) => q.id === id)
  if (!quest?.status) return adventure
  const { awarded } = quest
  return update(
    awarded ? addXp(adventure, awarded.members, -awarded.each) : adventure,
    id, ({ status: _, awarded: __, ...q }) => q,
  )
}
