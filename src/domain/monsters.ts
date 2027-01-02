import srd from '../data/monsters.json'
import { defensesIn, limitedUses } from './limits'
import { searchByName } from './search'
import { baseName, MAX_USES } from './combat'
import type { StatBlock } from './srd'
import { CHALLENGE_RATINGS, type ChallengeRating, type Counter, type CreatureType, type Npc, type Side, type Template } from './types'

export interface Monster {
  name: string
  hp: number
  ac: number
  init: number
  /** fehlt bei eigenen Monstern aus älteren Versionen */
  type?: CreatureType
  /** fehlt ebenso */
  cr?: ChallengeRating
  /** nur, wenn es nicht der Wert zur CR ist */
  xp?: number
  /** Einsätze von Legendary Resistance und Legendary Actions außerhalb des Lairs */
  legendary?: { resistance?: number; actions?: number }
  /** nur beim SRD, dort steht die Karte nicht immer bereit: was limitedUses daraus liest */
  limits?: Counter[]
  /** ebenso, siehe defensesIn */
  defenses?: StatBlock['details']
  /** Name des Monsters, aus dem es unter neuem Namen entstand; dessen Karte gilt weiter */
  basedOn?: string
  /** volle Karte eines eingefügten Monsters. Die aus dem SRD liegen in eigenen Dateien. */
  stats?: StatBlock
}

/** Mitgelieferte Monster aus dem SRD 5.2.1 */
export const SRD_MONSTERS = srd as Monster[]

const sameName = (a: Monster, b: Monster) => a.name.toLowerCase() === b.name.toLowerCase()

/** Gleicher Name ersetzt den alten Eintrag. Was das Formular im Kampf nicht kennt, bleibt dabei erhalten. */
export function saveMonster(own: Monster[], monster: Monster): Monster[] {
  const { legendary, basedOn, stats } = own.find((m) => sameName(m, monster)) ?? {}
  const saved = {
    ...(legendary ? { legendary } : {}), ...(basedOn ? { basedOn } : {}), ...(stats ? { stats } : {}), ...monster,
  }
  return [...own.filter((m) => !sameName(m, monster)), saved].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

const SRD = new Map(SRD_MONSTERS.map((m) => [m.name.toLowerCase(), m]))

/** Eigene zuerst, Groß- und Kleinschreibung zählt nicht */
export const findMonster = (name: string, own: Monster[]): Monster | undefined =>
  own.find((m) => m.name.toLowerCase() === name.toLowerCase()) ?? SRD.get(name.toLowerCase())

/** SRD-Monster, dessen Karte für dieses Monster gilt */
export const srdSourceOf = (m: Monster): Monster | undefined =>
  SRD.get(m.name.toLowerCase()) ?? SRD.get((m.basedOn ?? '').toLowerCase())

/** Hat es eine volle Karte? */
export const hasCard = (m: Monster): boolean => m.stats !== undefined || srdSourceOf(m) !== undefined

type Named = Pick<Template, 'name' | 'kind' | 'basedOn'>

/**
 * Monster, dessen Karte zu diesem Combatant gehört, undefined = keine bekannt. "Goblin Warrior 2" findet
 * "Goblin Warrior", Umbenannte finden ihre Karte über die Herkunft.
 */
const monsterOf = (c: Named, own: Monster[]): Monster | undefined =>
  c.kind === 'pc' ? undefined
  : [c.name, baseName(c.name), c.basedOn ?? ''].map((name) => findMonster(name, own)).find((m) => m && hasCard(m))

export const cardOf = (c: Named, own: Monster[]): string | undefined => monsterOf(c, own)?.name

/** Resistances, Immunities und Vulnerabilities. Sie kommen immer von der Karte und liegen nie im Kampf, siehe cardOf. */
export function defensesOf(c: Named, own: Monster[]): StatBlock['details'] {
  const m = monsterOf(c, own)
  return (m?.stats ? defensesIn(m.stats) : m && srdSourceOf(m)?.defenses) ?? []
}

/** Zähler, die der Kampf für dieses Monster von selbst anlegt */
export function countersOf(m: Monster): Counter[] {
  const source = m.stats ? undefined : srdSourceOf(m)
  const { resistance, actions } = m.legendary ?? source?.legendary ?? {}
  const limits = m.stats ? limitedUses(m.stats) : (source?.limits ?? [])
  return [
    ...(resistance ? [{ name: 'Legendary Resistance', max: resistance }] : []),
    ...(actions ? [{ name: 'Legendary Actions', max: actions, eachTurn: true as const }] : []),
    ...limits.map((k) => ({ ...k, max: Math.min(MAX_USES, k.max) })),
  ]
}

/** Vorlage für den Kampf. origin ist das Monster, von dem die Zähler kommen, falls m nur dessen Werte trägt. */
export function templateOf(m: Monster, side: Side, origin = m): Template {
  const counters = countersOf(origin)
  return {
    name: m.name, kind: 'monster', maxHp: m.hp, ac: m.ac, initiativeBonus: m.init, side,
    ...(m.type ? { type: m.type } : {}), ...(m.cr ? { cr: m.cr } : {}), ...(m.xp !== undefined ? { xp: m.xp } : {}),
    ...(m.basedOn ? { basedOn: m.basedOn } : {}), ...(counters.length ? { counters } : {}),
  }
}

/** Kämpft unter seinem eigenen Namen mit den Werten und der Karte des Monsters. */
export const npcTemplate = (npc: Npc, m: Monster, side: Side): Template =>
  ({ ...templateOf(m, side), name: npc.name, ...(npc.name === m.name ? {} : { basedOn: m.name }) })

export interface MonsterFilter {
  type?: CreatureType | ''
  /** Challenge Rating von und bis, leer = egal */
  from?: ChallengeRating | ''
  to?: ChallengeRating | ''
}

/** Ohne bekannte CR fällt ein Monster nur heraus, wenn nach CR gefiltert wird. */
export function filterMonsters(monsters: Monster[], { type, from, to }: MonsterFilter): Monster[] {
  const rank = (cr: ChallengeRating) => CHALLENGE_RATINGS.indexOf(cr)
  return monsters.filter((m) => {
    const source = { ...srdSourceOf(m), ...m }
    if (type && source.type !== type) return false
    if (!from && !to) return true
    return source.cr !== undefined && (!from || rank(source.cr) >= rank(from)) && (!to || rank(source.cr) <= rank(to))
  })
}

/** Eigene Monster haben Vorrang vor mitgelieferten mit gleichem Namen. */
export function mergeMonsters(base: Monster[], own: Monster[]): Monster[] {
  return [...own, ...base.filter((m) => !own.some((o) => sameName(o, m)))]
}

/** true, wenn es das Monster mit genau diesen Werten schon gibt und Speichern nichts ändern würde */
export const hasMonster = (monsters: Monster[], m: Monster): boolean =>
  monsters.some((o) => (['name', 'hp', 'ac', 'init', 'type', 'cr', 'xp'] as const).every((key) => o[key] === m[key]))

/** Sucht erst ab zwei Zeichen, weil die Liste lang ist. */
export function searchMonsters(monsters: Monster[], query: string): Monster[] {
  return query.trim().length < 2 ? [] : searchByName(monsters, query)
}
