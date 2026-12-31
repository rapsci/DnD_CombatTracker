import type { AppData, Combat } from './types'

export const HISTORY_LIMIT = 30

/** Wendet eine Änderung am Kampf an und merkt sich den alten Stand. */
export function applyCombat(data: AppData, change: (combat: Combat) => Combat): AppData {
  const combat = change(data.combat)
  if (JSON.stringify(combat) === JSON.stringify(data.combat)) return data
  return { ...data, combat, history: [...data.history, data.combat].slice(-HISTORY_LIMIT) }
}

export function undo(data: AppData): AppData {
  const previous = data.history.at(-1)
  return previous ? { ...data, combat: previous, history: data.history.slice(0, -1) } : data
}
