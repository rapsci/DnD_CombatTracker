import { rewardOf, xpOf } from './challenge'
import { sideOf } from './combat'
import type { Monster } from './monsters'
import type { Adventure, Combat, Combatant, PartyMember } from './types'

/** XP, ab denen ein Level erreicht ist (Character Advancement, SRD 5.2.1), für Level 1 bis 20 */
const ADVANCEMENT = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000,
  305000, 355000,
]
export const MAX_LEVEL = ADVANCEMENT.length

export const xpForLevel = (level: number): number => ADVANCEMENT[level - 1]

export const levelForXp = (xp: number): number => Math.max(1, ADVANCEMENT.filter((min) => xp >= min).length)

/** Mindestens so viel, wie sein Level verlangt: Wer auf Level 5 einsteigt, hat 6500 XP. */
export const totalXpOf = (m: PartyMember): number => Math.max(m.totalXp ?? 0, xpForLevel(m.level ?? 1))

/**
 * XP nach einem Wechsel des Levels im Formular. Wer bisher kein Level hatte, behält das Verdiente zusätzlich zum Minimum
 * des neuen Levels, und umgekehrt. undefined = es gilt das Minimum.
 */
export function xpAtLevel({ level: old, totalXp }: PartyMember, level: number | undefined): number | undefined {
  if (totalXp === undefined || (old === undefined) === (level === undefined)) return totalXp
  return level === undefined ? Math.max(0, totalXp - xpForLevel(old!)) : totalXp + xpForLevel(level)
}

/** Level, das die XP schon hergeben; null = kein Aufstieg fällig oder kein Level eingetragen */
export function levelUpOf(m: PartyMember): number | null {
  const reached = levelForXp(totalXpOf(m))
  return m.level !== undefined && reached > m.level ? reached : null
}

/** Der Charakter aus der Party, der hier kämpft. Ältere Stände haben keine memberId, dann zählt der Name. */
export function memberOf(adventure: Adventure, c: Combatant): PartyMember | undefined {
  if (c.kind !== 'pc') return undefined
  return adventure.parties.flatMap((g) => g.members)
    .find((m) => (c.memberId === undefined ? m.name === c.name : m.id === c.memberId))
}

export const DIFFICULTIES = ['Low', 'Moderate', 'High'] as const

/** XP Budget per Character (SRD 5.2.1) für Level 1 bis 20, je Low, Moderate, High */
const BUDGET = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100],
  [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800],
  [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000],
]

/**
 * Die Regeln von 2024 addieren nur die XP. Viele Gegner sind aber gefährlicher, weil sie öfter angreifen: Sind sie in der
 * Überzahl, wiegen ihre XP mehr. Der Exponent und die halbe Gewichtung schwacher Gegner sind an simulierten Kämpfen mit
 * SRD-Monstern geeicht (Level 1 bis 10, 2 bis 6 Charaktere).
 */
const OUTNUMBERED = 0.7

function weigh(xps: number[], characters: number): number {
  const values = xps.filter((xp) => xp > 0)
  const total = values.reduce((sum, xp) => sum + xp, 0)
  if (!total) return 0
  // Bei lauter gleichen Gegnern ihre Anzahl, bei einem Boss mit schwachen Handlangern nahe 1
  const byStrength = total ** 2 / values.reduce((sum, xp) => sum + xp ** 2, 0)
  const count = (values.length + byStrength) / 2
  return Math.round(total * Math.max(1, count / characters) ** OUTNUMBERED)
}

export interface Budget {
  /** für die ganze Gruppe, in der Reihenfolge von DIFFICULTIES */
  budgets: number[]
  /** Gruppe, für die gerechnet wurde; fehlt, wenn die Charaktere schon im Encounter sind */
  group?: string
  characters: number
  /** Namen der Charaktere ohne Level */
  noLevel: string[]
}

export interface Difficulty extends Budget {
  /** null = nicht zu bestimmen, weil Level fehlen */
  rating: (typeof DIFFICULTIES)[number] | 'Above High' | null
  /** XP aller Gegner */
  total: number
  /** XP, mit denen die Stufe bestimmt wird; höher als total, wenn die Gegner in der Überzahl sind */
  weighted: number
  /** Gegner ohne bekannte XP */
  unknown: number
}

/** Ist noch kein Charakter im Encounter, zählt die erste Gruppe, die welche hat. null = keine Charaktere */
export function budgetOf(adventure: Adventure, combat: Combat): Budget | null {
  const fighting = combat.combatants.filter((c) => c.kind === 'pc')
  const group = fighting.length ? undefined : adventure.parties.find((g) => g.members.length)
  const party = group?.members ?? fighting.map((c) => ({ name: c.name, level: memberOf(adventure, c)?.level }))
  if (!party.length) return null
  const noLevel = party.filter((m) => m.level === undefined).map((m) => m.name)
  const budgets = DIFFICULTIES.map((_, i) => party.reduce((sum, m) => sum + (m.level ? BUDGET[m.level - 1][i] : 0), 0))
  return { budgets, characters: party.length, noLevel, ...(group ? { group: group.name } : {}) }
}

const enemyXp = (combat: Combat): number[] =>
  combat.combatants.filter((c) => sideOf(c) === 'enemy').map((c) => xpOf(c) ?? 0)

/** Das kleinste Budget, das die gewichteten XP der Gegner nicht überschreiten. null = keine Gegner oder keine Charaktere */
export function difficultyOf(adventure: Adventure, combat: Combat): Difficulty | null {
  const budget = budgetOf(adventure, combat)
  const xps = enemyXp(combat)
  if (!xps.length || !budget) return null
  const { total, unknown } = rewardOf(combat, true)
  const weighted = weigh(xps, budget.characters)
  const fits = budget.budgets.findIndex((limit) => weighted <= limit)
  return {
    ...budget, rating: budget.noLevel.length ? null : (DIFFICULTIES[fits] ?? 'Above High'), total, weighted, unknown,
  }
}

/**
 * Monster, von denen count Stück noch dazupassen, ohne dass der Kampf schwerer wird als gewünscht, stärkste zuerst. Es
 * zählt wie bei difficultyOf der ganze Kampf, also auch, wenn die Gegner dadurch in die Überzahl kommen.
 */
export function fitting(
  adventure: Adventure, combat: Combat, difficulty: (typeof DIFFICULTIES)[number], monsters: Monster[], count = 1,
): Monster[] {
  const budget = budgetOf(adventure, combat)
  if (!budget || budget.noLevel.length) return []
  const limit = budget.budgets[DIFFICULTIES.indexOf(difficulty)]
  const xps = enemyXp(combat)
  return monsters
    .map((m) => ({ m, xp: xpOf(m) ?? 0 }))
    .filter(({ xp }) => xp > 0 && weigh([...xps, ...Array<number>(count).fill(xp)], budget.characters) <= limit)
    .sort((a, b) => b.xp - a.xp || a.m.name.localeCompare(b.m.name, 'en'))
    .map(({ m }) => m)
}
