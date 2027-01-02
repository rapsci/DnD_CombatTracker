import { ABILITIES, refOf } from './srd'

/** Ein Stück einer Regel. Ohne table und section gilt der ganze Text mit dem Namen der Regel davor. */
export interface Part {
  rule: string
  /** nur die Tabelle mit dieser Überschrift */
  table?: string
  /** nur dieser Abschnitt */
  section?: string
  /** nur der erste Absatz */
  first?: true
  /** zugeklappt, bis man es antippt */
  fold?: true
  /** die erste Spalte der Tabelle verweist auf die Regeln */
  links?: true
  /** Zeilen nach der Ability in der zweiten Spalte, in der Reihenfolge des Charakterbogens */
  byAbility?: true
}

const fold = (...rules: string[]): Part[] => rules.map((rule) => ({ rule, fold: true }))
const first = (...rules: string[]): Part[] => rules.map((rule) => ({ rule, first: true }))

/** Das Wichtigste am Tisch auf einer Seite. Die Texte kommen alle aus dem SRD, hier steht nur die Auswahl. */
export const DM_SCREEN: { title: string; parts: Part[] }[] = [
  { title: 'Difficulty classes', parts: [{ rule: 'Ability Checks', table: 'Typical Difficulty Classes' }] },
  {
    title: 'Conditions',
    parts: fold(
      'Blinded', 'Charmed', 'Deafened', 'Exhaustion', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible', 'Paralyzed',
      'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious',
    ),
  },
  { title: 'Actions in combat', parts: [{ rule: 'Actions', table: 'Actions', links: true }] },
  {
    title: 'Attacks',
    parts: [
      ...first('Critical Hit', 'Opportunity Attacks'), { rule: 'Ranged Attacks', section: 'Ranged Attacks in Close Combat' },
      ...fold('Unarmed Strike', 'Grappling', 'Knocking Out a Creature', 'Surprise'),
    ],
  },
  { title: 'Cover', parts: [{ rule: 'Cover (Combat)', table: 'Cover' }] },
  { title: 'Skills', parts: [{ rule: 'Skill Proficiencies', table: 'Skills', byAbility: true }] },
  { title: 'Concentration', parts: [{ rule: 'Concentration' }] },
  {
    title: 'Death saving throws',
    parts: [
      { rule: 'Dropping to 0 Hit Points', section: 'Death Saving Throws' },
      { rule: 'Dropping to 0 Hit Points', section: 'Stabilizing a Character' },
    ],
  },
  {
    title: 'Light and hiding',
    parts: [
      ...first('Dim Light', 'Darkness', 'Lightly Obscured', 'Heavily Obscured'), ...fold('Hide', 'Darkvision', 'Blindsight', 'Truesight'),
    ],
  },
  {
    title: 'Movement',
    parts: first('Difficult Terrain', 'Climbing', 'Swimming', 'Crawling', 'Long Jump', 'High Jump'),
  },
  { title: 'Falling and other dangers', parts: first('Falling', 'Burning', 'Suffocation', 'Dehydration', 'Malnutrition') },
  { title: 'Travel pace', parts: [{ rule: 'Travel', section: 'Travel Pace' }] },
  { title: 'Resting', parts: fold('Short Rest', 'Long Rest') },
  { title: 'Talking to creatures', parts: [{ rule: 'Influence' }] },
  {
    title: 'Breaking objects',
    parts: [{ rule: 'Breaking Objects', table: 'Object Armor Class' }, { rule: 'Breaking Objects', table: 'Object Hit Points' }],
  },
]

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Zeilen mit derselben Ability behalten ihre Reihenfolge */
function sortByAbility(table: string): string {
  const [head, line, ...rows] = table.split('\n')
  const rank = (row: string) => ABILITIES.findIndex((a) => row.split('|')[2].trim().toUpperCase().startsWith(a))
  return [head, line, ...rows.sort((a, b) => rank(a) - rank(b))].join('\n')
}

/** Text dieses Stücks, leer = im Regeltext nicht gefunden */
export function partText(text: string, { table, section, first, links, byAbility }: Part): string {
  if (table) {
    const found = new RegExp(`^\\*\\*${escaped(table)}\\*\\*\\n+((?:\\|.*\\n?)+)`, 'm').exec(text)?.[1].trim() ?? ''
    if (byAbility && found) return sortByAbility(found)
    return links ? found.replace(/^\| ([^|]+) \|/gm, (row, name) => (refOf(name, 'rule') ? `| [[${name}]] |` : row)) : found
  }
  if (section) {
    return new RegExp(`^### ${escaped(section)}\\n+([\\s\\S]*?)(?=\\n### |$(?![\\s\\S]))`, 'm').exec(text)?.[1].trim() ?? ''
  }
  // Der Hinweis auf weitere Stellen im Buch hilft auf einen Blick nicht
  const plain = text.replace(/\s*_See also_ .*$/gm, '').trim()
  return first ? plain.split('\n\n')[0] : plain
}
