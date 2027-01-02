import { deathState, exhaust, exhaustionOf, MAX_EXHAUSTION, type DeathState } from './combat'
import { newId } from './id'
import { MAX_LEVEL, xpForLevel } from './levels'
import { returnLoot } from './loot'
import { saveMonster } from './monsters'
import { hitDiceOf, recover, recoveryOf, refillLong, refillShort, shortRefills, spendDice, usesOf, type Recovered } from './sheet'
import type { Adventure, AppData, Combat, Combatant, Encounter, PartyGroup, PartyMember } from './types'

export const newGroup = (name: string, members: PartyMember[] = []): PartyGroup => ({ id: newId(), name, members })

/** Startet mit einer leeren Gruppe, damit man sofort Charaktere anlegen kann. */
export const newAdventure = (name: string): Adventure => ({
  id: newId(), name, parties: [newGroup('Party')], encounters: [],
})

export const allMembers = (adventure: Adventure): PartyMember[] => adventure.parties.flatMap((g) => g.members)

export const addAdventure = (data: AppData, adventure: Adventure): AppData => ({
  ...data,
  adventures: [...data.adventures, adventure],
})

/** Ändert fn nichts, bleibt es dasselbe Objekt, sonst wäre nach dem Löschen das Undo verfallen. */
export function updateAdventure(data: AppData, id: string, fn: (a: Adventure) => Adventure): AppData {
  const adventures = data.adventures.map((a) => (a.id === id ? fn(a) : a))
  return adventures.every((a, i) => a === data.adventures[i]) ? data : { ...data, adventures }
}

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
  ...returnLoot(adventure, adventure.parties.find((g) => g.id === id)?.members ?? []),
  parties: adventure.parties.filter((g) => g.id !== id),
})

/** Ändert einen Charakter, z. B. seinen Bogen. Ändert fn nichts, bleibt es dasselbe Adventure. */
export function updateMember(adventure: Adventure, id: string, fn: (m: PartyMember) => PartyMember): Adventure {
  const old = allMembers(adventure).find((m) => m.id === id)
  const next = old && fn(old)
  if (!next || next === old) return adventure
  return {
    ...adventure,
    parties: adventure.parties.map((g) =>
      g.members.includes(old) ? { ...g, members: g.members.map((m) => (m === old ? next : m)) } : g),
  }
}

/** Volle HP und Nullen werden weggelassen, so bleibt "voll" auch nach einem Level-up voll. Exhaustion 6 heißt tot. */
function withState(
  member: PartyMember, hp: number, tempHp: number, exhaustion: number, saves?: PartyMember['deathSaves'],
): PartyMember {
  const { hp: _, tempHp: __, exhaustion: ___, deathSaves: ____, ...rest } = member
  if (exhaustion >= MAX_EXHAUSTION) {
    return {
      ...rest, hp: 0, deathSaves: { successes: 0, ...saves, failures: 3 }, ...(tempHp > 0 ? { tempHp } : {}),
      exhaustion: MAX_EXHAUSTION,
    }
  }
  return {
    ...rest,
    ...(hp < member.maxHp ? { hp: Math.max(0, hp) } : {}),
    ...(hp <= 0 && saves ? { deathSaves: saves } : {}),
    ...(tempHp > 0 ? { tempHp } : {}),
    ...(exhaustion > 0 ? { exhaustion } : {}),
  }
}

/** XP unter dem Minimum des Levels gibt es nicht, z. B. wenn der DM das Level ohne XP erhöht. */
function withLevel({ level, totalXp, ...rest }: PartyMember): PartyMember {
  const valid = level === undefined ? undefined : Math.max(1, Math.min(MAX_LEVEL, level))
  return {
    ...rest,
    ...(valid !== undefined ? { level: valid } : {}),
    ...(totalXp !== undefined ? { totalXp: Math.max(totalXp, xpForLevel(valid ?? 1)) } : {}),
  }
}

/**
 * Schreibt Charakteren XP gut, negativ nimmt sie zurück. Rechnet mit dem gespeicherten Wert, nicht mit dem Minimum des
 * Levels, sonst wäre Zurücknehmen nicht umkehrbar.
 */
