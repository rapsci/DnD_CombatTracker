import { syncParty } from './adventures'
import { exhaustionOf, nextTurn } from './combat'
import { addCreatures, updateEncounter } from './encounters'
import type { Adventure, Combat, Combatant, Condition, Encounter, Template } from './types'

export const HISTORY_LIMIT = 30

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Leere Liste = nichts zu wiederholen, dann fällt das Feld weg. */
function withRedo(encounter: Encounter, redo: Combat[]): Encounter {
  const { redo: _, ...rest } = encounter
  return redo.length ? { ...rest, redo } : rest
}

/** Ändert einen Encounter und überträgt den Stand der Charaktere in die Party. */
function step(adventure: Adventure, id: string, fn: (e: Encounter) => Encounter): Adventure {
  const before = adventure.encounters.find((e) => e.id === id)
  const after = before && fn(before)
  return !after || after === before ? adventure : syncParty(updateEncounter(adventure, id, () => after), after.combat)
}

/** Wendet eine Änderung am Kampf an und merkt sich den alten Stand. Zurückgenommenes ist danach nicht mehr wiederholbar. */
export const applyCombat = (adventure: Adventure, id: string, change: (combat: Combat) => Combat): Adventure =>
  step(adventure, id, (e) => {
    const combat = change(e.combat)
    if (same(combat, e.combat)) return e
    return withRedo({ ...e, combat, history: [...e.history, e.combat].slice(-HISTORY_LIMIT) }, [])
  })

export const undo = (adventure: Adventure, id: string): Adventure =>
  step(adventure, id, (e) => {
    const previous = e.history.at(-1)
    if (!previous) return e
    return withRedo({ ...e, combat: previous, history: e.history.slice(0, -1) }, [...(e.redo ?? []), e.combat])
  })

export const redo = (adventure: Adventure, id: string): Adventure =>
  step(adventure, id, (e) => {
    const next = e.redo?.at(-1)
    if (!next) return e
    return withRedo({ ...e, combat: next, history: [...e.history, e.combat] }, e.redo!.slice(0, -1))
  })

/**
 * Fügt von außen jemanden hinzu, z. B. einen NPC. Anders als applyCombat überträgt es den Stand der Charaktere nicht in
 * die Party, sonst überschriebe ein pausierter Kampf ihre heutigen HP.
 */
export const addToEncounter = (adventure: Adventure, id: string, creature: Template): Adventure =>
  updateEncounter(adventure, id, (e) => e.finished ? e : withRedo(
    { ...e, combat: addCreatures(e.combat, [creature]), history: [...e.history, e.combat].slice(-HISTORY_LIMIT) }, [],
  ))

type Pair = [before: Combatant, after: Combatant]

const who = (pairs: Pair[]) => (pairs.length === 1 ? pairs[0][1].name : `${pairs.length} combatants`)

/** Der erste Effekt, den es in from so nicht gibt */
const extra = (list: Condition[], from: Condition[]) => list.find((k) => !from.some((o) => same(o, k)))

/** Felder, die nur das Bearbeiten ändert */
const edited = ({ name, maxHp, ac, initiativeBonus, side, type, class: role, cr, xp }: Combatant) =>
  [name, maxHp, ac, initiativeBonus, side, type, role, cr, xp]

/** Vom Auffälligsten zum Nebensächlichen: Was zuerst auf jemanden passt, gibt der Änderung den Namen. */
const KINDS: [matches: (...pair: Pair) => boolean, label: (pairs: Pair[]) => string][] = [
  [(a, b) => !same(edited(a), edited(b)), (p) => `Edit ${who(p)}`],
  [(a, b) => a.initiative !== b.initiative, (p) => `Initiative of ${who(p)}`],
  // Stufe 6 nimmt auch die HP, war aber kein Schaden
  [(a, b) => exhaustionOf(b) > exhaustionOf(a), (p) => `Exhaustion on ${who(p)}`],
  [(a, b) => b.hp < a.hp, (p) => `Damage ${who(p)}`],
  [(a, b) => b.hp > a.hp, (p) => `Heal ${who(p)}`],
  [(a, b) => a.tempHp !== b.tempHp, (p) => `Temp HP of ${who(p)}`],
  [(a, b) => !same(a.deathSaves, b.deathSaves), (p) => `Death saves of ${who(p)}`],
  [
    (a, b) => a.conditions.some(({ saveDue, ...k }) => saveDue && b.conditions.some((o) => same(o, k))),
    (p) => `Failed save of ${who(p)}`,
  ],
  [
    (a, b) => !!extra(b.conditions, a.conditions),
    (p) => `${extra(p[0][1].conditions, p[0][0].conditions)!.name} on ${who(p)}`,
  ],
  // Verlorene Concentration nimmt Effekte bei anderen mit, der Name soll trotzdem die Ursache nennen
  [
    (a, b) => a.conditions.some((k) => k.name === 'Concentration') && !b.conditions.some((k) => k.name === 'Concentration'),
    (p) => `End concentration of ${who(p)}`,
  ],
  [
    (a, b) => !!extra(a.conditions, b.conditions),
    (p) => `End ${extra(p[0][0].conditions, p[0][1].conditions)!.name} on ${who(p)}`,
  ],
  [(a, b) => !same(a.concentrationDcs, b.concentrationDcs), (p) => `Concentration save of ${who(p)}`],
  [(a, b) => a.reacted !== b.reacted, (p) => `Reaction of ${who(p)}`],
  [(a, b) => !same(a.note, b.note), (p) => `Notes of ${who(p)}`],
  [(a, b) => !same(a.counters, b.counters), (p) => `Uses of ${who(p)}`],
]

/** Benennt den Unterschied zweier aufeinanderfolgender Stände, z. B. "Damage Goblin 2". */
export function describeChange(before: Combat, after: Combat): string {
  const without = (list: Combatant[], other: Combatant[]) => list.filter((c) => !other.some((o) => o.id === c.id))
  const added = without(after.combatants, before.combatants)
  const removed = without(before.combatants, after.combatants)
  if (removed.length > 1 && !after.combatants.length) return 'Clear list'
  if (added.length) return `Add ${added.length === 1 ? added[0].name : `${added.length} combatants`}`
  if (removed.length) return `Remove ${removed.length === 1 ? removed[0].name : `${removed.length} combatants`}`

  if (before.round === 0 && after.round > 0) return 'Start combat'
  if (before.activeId !== after.activeId || before.round !== after.round) {
    const next = nextTurn(before)
    return next.activeId === after.activeId && next.round === after.round ? 'Next turn' : 'Previous turn'
  }

  const pairs = after.combatants.map((c): Pair => [before.combatants.find((o) => o.id === c.id)!, c])
  for (const [matches, label] of KINDS) {
    const hits = pairs.filter((pair) => matches(...pair))
    if (hits.length) return label(hits)
  }
  return same(pairs.map(([a]) => a.id), before.combatants.map((c) => c.id)) ? 'Change' : 'Change order'
}
