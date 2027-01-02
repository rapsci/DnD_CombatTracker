import type { SolidName } from './solids'

export const DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const
export type DieKind = (typeof DICE)[number]

export const ROLL_MODES = ['normal', 'advantage', 'disadvantage'] as const
export type RollMode = (typeof ROLL_MODES)[number]

/** Was geworfen werden soll */
export interface Pool {
  counts: Partial<Record<DieKind, number>>
  modifier: number
  /** gilt nur für d20 */
  mode: RollMode
}

export const startPool: Pool = { counts: { d20: 1 }, modifier: 0, mode: 'normal' }
export const emptyPool: Pool = { counts: {}, modifier: 0, mode: 'normal' }

/** So viele Würfel passen gut lesbar aufs Tablett */
export const MAX_DICE = 20
export const MAX_MODIFIER = 99

/** Ein geworfener Würfel. Ein d100 besteht aus zwei Körpern: Zehner und Einer. */
export interface Die {
  id: number
  kind: DieKind
  /** je Körper die Seite, die oben liegt, ab 0 gezählt */
  faces: number[]
  /** Bei Advantage und Disadvantage haben zwei d20 dieselbe Nummer, einer davon zählt */
  pair?: number
}

export interface Throw {
  dice: Die[]
  modifier: number
  mode: RollMode
  /** IDs der Würfel, die gerade geworfen wurden. Alle anderen liegen schon. */
  fresh: number[]
}

/** Ganze Zahl von 0 bis unter n */
export type RandomInt = (n: number) => number

/** Jede Zahl gleich wahrscheinlich: Was über das letzte volle Vielfache hinausgeht, wird verworfen. */
export const randomInt: RandomInt = (n) => {
  const limit = Math.floor(2 ** 32 / n) * n
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box)
  while (box[0] >= limit)
  return box[0] % n
}

export const solidsOf = (kind: DieKind): SolidName[] => (kind === 'd100' ? ['tens', 'd10'] : [kind])

const SIDES: Record<SolidName, number> = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20, tens: 10 }

const rollFaces = (kind: DieKind, random: RandomInt) => solidsOf(kind).map((solid) => random(SIDES[solid]))

/** Ohne d20 gibt es keinen Advantage, die Wahl bleibt aber stehen */
export const modeOf = ({ counts, mode }: Pool): RollMode => (counts.d20 ? mode : 'normal')

/** So viele Würfel liegen nach dem Wurf auf dem Tablett */
export const sizeOf = (pool: Pool): number =>
  DICE.reduce((sum, kind) => {
    const each = kind === 'd20' && modeOf(pool) !== 'normal' ? 2 : solidsOf(kind).length
    return sum + (pool.counts[kind] ?? 0) * each
  }, 0)

export const fits = (pool: Pool): boolean => sizeOf(pool) <= MAX_DICE

export const addDie = (pool: Pool, kind: DieKind, by: 1 | -1): Pool =>
  ({ ...pool, counts: { ...pool.counts, [kind]: Math.max(0, (pool.counts[kind] ?? 0) + by) } })

export function rollPool(pool: Pool, random: RandomInt = randomInt): Throw {
  const mode = modeOf(pool)
  const dice: Die[] = []
  const add = (kind: DieKind, pair?: number) => dice.push({ id: dice.length, kind, faces: rollFaces(kind, random), pair })
  for (const kind of DICE) {
    for (let i = 0; i < (pool.counts[kind] ?? 0); i++) {
      if (kind === 'd20' && mode !== 'normal') {
        add(kind, i)
        add(kind, i)
      } else add(kind)
    }
  }
  return { dice, modifier: pool.modifier, mode, fresh: dice.map((d) => d.id) }
}

/** Wirft nur diesen einen Würfel neu */
export const reroll = (thrown: Throw, id: number, random: RandomInt = randomInt): Throw => ({
  ...thrown,
  dice: thrown.dice.map((d) => (d.id === id ? { ...d, faces: rollFaces(d.kind, random) } : d)),
  fresh: [id],
})

/** Die 0 auf dem d10 zählt 10, 00 und 0 zusammen zählen 100 */
export function valueOf({ kind, faces }: Die): number {
  if (kind === 'd100') return faces[0] * 10 + faces[1] || 100
  return kind === 'd10' ? faces[0] || 10 : faces[0] + 1
}

/** Der d20, der bei Advantage oder Disadvantage nicht zählt. Bei gleicher Zahl ist es der zweite. */
export function isDropped(die: Die, { dice, mode }: Throw): boolean {
  const other = die.pair === undefined ? undefined : dice.find((d) => d.pair === die.pair && d.id !== die.id)
  if (!other) return false
  const diff = valueOf(die) - valueOf(other)
  if (!diff) return die.id > other.id
  return mode === 'advantage' ? diff < 0 : diff > 0
}

export const totalOf = (thrown: Throw): number =>
  thrown.dice.reduce((sum, die) => (isDropped(die, thrown) ? sum : sum + valueOf(die)), thrown.modifier)

/** z. B. "2d6 + 1d20 with advantage + 3" */
export function formulaOf({ dice, modifier, mode }: Throw): string {
  const parts = DICE.flatMap((kind) => {
    const all = dice.filter((d) => d.kind === kind)
    if (!all.length) return []
    return all[0].pair === undefined ? `${all.length}${kind}` : `${all.length / 2}${kind} with ${mode}`
  })
  const sum = parts.join(' + ')
  return modifier ? `${sum} ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)}` : sum
}
