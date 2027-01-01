import { syncParty } from './adventures'
import type { Adventure, Combat } from './types'

export const HISTORY_LIMIT = 30

/** Wendet eine Änderung am Kampf an und merkt sich den alten Stand. */
export function applyCombat(adventure: Adventure, change: (combat: Combat) => Combat): Adventure {
  const combat = change(adventure.combat)
  if (JSON.stringify(combat) === JSON.stringify(adventure.combat)) return adventure
  return syncParty({ ...adventure, combat, history: [...adventure.history, adventure.combat].slice(-HISTORY_LIMIT) })
}

export function undo(adventure: Adventure): Adventure {
  const previous = adventure.history.at(-1)
  return previous ? syncParty({ ...adventure, combat: previous, history: adventure.history.slice(0, -1) }) : adventure
}
