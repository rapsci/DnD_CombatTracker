import { SRD_INDEX, type Ref } from './srd'

export type Page = 'monsters' | 'rules' | 'backup'

/** Abschnitte von Rules, ohne Angabe gilt der erste */
export const RULE_SECTIONS = ['screen', 'rules', 'spells', 'items', 'gear', 'hazards'] as const
export type RuleSection = (typeof RULE_SECTIONS)[number]

/**
 * Was offen ist. null = Main Menu, ohne encounter die Übersicht des Adventures, mit member deren Party-Reiter mit der
 * Gruppe dieses Charakters. section = Abschnitt von Rules, entry = Name des offenen Eintrags auf einer Seite zum Nachschlagen.
 */
export type Place =
  | { page: Page; section?: RuleSection; entry?: string; adventure?: undefined; encounter?: undefined; member?: undefined }
  | { page?: undefined; section?: undefined; entry?: undefined; adventure: string; encounter?: string; member?: string }
  | null

/** Die Ebenen unter dem Main Menu bis zum Ziel, oberste zuerst. Jede ist ein Eintrag im Browserverlauf. */
export function pathTo(place: Place): NonNullable<Place>[] {
  if (!place) return []
  if (place.encounter) return [{ adventure: place.adventure }, place]
  if (place.entry) return [{ ...place, entry: undefined }, place]
  return [place]
}

/** Diese Regeln stehen im Abschnitt Hazards, alle anderen unter Rules */
const HAZARD_GROUPS = ['Hazards', 'Traps', 'Poisons', 'Curses and contagions', 'Environment', 'Fear and stress']
export const isHazard = (group: string) => HAZARD_GROUPS.includes(group)

/** Wo der Eintrag in seiner Liste steht */
export function placeOf({ kind, name }: Ref): Place {
  if (kind === 'monster') return { page: 'monsters', entry: name }
  const sections = { spell: 'spells', item: 'items', gear: 'gear' } as const
  if (kind !== 'rule') return { page: 'rules', section: sections[kind], entry: name }
  const group = SRD_INDEX.rules.find(([key]) => key === name)?.[1] ?? ''
  return { page: 'rules', section: isHazard(group) ? 'hazards' : 'rules', entry: name }
}

/** So viele Schritte führt "Zurück" bis ins Main Menu */
export const depthOf = (place: Place): number => pathTo(place).length
