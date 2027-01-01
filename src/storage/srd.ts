import type { Gear, Item, Rule, Spell, StatBlock } from '../domain/srd'

/** Die Texte des SRD. Sie sind groß, deshalb lädt die App sie erst, wenn etwas davon gebraucht wird. */
export interface SrdFiles {
  statblocks: Record<string, StatBlock>
  spells: Spell[]
  items: Item[]
  gear: Gear[]
  rules: Rule[]
}

const files = import.meta.glob('../data/srd/*.json', { import: 'default' })

export const loadSrd = <K extends keyof SrdFiles>(file: K) => files[`../data/srd/${file}.json`]() as Promise<SrdFiles[K]>
