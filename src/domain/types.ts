import type { Monster } from './monsters'

export const CONDITION_NAMES = [
  'Blinded', 'Charmed', 'Deafened', 'Exhaustion', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible',
  'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious', 'Concentration',
] as const

export type ConditionName = (typeof CONDITION_NAMES)[number]

export interface Condition {
  name: ConditionName
  /** verbleibende Züge des Ziels; fehlt = unbegrenzt */
  rounds?: number
  /** nur Exhaustion: 1–6 */
  level?: number
}

export type Kind = 'pc' | 'monster'
export type Side = 'ally' | 'enemy'

/** Vorlage, aus der ein Combatant entsteht (Party-Mitglied, Encounter-Eintrag, Monster) */
export interface Template {
  name: string
  kind: Kind
  maxHp: number
  ac: number
  initiativeBonus: number
  /** nur Monster: fehlt = enemy. Spielercharaktere sind immer Verbündete, siehe sideOf */
  side?: Side
}

export interface Combatant extends Template {
  id: string
  /** Initiative gesamt, danach wird sortiert */
  initiative: number | null
  /** gewürfelter Wert ohne Bonus; fehlt bei Ständen aus älteren Versionen */
  roll?: number
  hp: number
  tempHp: number
  conditions: Condition[]
  deathSaves: { successes: number; failures: number }
}

export interface Combat {
  /** Reihenfolge des Arrays = Zugreihenfolge */
  combatants: Combatant[]
  activeId: string | null
  /** 0 = Kampf noch nicht gestartet */
  round: number
}

export interface PartyMember extends Template {
  id: string
}

export interface SavedEncounter {
  id: string
  name: string
  creatures: Template[]
}

export interface AppData {
  combat: Combat
  /** frühere Kampfstände für Undo, neuester zuletzt */
  history: Combat[]
  party: PartyMember[]
  encounters: SavedEncounter[]
  /** selbst angelegte Monster, ergänzen die mitgelieferte Liste */
  monsters: Monster[]
}
