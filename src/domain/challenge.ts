import { baseName, sideOf } from './combat'
import { SRD_MONSTERS } from './monsters'
import { CHALLENGE_RATINGS, type ChallengeRating, type Combat, type Template } from './types'

/** XP nach Challenge Rating aus dem SRD 5.2.1, in der Reihenfolge von CHALLENGE_RATINGS */
const XP = [
  10, 25, 50, 100, 200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000, 15000, 18000,
  20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000, 155000,
]
export const xpForCr = (cr: ChallengeRating): number => XP[CHALLENGE_RATINGS.indexOf(cr)]

const SRD = new Map(SRD_MONSTERS.map((m) => [m.name.toLowerCase(), m]))

/** "Goblin Warrior 2" zählt als "Goblin Warrior" */
const srdMonster = (name: string) => SRD.get(name.toLowerCase()) ?? SRD.get(baseName(name).toLowerCase())

type Rated = Pick<Template, 'name' | 'cr' | 'xp'>

/** Gespeicherte CR, sonst die des SRD-Monsters mit diesem Namen */
export const crOf = (c: Rated): ChallengeRating | undefined => c.cr ?? srdMonster(c.name)?.cr

/** undefined = weder CR noch XP bekannt */
export function xpOf(c: Rated): number | undefined {
  const source = c.cr || c.xp !== undefined ? c : srdMonster(c.name)
  return source?.xp ?? (source?.cr && xpForCr(source.cr))
}

export interface Reward {
  total: number
  /** Anteil pro Spielercharakter, abgerundet; null = keiner im Kampf */
  each: number | null
  /** gezählte Gegner ohne bekannte XP */
  unknown: number
}

/** Besiegte Gegner zählen, mit all auch die übrigen: XP gibt es auch für Gegner, die flohen oder sich ergaben. */
export function rewardOf(combat: Combat, all = false): Reward {
  const enemies = combat.combatants.filter((c) => sideOf(c) === 'enemy' && (all || c.hp <= 0))
  const values = [...enemies, ...(combat.defeated ?? [])].map(xpOf)
  const total = values.reduce<number>((sum, xp) => sum + (xp ?? 0), 0)
  const characters = combat.combatants.filter((c) => c.kind === 'pc').length
  return {
    total,
    each: characters ? Math.floor(total / characters) : null,
    unknown: values.filter((xp) => xp === undefined).length,
  }
}
