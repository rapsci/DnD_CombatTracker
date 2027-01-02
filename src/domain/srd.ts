import index from '../data/srd-index.json'
import { SRD_MONSTERS } from './monsters'
import type { ClassName } from './types'

/** Volle Karte eines Monsters. Texte sind einfaches Markdown, siehe richtext.ts. */
export interface StatBlock {
  /** z. B. "Large Aberration, Lawful Evil" */
  line: string
  ac: string
  initiative: string
  hp: string
  speed: string
  /** Wert und Rettungswurf, in der Reihenfolge von ABILITIES */
  abilities: [score: number, save: number][]
  /** Skills, Immunities, Senses, CR und so weiter */
  details: [label: string, text: string][]
  sections: { name: string; intro?: string; entries: [name: string, text: string][] }[]
}

export const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const
export type Ability = (typeof ABILITIES)[number]

export const modifierOf = (score: number) => Math.floor((score - 10) / 2)

export interface Spell {
  name: string
  /** 0 = Cantrip */
  level: number
  school: string
  classes: string[]
  time: string
  range: string
  components: string
  duration: string
  text: string
}

export interface Item {
  name: string
  kind: string
  rarity: string[]
  attunement?: true
  /** z. B. "Wondrous Item, Rare (Requires Attunement)" */
  line: string
  text: string
}

export interface Gear {
  name: string
  group: string
  cost: string
  weight: string
  text: string
}

export interface Rule {
  name: string
  group: string
  text: string
}

/** Verweis auf etwas zum Nachschlagen. name ist bei allen Arten der Schlüssel. */
export interface Ref {
  kind: 'monster' | 'spell' | 'item' | 'gear' | 'rule'
  name: string
}

/** Name und kurze Angabe dazu, z. B. "Level 3 Evocation". Die Texte liegen in eigenen Dateien, siehe storage/srd.ts. */
type Names = [name: string, info: string][]
export const SRD_INDEX = index as unknown as {
  spells: Names; items: Names; gear: Names; rules: Names
  /** Fähigkeiten der Klassen. rule = Schlüssel unter rules, der Name mancher trägt dort die Klasse als Zusatz */
  features: [rule: string, role: ClassName, level: number, subclass?: string][]
}

export const CLASS_FEATURES = SRD_INDEX.features.map(([rule, role, level, subclass]) =>
  ({ name: rule.replace(/ \(\w+ features\)$/, ''), rule, role, level, subclass }))

const keys = (names: string[]) => new Map(names.map((name) => [name.toLowerCase(), name]))
const NAMES: Record<Ref['kind'], Map<string, string>> = {
  monster: keys(SRD_MONSTERS.map((m) => m.name)),
  spell: keys(SRD_INDEX.spells.map(([name]) => name)),
  item: keys(SRD_INDEX.items.map(([name]) => name)),
  gear: keys(SRD_INDEX.gear.map(([name]) => name)),
  rule: keys(SRD_INDEX.rules.map(([name]) => name)),
}

/** Sucht den Namen in den Arten der Reihe nach, Groß- und Kleinschreibung zählt nicht. */
export function refOf(name: string, ...kinds: Ref['kind'][]): Ref | undefined {
  for (const kind of kinds) {
    const found = NAMES[kind].get(name.toLowerCase())
    if (found) return { kind, name: found }
  }
}

/** Regeln, die es doppelt gibt, tragen ihren Bereich als Zusatz im Schlüssel. Er steht ohnehin daneben. */
export const titleOf = (name: string) => {
  const group = SRD_INDEX.rules.find(([key]) => key === name)?.[1]
  return group ? name.replace(` (${group})`, '').replace(/ \(overview\)$/, '') : name
}
