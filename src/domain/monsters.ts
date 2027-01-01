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

/** true, wenn es das Monster mit genau diesen Werten schon gibt und Speichern nichts ändern würde */
export const hasMonster = (monsters: Monster[], m: Monster): boolean =>
  monsters.some((o) => o.name === m.name && o.hp === m.hp && o.ac === m.ac && o.init === m.init && o.type === m.type)

/** Sucht erst ab zwei Zeichen, weil die Liste lang ist. */
export function searchMonsters(monsters: Monster[], query: string, limit = 8): Monster[] {
  return query.trim().length < 2 ? [] : searchByName(monsters, query).slice(0, limit)
}