export const addXp = (adventure: Adventure, ids: string[], xp: number): Adventure => ({
  ...adventure,
  parties: adventure.parties.map((g) => ({
    ...g,
    members: g.members.map((m) =>
      ids.includes(m.id) ? { ...m, totalXp: Math.max(0, (m.totalXp ?? xpForLevel(m.level ?? 1)) + xp) } : m,
    ),
  })),
})

/** Name, neue Max HP und AC gelten auch in pausierten Kämpfen, außer sie wurden dort von Hand geändert. Undo ginge dahinter zurück. */
function updateFighter(encounter: Encounter, old: PartyMember, next: PartyMember): Encounter {
  const outdated = (c: Combatant) =>
    c.memberId === old.id && (['name', 'maxHp', 'ac'] as const).some((key) => c[key] === old[key] && old[key] !== next[key])
  if (encounter.finished || !encounter.combat.combatants.some(outdated)) return encounter
  const { redo: _, ...rest } = encounter
  const combatants = encounter.combat.combatants.map((c) => {
    if (!outdated(c)) return c
    const maxHp = c.maxHp === old.maxHp ? next.maxHp : c.maxHp
    return {
      ...c, maxHp, hp: Math.min(c.hp, maxHp), ac: c.ac === old.ac ? next.ac : c.ac,
      name: c.name === old.name ? next.name : c.name,
    }
  })
  return { ...rest, combat: { ...encounter.combat, combatants }, history: [] }
}

/**
 * Gleiche ID ändert den Charakter, auch seinen Namen. Gleicher Name in derselben Gruppe aktualisiert ebenfalls den Eintrag, z. B. nach einem Level-up. Die ID bleibt, damit die HP
 * aus einem laufenden Kampf weiter ankommen. openId ist der gerade offene Encounter, dort gelten die Werte der Karten.
 */
