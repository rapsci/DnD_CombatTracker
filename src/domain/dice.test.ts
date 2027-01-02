import { describe, expect, it } from 'vitest'
import {
  addDie, DICE, emptyPool, fits, formulaOf, isDropped, MAX_DICE, modeOf, randomInt, reroll, rollPool, sizeOf, startPool,
  totalOf, valueOf, type Pool, type RandomInt,
} from './dice'

/** Gibt der Reihe nach diese Seiten */
const fixed = (...faces: number[]): RandomInt => () => faces.shift()!

describe('dice', () => {
  it('rolls every number of every die and nothing else', () => {
    for (const kind of DICE) {
      const sides = Number(kind.slice(1))
      const seen = new Set<number>()
      for (let i = 0; i < sides * 40; i++) seen.add(valueOf(rollPool({ ...emptyPool, counts: { [kind]: 1 } }).dice[0]))
      expect(Math.min(...seen)).toBeGreaterThanOrEqual(1)
      expect(Math.max(...seen)).toBeLessThanOrEqual(sides)
      // 40 Würfe je Seite: Dass eine fehlt, kommt praktisch nie vor
      expect(seen.size).toBe(sides)
    }
  })

  it('has no favourite number', () => {
    const counts = Array(20).fill(0)
    for (let i = 0; i < 40_000; i++) counts[randomInt(20)]++
    // erwartet sind 2000, die Streuung ist rund 44
    for (const n of counts) expect(Math.abs(n - 2000)).toBeLessThan(300)
  })

  it('reads the zero of a d10 as ten and 00 with 0 as a hundred', () => {
    const value = (kind: 'd10' | 'd100', ...faces: number[]) => valueOf({ id: 0, kind, faces })
    expect([value('d10', 0), value('d10', 7)]).toEqual([10, 7])
    expect([value('d100', 0, 0), value('d100', 0, 5), value('d100', 4, 0), value('d100', 9, 9)]).toEqual([100, 5, 40, 99])
  })

  it('adds up dice and modifier', () => {
    const thrown = rollPool({ counts: { d6: 2, d8: 1 }, modifier: -3, mode: 'normal' }, fixed(1, 4, 7))
    expect(totalOf(thrown)).toBe(2 + 5 + 8 - 3)
    expect(formulaOf(thrown)).toBe('2d6 + 1d8 − 3')
  })

  it('counts the better or the worse d20', () => {
    const pool = (mode: Pool['mode']): Pool => ({ counts: { d4: 1, d20: 1 }, modifier: 5, mode })
    const up = rollPool(pool('advantage'), fixed(0, 3, 16))
    expect(up.dice.map((d) => isDropped(d, up))).toEqual([false, true, false])
    expect(totalOf(up)).toBe(1 + 17 + 5)
    expect(formulaOf(up)).toBe('1d4 + 1d20 with advantage + 5')
    expect(totalOf(rollPool(pool('disadvantage'), fixed(0, 3, 16)))).toBe(1 + 4 + 5)
  })

  it('drops exactly one of two equal d20', () => {
    for (const mode of ['advantage', 'disadvantage'] as const) {
      const thrown = rollPool({ ...startPool, mode }, fixed(9, 9))
      expect(thrown.dice.map((d) => isDropped(d, thrown))).toEqual([false, true])
      expect(totalOf(thrown)).toBe(10)
    }
  })

  it('ignores advantage without a d20', () => {
    const pool: Pool = { counts: { d6: 1 }, modifier: 0, mode: 'advantage' }
    expect(modeOf(pool)).toBe('normal')
    expect(rollPool(pool).dice).toHaveLength(1)
  })

  it('rolls a single die again and leaves the others', () => {
    const before = rollPool({ ...emptyPool, counts: { d6: 3 } }, fixed(0, 1, 2))
    const after = reroll(before, 1, fixed(5))
    expect(after.dice.map(valueOf)).toEqual([1, 6, 3])
    expect(after.fresh).toEqual([1])
  })

  it('counts what lies on the tray', () => {
    expect(sizeOf({ counts: { d6: 2, d20: 1, d100: 1 }, modifier: 0, mode: 'advantage' })).toBe(6)
    const full: Pool = { ...emptyPool, counts: { d6: MAX_DICE } }
    expect([fits(full), fits(addDie(full, 'd6', 1))]).toEqual([true, false])
    expect(addDie(emptyPool, 'd6', -1).counts.d6).toBe(0)
  })
})
