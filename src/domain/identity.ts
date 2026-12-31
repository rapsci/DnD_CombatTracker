import { sideOf } from './combat'
import { SRD_MONSTERS } from './monsters'
import type { Combatant, CreatureType, Template } from './types'

const TYPES = new Map(SRD_MONSTERS.map((m) => [m.name.toLowerCase(), m.type]))

/** Gespeicherter Typ, sonst der des SRD-Monsters mit diesem Namen ("Goblin Warrior 2" zählt als "Goblin Warrior"). */
export function creatureTypeOf(c: Pick<Template, 'name' | 'type'>): CreatureType | undefined {
  const name = c.name.toLowerCase()
  return c.type ?? TYPES.get(name) ?? TYPES.get(name.replace(/ \d+$/, ''))
}

/** "fighter" -> "Fighter" */
export const titleCase = (key: string) => key.charAt(0).toUpperCase() + key.slice(1)

export const roleOf = (c: Pick<Template, 'kind' | 'side'>) => (c.kind === 'pc' ? 'player' : sideOf(c))

/** z. B. "Dragon · Enemy" oder "Fighter · Player" */
export const describe = (c: Pick<Template, 'name' | 'kind' | 'side' | 'type' | 'class'>) =>
  [c.kind === 'pc' ? c.class : creatureTypeOf(c), roleOf(c)].filter((x) => x !== undefined).map(titleCase).join(' · ')

/** Nummer am Namensende. Bei Spielercharakteren gehört eine Zahl zum Namen. */
export function tokenNumber(c: Pick<Template, 'name' | 'kind'>): string | undefined {
  return c.kind === 'monster' ? / (\d+)$/.exec(c.name)?.[1] : undefined
}

export type HealthState = 'healthy' | 'bloodied' | 'down'

/** Bloodied gilt nach den Regeln ab der Hälfte der maximalen HP. */
export function healthState(c: Pick<Combatant, 'hp' | 'maxHp'>): HealthState {
  if (c.hp <= 0) return 'down'
  return c.hp <= c.maxHp / 2 ? 'bloodied' : 'healthy'
}
