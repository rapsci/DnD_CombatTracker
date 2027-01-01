import { searchByName } from './search'
import { refOf, type Ref } from './srd'
import { BUFF_NAMES, CONDITION_NAMES } from './types'

const KNOWN: readonly string[] = [...CONDITION_NAMES, ...BUFF_NAMES]

export const isBuff = (name: string) => (BUFF_NAMES as readonly string[]).includes(name)

/** Regel oder Zauber dahinter. "Resistance" ist als Buff der Zauber, nicht die Regel zu Schadensarten. */
export const effectRef = (name: string): Ref | undefined =>
  name === 'Enlarged' ? refOf('Enlarge/Reduce', 'spell')
  : isBuff(name) ? refOf(name, 'spell', 'rule')
  : refOf(name, 'rule', 'spell')

/** Bekannte Namen, dahinter die eigenen Texte, die der Combatant schon hat */
const namesWith = (active: readonly string[]) => [...KNOWN, ...active.filter((name) => !KNOWN.includes(name))]

/** Leere Suche liefert alle: erst Conditions, dann Buffs, dann eigene Texte. */
export function searchConditions(query: string, active: readonly string[] = []): string[] {
  const names = namesWith(active)
  if (!query.trim()) return names
  return searchByName(names.map((name) => ({ name })), query).map((x) => x.name)
}

/** Übernimmt die vorhandene Schreibweise, damit "poisoned" und "Poisoned" nicht doppelt vorkommen. */
export function conditionName(text: string, active: readonly string[] = []): string {
  const name = text.trim()
  return namesWith(active).find((n) => n.toLowerCase() === name.toLowerCase()) ?? name
}
