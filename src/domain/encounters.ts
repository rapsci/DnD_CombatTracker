import { addCombatants, baseName, emptyCombat, toTemplate } from './combat'
import type { Adventure, Combat, SavedEncounter, Template } from './types'

/** Einzeln hinzufügen: Gespeicherte Namen ("Goblin 2") bleiben erhalten, solange sie frei sind. */
export const addCreatures = (combat: Combat, creatures: Template[]): Combat =>
  creatures.reduce((acc, t) => {
    const taken = acc.combatants.some((c) => c.name === t.name)
    return addCombatants(acc, taken ? { ...t, name: baseName(t.name) } : t)
  }, combat)

/** Nummeriert wie im Kampf, ohne den laufenden Kampf zu berühren. */
export const addToCreatures = (creatures: Template[], template: Template, count = 1): Template[] =>
  addCombatants(addCreatures(emptyCombat, creatures), template, count).combatants.map(toTemplate)

export interface CreatureGroup {
  /** Vorlage mit dem Namen ohne Nummer */
  template: Template
  count: number
}

const ungrouped = (t: Template): Template => ({ ...toTemplate(t), name: baseName(t.name) })
const keyOf = (t: Template) => JSON.stringify(ungrouped(t))

/** Fasst gleiche Monster zusammen. Wer andere Werte oder eine eigene Notiz hat, steht für sich. */
export function groupCreatures(creatures: Template[]): CreatureGroup[] {
  const groups = new Map<string, CreatureGroup>()
  for (const t of creatures) {
    const group = groups.get(keyOf(t))
    if (group) group.count += 1
    else groups.set(keyOf(t), { template: ungrouped(t), count: 1 })
  }
  return [...groups.values()]
}

/** Entfernt das letzte Monster der Gruppe. */
export function removeOne(creatures: Template[], group: CreatureGroup): Template[] {
  const at = creatures.map(keyOf).lastIndexOf(keyOf(group.template))
  return creatures.filter((_, i) => i !== at)
}

/** Gleicher Name ersetzt den alten Encounter. */
export const saveEncounter = (adventure: Adventure, encounter: SavedEncounter): Adventure => ({
  ...adventure,
  encounters: [...adventure.encounters.filter((x) => x.name !== encounter.name), encounter],
})

export const updateEncounter = (
  adventure: Adventure,
  id: string,
  fn: (e: SavedEncounter) => SavedEncounter,
): Adventure => ({ ...adventure, encounters: adventure.encounters.map((x) => (x.id === id ? fn(x) : x)) })

export const deleteEncounter = (adventure: Adventure, id: string): Adventure => ({
  ...adventure,
  encounters: adventure.encounters.filter((x) => x.id !== id),
})