export function saveMember(adventure: Adventure, groupId: string, member: PartyMember, openId?: string): Adventure {
  const members = adventure.parties.find((g) => g.id === groupId)?.members ?? []
  const old = members.find((p) => p.id === member.id) ?? members.find((p) => p.name === member.name)
  const exhaustion = member.exhaustion ?? old?.exhaustion ?? 0
  // Wie bei Heal im Kampf: Wer wiederbelebt wird, hat eine Stufe weniger, außer der DM trägt selbst eine andere ein
  const revived = !!old && isDead(old) && (member.hp ?? member.maxHp) > 0 && exhaustion === (old.exhaustion ?? 0)
  const next = withState(
    withLevel({
      // Der Bogen wird woanders bearbeitet
      ...(old?.inspired ? { inspired: true } : {}), ...(old?.sheet ? { sheet: old.sheet } : {}),
      ...member, id: old?.id ?? member.id,
    }),
    member.hp ?? member.maxHp,
    old?.tempHp ?? 0,
    revived ? Math.max(0, exhaustion - 1) : exhaustion,
    // Wer hier erst auf 0 HP gesetzt wird, fängt mit den Death Saves an
    old?.hp === 0 ? old.deathSaves : { successes: 0, failures: 0 },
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
  withState(m, c.hp >= c.maxHp ? m.maxHp : c.hp, c.tempHp, exhaustionOf(c), c.deathSaves)

/** Zustand bei 0 HP, sonst null. "down" = Death Saves unbekannt */
export const downState = (m: PartyMember): DeathState | 'down' | null =>
  m.hp !== 0 ? null : m.deathSaves ? deathState({ kind: 'pc', hp: 0, deathSaves: m.deathSaves }) : 'down'

export const isDead = (m: PartyMember): boolean => downState(m) === 'dead'

/** Wer etwas bekommt, solange der DM nichts anderes wählt: die Lebenden der ersten Gruppe, die Charaktere hat */
export const usualRecipients = ({ parties }: Adventure): string[] =>
  parties.find((g) => g.members.length)?.members.filter((m) => !isDead(m)).map((m) => m.id) ?? []

/** Überträgt HP, Temp HP, Exhaustion und Death Saves aus dem Kampf zu den Charakteren. */
export function syncParty(adventure: Adventure, combat: Combat): Adventure {
  const fighting = new Map(combat.combatants.map((c) => [c.memberId, c]))
  const sync = (m: PartyMember) => {
    const c = fighting.get(m.id)
    return c ? withFightState(m, c) : m
  }
  return { ...adventure, parties: adventure.parties.map((g) => ({ ...g, members: g.members.map(sync) })) }
}

/**
 * Ältere Stände kennen die Death Saves nur im Kampf. Es zählt der zuletzt geöffnete Encounter (nur er hat ein Undo),
 * sonst müssen sich alle einig sein.
 */
export function fillDeathSaves(adventure: Adventure): Adventure {
  const fill = (m: PartyMember): PartyMember => {
    if (m.hp !== 0 || m.deathSaves) return m
    const fights = adventure.encounters.flatMap((e) =>
      e.combat.combatants.filter((c) => c.memberId === m.id && c.hp === 0).map((c) => ({ c, last: e.history.length > 0 })))
    const found = fights.find((f) => f.last)
      ?? (new Set(fights.map((f) => deathState(f.c))).size === 1 ? fights[0] : undefined)
    return found ? { ...m, deathSaves: found.c.deathSaves } : m
  }
  return { ...adventure, parties: adventure.parties.map((g) => ({ ...g, members: g.members.map(fill) })) }
}

/** In älteren Ständen lebte man mit Exhaustion 6 noch. Beendete Kämpfe bleiben, wie sie waren. */
export const applyExhaustion = (adventure: Adventure): Adventure => ({
  ...adventure,
  parties: adventure.parties.map((g) => ({
    ...g,
    members: g.members.map((m) =>
      (m.exhaustion ?? 0) < MAX_EXHAUSTION ? m : withState(m, 0, m.tempHp ?? 0, MAX_EXHAUSTION, m.deathSaves)),
  })),
  encounters: adventure.encounters.map((e) =>
    e.finished ? e : { ...e, combat: { ...e.combat, combatants: e.combat.combatants.map(exhaust) } }),
})

/** Volle HP, keine Temp HP, eine Stufe Exhaustion weniger, alle Tokens. Tote bleiben, wie sie sind. */
export const longRest = (adventure: Adventure, groupId: string): Adventure =>
  updateGroup(adventure, groupId, (g) => ({
    ...g,
    members: g.members.map((m) => 
      isDead(m) ? m : refillLong(withState(m, m.maxHp, 0, (m.exhaustion ?? 0) - 1))),
  }))

/** Nach den Regeln braucht man für eine Rast mindestens 1 HP, und nur Verletzte gewinnen etwas. */
export const canRecover = (m: PartyMember): boolean => m.hp !== undefined && m.hp > 0

/** Wem ein Short rest etwas bringt: HP oder Tokens */
export const needsShortRest = (m: PartyMember): boolean => 
  canRecover(m) || (m.hp !== 0 && (shortRefills(m).length > 0 || recoveryOf(m) !== null))

export interface Healed {
  id: string
  hp: number
  /** dafür ausgegebene Hit Point Dice */
  dice?: number
  /** mit Arcane Recovery zurückgeholte Zauberplätze */
  slots?: Recovered[]
}

/**
 * Die am Tisch erwürfelten HP und was sich an Tokens auffüllt. Temp HP und Exhaustion bleiben bei einem Short rest, wie
 * sie sind. Wer 0 HP hat, kann nicht rasten.
 */
export const shortRest = (adventure: Adventure, groupId: string, healed: Healed[]): Adventure =>
  updateGroup(adventure, groupId, (g) => ({
    ...g,
    members: g.members.map((m) => {
      if (m.hp === 0) return m
      const { hp = 0, dice = 0, slots = [] } = healed.find((h) => h.id === m.id) ?? {}
      const rested = hp > 0 && canRecover(m) ? withState(m, m.hp! + hp, m.tempHp ?? 0, m.exhaustion ?? 0) : m
      return refillShort(recover(spendDice(rested, dice), slots))
    }),
  }))

/** Ob ein Long rest bei diesem Charakter etwas ändert */
export const needsRest = (m: PartyMember): boolean => 
  !isDead(m) && (m.hp !== undefined || !!m.tempHp || !!m.exhaustion || usesOf(m).some((u) => u.used > 0) || !!hitDiceOf(m)?.used)

export const deleteMember = (adventure: Adventure, groupId: string, memberId: string): Adventure =>
  updateGroup(
    returnLoot(adventure, allMembers(adventure).filter((m) => m.id === memberId)),
    groupId, (g) => ({ ...g, members: g.members.filter((p) => p.id !== memberId) }),
  )
