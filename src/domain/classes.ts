import type { Ability } from './srd'
import type { ClassName, OwnUse } from './types'

/** Tabellen und Auffüllregeln der Klassen aus dem SRD 5.2.1 */

interface ClassInfo {
  /** Hit Point Die, z. B. 8 für D8 */
  die: number
  saves: [Ability, Ability]
  /** Attribut für Zauber; fehlt = zaubert nicht */
  casting?: Ability
}

export const CLASSES: Record<ClassName, ClassInfo> = {
  barbarian: { die: 12, saves: ['STR', 'CON'] },
  bard: { die: 8, saves: ['DEX', 'CHA'], casting: 'CHA' },
  cleric: { die: 8, saves: ['WIS', 'CHA'], casting: 'WIS' },
  druid: { die: 8, saves: ['INT', 'WIS'], casting: 'WIS' },
  fighter: { die: 10, saves: ['STR', 'CON'] },
  monk: { die: 8, saves: ['STR', 'DEX'] },
  paladin: { die: 10, saves: ['WIS', 'CHA'], casting: 'CHA' },
  ranger: { die: 10, saves: ['STR', 'DEX'], casting: 'WIS' },
  rogue: { die: 8, saves: ['DEX', 'INT'] },
  sorcerer: { die: 6, saves: ['CON', 'CHA'], casting: 'CHA' },
  warlock: { die: 8, saves: ['WIS', 'CHA'], casting: 'CHA' },
  wizard: { die: 6, saves: ['INT', 'WIS'], casting: 'INT' },
}

/** Zauberplätze je Grad auf Level 1 bis 20, eine Ziffer je Grad */
const FULL = [
  '2', '3', '42', '43', '432', '433', '4331', '4332', '43331', '43332', '433321', '433321', '4333211', '4333211', '43332111',
  '43332111', '433321111', '433331111', '433332111', '433332211',
]
const HALF = [
  '2', '2', '3', '3', '42', '42', '43', '43', '432', '432', '433', '433', '4331', '4331', '4332', '4332', '43331', '43331',
  '43332', '43332',
]
const SLOTS: Partial<Record<ClassName, string[]>> = {
  bard: FULL, cleric: FULL, druid: FULL, sorcerer: FULL, wizard: FULL, paladin: HALF, ranger: HALF,
}

const FULL_PREPARED = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]
const HALF_PREPARED = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15]
/** So viele Zauber ab Grad 1 sind auf Level 1 bis 20 vorbereitet */
export const PREPARED: Partial<Record<ClassName, number[]>> = {
  bard: FULL_PREPARED, cleric: FULL_PREPARED, druid: FULL_PREPARED, paladin: HALF_PREPARED, ranger: HALF_PREPARED,
  sorcerer: [2, ...FULL_PREPARED.slice(1).map((n, i) => (i === 0 ? 4 : n))],
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  wizard: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25],
}

export const slotName = (level: number) => `Level ${level} slots`

export interface StandardUse extends OwnUse {
  /** Grad der Zauberplätze */
  slot?: number
}

/** Bringt bei einem Short rest Zauberplätze zurück, siehe recoveryOf */
export const RECOVERY = 'Arcane Recovery'

/** Anzahl ab einem Level, z. B. [[1, 2], [4, 3]]: 2, ab Level 4 dann 3. 0 = noch nicht */
const since = (level: number, steps: [from: number, max: number][]): number =>
  steps.reduce((max, [from, n]) => (level >= from ? n : max), 0)

/** Einsätze, die die Klasse selbst mitbringt. mod = Modifikator eines Attributs, 0 solange er nicht eingetragen ist */
function featuresOf(name: ClassName, level: number, mod: (a: Ability) => number): StandardUse[] {
  const atLeastOnce = (a: Ability) => Math.max(1, mod(a))
  switch (name) {
    case 'barbarian':
      return [{ name: 'Rage', max: since(level, [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]), short: 1 }]
    case 'bard':
      return [{ name: 'Bardic Inspiration', max: atLeastOnce('CHA'), ...(level >= 5 ? { short: 'all' } : {}) }]
    case 'cleric':
      return [
        { name: 'Channel Divinity', max: since(level, [[2, 2], [6, 3], [18, 4]]), short: 1 },
        { name: 'Divine Intervention', max: since(level, [[10, 1]]) },
      ]
    case 'druid':
      return [{ name: 'Wild Shape', max: since(level, [[2, 2], [6, 3], [17, 4]]), short: 1 }]
    case 'fighter':
      return [
        { name: 'Second Wind', max: since(level, [[1, 2], [4, 3], [10, 4]]), short: 1 },
        { name: 'Action Surge', max: since(level, [[2, 1], [17, 2]]), short: 'all' },
        { name: 'Indomitable', max: since(level, [[9, 1], [13, 2], [17, 3]]) },
      ]
    case 'monk':
      return [
        { name: 'Focus Points', max: level >= 2 ? level : 0, short: 'all' },
        { name: 'Uncanny Metabolism', max: since(level, [[2, 1]]) },
      ]
    case 'paladin':
      return [
        { name: 'Lay On Hands', max: 5 * level },
        { name: "Paladin's Smite", max: since(level, [[2, 1]]) },
        { name: 'Channel Divinity', max: since(level, [[3, 2], [11, 3]]), short: 1 },
        { name: 'Faithful Steed', max: since(level, [[5, 1]]) },
      ]
    case 'ranger':
      return [
        { name: 'Favored Enemy', max: since(level, [[1, 2], [5, 3], [9, 4], [13, 5], [17, 6]]) },
        { name: 'Tireless', max: level >= 10 ? atLeastOnce('WIS') : 0 },
        { name: "Nature's Veil", max: level >= 14 ? atLeastOnce('WIS') : 0 },
      ]
    case 'rogue':
      return [{ name: 'Stroke of Luck', max: since(level, [[20, 1]]), short: 'all' }]
    case 'sorcerer':
      return [
        { name: 'Innate Sorcery', max: 2 },
        { name: 'Sorcery Points', max: level >= 2 ? level : 0 },
        { name: 'Sorcerous Restoration', max: since(level, [[5, 1]]) },
      ]
    case 'warlock':
      return [
        {
          name: 'Pact Magic slots', max: since(level, [[1, 1], [2, 2], [11, 3], [17, 4]]), short: 'all',
          slot: since(level, [[1, 1], [3, 2], [5, 3], [7, 4], [9, 5]]),
        },
        { name: 'Magical Cunning', max: since(level, [[2, 1]]) },
        { name: 'Contact Patron', max: since(level, [[9, 1]]) },
        ...[[11, 6], [13, 7], [15, 8], [17, 9]].map(([from, spell]) =>
          ({ name: `Mystic Arcanum (level ${spell})`, max: since(level, [[from, 1]]) })),
      ]
    case 'wizard':
      return [
        { name: RECOVERY, max: 1 },
        { name: 'Signature Spells', max: since(level, [[20, 2]]), short: 'all' },
      ]
  }
}

/** Alles, was die Klasse auf diesem Level hat, Zauberplätze zuerst */
export const standardUses = (name: ClassName, level: number, mod: (a: Ability) => number): StandardUse[] => [
  ...[...(SLOTS[name]?.[level - 1] ?? '')].map((n, i) => ({ name: slotName(i + 1), max: Number(n), slot: i + 1 })),
  ...featuresOf(name, level, mod).filter((use) => use.max > 0),
]
