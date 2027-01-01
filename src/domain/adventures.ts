import { exhaustionOf } from './combat'
import { newId } from './id'
import { saveMonster } from './monsters'
import type { Adventure, AppData, Combat, Combatant, Encounter, PartyGroup, PartyMember } from './types'

export const newGroup = (name: string, members: PartyMember[] = []): PartyGroup => ({ id: newId(), name, members })

/** Startet mit einer leeren Gruppe, damit man sofort Charaktere anlegen kann. */
export const newAdventure = (name: string): Adventure => ({
  id: newId(), name, parties: [newGroup('Party')], encounters: [],
})

export const addAdventure = (data: AppData, adventure: Adventure): AppData => ({
  ...data,
  adventures: [...data.adventures, adventure],
})

export const updateAdventure = (data: AppData, id: string, fn: (a: Adventure) => Adventure): AppData => ({
  ...data,
  adventures: data.adventures.map((a) => (a.id === id ? fn(a) : a)),
})

export const deleteAdventure = (data: AppData, id: string): AppData => ({
  ...data,
  adventures: data.adventures.filter((a) => a.id !== id),
})

/** Nimmt importierte Adventures dazu. Gleiche ID ersetzt den eigenen Stand, gleiche Monsternamen ebenso. */
export const mergeData = (data: AppData, imported: AppData): AppData => ({
  adventures: [
    ...data.adventures.map((a) => imported.adventures.find((x) => x.id === a.id) ?? a),
    ...imported.adventures.filter((x) => !data.adventures.some((a) => a.id === x.id)),
  ],
  monsters: imported.monsters.reduce(saveMonster, data.monsters),
})

export const addGroup = (adventure: Adventure, group: PartyGroup): Adventure => ({
  ...adventure,
  parties: [...adventure.parties, group],
})

const updateGroup = (adventure: Adventure, id: string, fn: (g: PartyGroup) => PartyGroup): Adventure => ({
  ...adventure,
  parties: adventure.parties.map((g) => (g.id === id ? fn(g) : g)),
})

export const renameGroup = (adventure: Adventure, id: string, name: string): Adventure =>
  updateGroup(adventure, id, (g) => ({ ...g, name }))

export const deleteGroup = (adventure: Adventure, id: string): Adventure => ({
  ...adventure,
  parties: adventure.parties.filter((g) => g.id !== id),
})

/** Volle HP und Nullen werden weggelassen, so bleibt "voll" auch nach einem Level-up voll. */
function withState(member: PartyMember, hp: number, tempHp: number, exhaustion: number): PartyMember {
  const { hp: _, tempHp: __, exhaustion: ___, ...rest } = member
  return {
    ...rest,
    ...(hp < member.maxHp ? { hp: Math.max(0, hp) } : {}),
    ...(tempHp > 0 ? { tempHp } : {}),
    ...(exhaustion > 0 ? { exhaustion: Math.min(6, exhaustion) } : {}),
  }
}

/** Neue Max HP und AC gelten auch in pausierten Kämpfen, außer sie wurden dort von Hand geändert. Undo ginge dahinter zurück. */
function updateFighter(encounter: Encounter, old: PartyMember, next: PartyMember): Encounter {
  const outdated = (c: Combatant) =>
    c.memberId === old.id && (['maxHp', 'ac'] as const).some((key) => c[key] === old[key] && old[key] !== next[key])
  if (encounter.finished || !encounter.combat.combatants.some(outdated)) return encounter
  const { redo: _, ...rest } = encounter
  const combatants = encounter.combat.combatants.map((c) => {
    if (!outdated(c)) return c
    const maxHp = c.maxHp === old.maxHp ? next.maxHp : c.maxHp
    return { ...c, maxHp, hp: Math.min(c.hp, maxHp), ac: c.ac === old.ac ? next.ac : c.ac }
  })
  return { ...rest, combat: { ...encounter.combat, combatants }, history: [] }
}

/**
 * Gleicher Name in derselben Gruppe aktualisiert den Eintrag, z. B. nach einem Level-up. Die ID bleibt, damit die HP
 * aus einem laufenden Kampf weiter ankommen. openId ist der gerade offene Encounter, dort gelten die Werte der Karten.
 */
export function saveMember(adventure: Adventure, groupId: string, member: PartyMember, openId?: string): Adventure {
  const old = adventure.parties.find((g) => g.id === groupId)?.members.find((p) => p.name === member.name)
  const next = withState(
    { ...member, id: old?.id ?? member.id },
    member.hp ?? member.maxHp,
    old?.tempHp ?? 0,
    member.exhaustion ?? old?.exhaustion ?? 0,
  )
  return {
    ...updateGroup(adventure, groupId, (g) => ({
      ...g, members: old ? g.members.map((p) => (p === old ? next : p)) : [...g.members, next],
    })),
    encounters: old
      ? adventure.encounters.map((e) => (e.id === openId ? e : updateFighter(e, old, next)))
      : adventure.encounters,
  }
}

/** Der Charakter mit dem Stand, den er im Kampf hat */
export const withFightState = (m: PartyMember, c: Combatant): PartyMember =>
  withState(m, c.hp >= c.maxHp ? m.maxHp : c.hp, c.tempHp, exhaustionOf(c))

/** Überträgt HP, Temp HP und Exhaustion aus dem Kampf zu den Charakteren. */
export function syncParty(adventure: Adventure, combat: Combat): Adventure {
  const fighting = new Map(combat.combatants.map((c) => [c.memberId, c]))
  const sync = (m: PartyMember) => {
    const c = fighting.get(m.id)
    return c ? withFightState(m, c) : m
  }
  return { ...adventure, parties: adventure.parties.map((g) => ({ ...g, members: g.members.map(sync) })) }
}

/** Volle HP, keine Temp HP, eine Stufe Exhaustion weniger. */
export const longRest = (adventure: Adventure, groupId: string): Adventure =>
  updateGroup(adventure, groupId, (g) => ({
    ...g,
    members: g.members.map((m) => withState(m, m.maxHp, 0, (m.exhaustion ?? 0) - 1)),
  }))

/** Ob ein Long rest bei diesem Charakter etwas ändert */
export const needsRest = (m: PartyMember): boolean => m.hp !== undefined || !!m.tempHp || !!m.exhaustion

export const deleteMember = (adventure: Adventure, groupId: string, memberId: string): Adventure =>
  updateGroup(adventure, groupId, (g) => ({ ...g, members: g.members.filter((p) => p.id !== memberId) }))
