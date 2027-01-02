// Ohne Importe zur Laufzeit, weil auch scripts/fetch-srd.mjs diese Datei lädt
import type { StatBlock } from './srd'
import type { Counter } from './types'

/** Was beim Schaden zählt, z. B. [["Resistances", "Cold"], ["Immunities", "Fire; Charmed"]] */
export const defensesIn = ({ details }: Pick<StatBlock, 'details'>): StatBlock['details'] =>
  details.filter(([label]) => ['Vulnerabilities', 'Resistances', 'Immunities'].includes(label))

/**
 * Begrenzte Einsätze aus den Titeln der Karte, z. B. "Fire Breath (Recharge 5–6)" oder "Misty Step (3/Day)". Legendary
 * Resistance zählt extra, siehe countersOf. Zauberlisten ("1/Day Each") stehen im Text und bekommen keinen Zähler.
 */
export function limitedUses({ sections }: Pick<StatBlock, 'sections'>): Counter[] {
  const found = sections.flatMap((s) => s.entries).flatMap(([title]): Counter[] => {
    const name = title.replace(/\s*\([^()]*\)\s*$/, '')
    if (/^Legendary Resistance/i.test(name)) return []
    const recharge = /\(Recharge (\d)(?:\s*[–—-]\s*6)?\)/i.exec(title)?.[1]
    if (recharge) return [{ name, max: 1, recharge: Number(recharge) }]
    if (/\(Recharges? after a (?:Short|Long)/i.test(title)) return [{ name, max: 1 }]
    const uses = Number(/\((?:[^()]*\W)?(\d+)\/Day\b(?! Each)/i.exec(title)?.[1] ?? 0)
    return uses ? [{ name, max: uses }] : []
  })
  return found.filter((k, i) => found.findIndex((o) => o.name === k.name) === i)
}
