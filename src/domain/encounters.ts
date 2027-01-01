import { addXp, withFightState } from './adventures'
import { rewardOf } from './challenge'
import { addCombatants, baseName, emptyCombat, setStatus, toTemplate } from './combat'
import { newId } from './id'
import { memberOf } from './levels'
import type { Adventure, Combat, Encounter, PartyGroup, PartyMember, Template } from './types'

/** Einzeln hinzufügen: Gespeicherte Namen ("Goblin 2") bleiben erhalten, solange sie frei sind. */
export const addCreatures = (combat: Combat, creatures: Template[]): Combat =>
  creatures.reduce((acc, t) => {
    const taken = acc.combatants.some((c) => c.name === t.name)
    return addCombatants(acc, taken ? { ...t, name: baseName(t.name) } : t)
  }, combat)

export const newEncounter = (name: string, creatures: Template[] = []): Encounter =>
  ({ id: newId(), name, combat: addCreatures(emptyCombat, creatures), history: [] })

/** "Encounter 3" für den dritten, oder die nächste freie Nummer */
export function defaultName({ encounters }: Adventure): string {
  let n = encounters.length + 1
  while (encounters.some((e) => e.name === `Encounter ${n}`)) n += 1
  return `Encounter ${n}`
}

export const addEncounter = (adventure: Adventure, encounter: Encounter): Adventure =>
  ({ ...adventure, encounters: [...adventure.encounters, encounter] })

export const updateEncounter = (adventure: Adventure, id: string, fn: (e: Encounter) => Encounter): Adventure =>
  ({ ...adventure, encounters: adventure.encounters.map((e) => (e.id === id ? fn(e) : e)) })

export const deleteEncounter = (adventure: Adventure, id: string): Adventure =>
  ({ ...adventure, encounters: adventure.encounters.filter((e) => e.id !== id) })

export type EncounterStatus = 'running' | 'prepared' | 'finished'

export const statusOf = (e: Encounter): EncounterStatus =>
  e.finished ? 'finished' : e.combat.round > 0 ? 'running' : 'prepared'

function forget(e: Encounter): Encounter {
  if (!e.history.length && !e.redo) return e
  const { redo: _, ...rest } = e
  return { ...rest, history: [] }
}

/** Charaktere bringen ihren Stand mit, wenn er sich seit diesem Kampf geändert hat, z. B. durch einen Long rest. */
function adoptParty(combat: Combat, parties: PartyGroup[]): Combat {
  const members = new Map(parties.flatMap((g) => g.members).map((m) => [m.id, m]))
  return combat.combatants.reduce((acc, c) => {
    const m = c.memberId === undefined ? undefined : members.get(c.memberId)
    if (!m) return acc
    const known = withFightState(m, c)
    // Kennt die Party die Death Saves nicht, gelten die aus dem Kampf
    const sameSaves = !m.deathSaves ||
      (known.deathSaves?.successes === m.deathSaves.successes && known.deathSaves.failures === m.deathSaves.failures)
    if (known.hp === m.hp && known.tempHp === m.tempHp && known.exhaustion === m.exhaustion && sameSaves) return acc
    return setStatus(acc, c.id, {
      hp: m.hp ?? c.maxHp, tempHp: m.tempHp ?? 0, exhaustion: m.exhaustion ?? 0, deathSaves: m.deathSaves,
    })
  }, combat)
}

/**
 * Nur der geöffnete Encounter behält sein Undo. Hat sich die Party seitdem geändert, verliert er es auch, sonst brächte
 * Undo ihren alten Stand zurück. Beendete lassen sich nur mit resumeEncounter öffnen.
 */
export function openEncounter(adventure: Adventure, id: string): Adventure {
  if (!adventure.encounters.some((e) => e.id === id && !e.finished)) return adventure
  const encounters = adventure.encounters.map((e) => {
    if (e.id !== id) return forget(e)
    const combat = adoptParty(e.combat, adventure.parties)
    return combat === e.combat ? e : forget({ ...e, combat })
  })
  return encounters.every((e, i) => e === adventure.encounters[i]) ? adventure : { ...adventure, encounters }
}

export function endEncounter(adventure: Adventure, id: string): Adventure {
  const ended = adventure.encounters.find((e) => e.id === id)
  return ended ? addEncounter(deleteEncounter(adventure, id), { ...ended, finished: true }) : adventure
}

/** Was ein beendeter Encounter noch gutzuschreiben hat; null = nichts, niemandem aus der Party oder schon geschehen */
export function pendingAward(
  adventure: Adventure,
  e: Encounter,
): { each: number; members: PartyMember[]; unknown: number } | null {
  const { each, unknown } = rewardOf(e.combat, e.xpForAll)
  const members = new Set(e.combat.combatants.flatMap((c) => memberOf(adventure, c) ?? []))
  return e.finished && !e.awarded && each && members.size ? { each, members: [...members], unknown } : null
}

export function awardXp(adventure: Adventure, id: string): Adventure {
  const encounter = adventure.encounters.find((e) => e.id === id)
  const award = encounter && pendingAward(adventure, encounter)
  if (!award) return adventure
  const awarded = { each: award.each, members: award.members.map((m) => m.id) }
  return updateEncounter(addXp(adventure, awarded.members, awarded.each), id, (e) => ({ ...e, awarded }))
}

export function takeBackXp(adventure: Adventure, id: string): Adventure {
  const awarded = adventure.encounters.find((e) => e.id === id)?.awarded
  if (!awarded) return adventure
  return updateEncounter(addXp(adventure, awarded.members, -awarded.each), id, ({ awarded: _, ...e }) => e)
}

/** Nimmt gutgeschriebene XP zurück, sonst gäbe es sie am nächsten Ende noch einmal. */
export const resumeEncounter = (adventure: Adventure, id: string): Adventure =>
  openEncounter(updateEncounter(takeBackXp(adventure, id), id, ({ finished: _, xpForAll: __, ...e }) => e), id)

/** Dieselben Monster noch einmal, mit vollen HP und ohne die Charaktere */
export const duplicateEncounter = (adventure: Adventure, { name, combat }: Encounter): Adventure =>
  addEncounter(
    adventure,
    newEncounter(`${name} (copy)`, combat.combatants.filter((c) => c.kind === 'monster').map(toTemplate)),
  )

/** Zählt gleiche Monster, z. B. [["Goblin", 4], ["Wolf", 1]] */
export function countByName(list: Pick<Template, 'name'>[]): [name: string, count: number][] {
  const counts = new Map<string, number>()
  for (const { name } of list) counts.set(baseName(name), (counts.get(baseName(name)) ?? 0) + 1)
  return [...counts]
}
