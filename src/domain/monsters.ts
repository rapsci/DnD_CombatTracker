import srd from '../data/monsters.json'
import { searchByName } from './search'
import type { CreatureType } from './types'

export interface Monster {
  name: string
  hp: number
  ac: number
  init: number
  /** fehlt bei eigenen Monstern aus älteren Versionen */
  type?: CreatureType
}

/** Mitgelieferte Monster aus dem SRD 5.2 */
export const SRD_MONSTERS = srd as Monster[]

const sameName = (a: Monster, b: Monster) => a.name.toLowerCase() === b.name.toLowerCase()

/** Gleicher Name ersetzt den alten Eintrag. */
export function saveMonster(own: Monster[], monster: Monster): Monster[] {
  return [...own.filter((m) => !sameName(m, monster)), monster].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Eigene Monster haben Vorrang vor mitgelieferten mit gleichem Namen. */
export function mergeMonsters(base: Monster[], own: Monster[]): Monster[] {
  return [...own, ...base.filter((m) => !own.some((o) => sameName(o, m)))]
}

/** Sucht erst ab zwei Zeichen, weil die Liste lang ist. */
export function searchMonsters(monsters: Monster[], query: string, limit = 8): Monster[] {
  return query.trim().length < 2 ? [] : searchByName(monsters, query).slice(0, limit)
}
