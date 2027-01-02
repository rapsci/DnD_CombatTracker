import { describe, expect, it } from 'vitest'
import { heightOf, lying, rotate, SOLIDS, type SolidName } from './solids'
import { RATE, trayFor, tumble, type Body, type Pose } from './tumble'

const names = Object.keys(SOLIDS) as SolidName[]

/** Gleiche Folge bei gleichem Start, damit ein Fehler sich wiederholen lässt */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32
  return seed / 2 ** 32
}

const topOf = (solid: SolidName, { turn }: Pose) => {
  const heights = SOLIDS[solid].faces.map((f) => rotate(turn, f.normal)[2])
  return { face: heights.indexOf(Math.max(...heights)), height: Math.max(...heights) }
}

function check(bodies: Body[], path: Pose[][], tray: { width: number; height: number }) {
  const end = path[path.length - 1]
  end.forEach((pose, i) => {
    const top = topOf(bodies[i].solid, pose)
    expect(top.face).toBe(bodies[i].face)
    expect(top.height).toBeCloseTo(1, 5)
    expect(pose.hop).toBe(0)
    expect(pose.x).toBeGreaterThanOrEqual(1)
    expect(pose.x).toBeLessThanOrEqual(tray.width - 1)
    expect(pose.y).toBeGreaterThanOrEqual(1)
    expect(pose.y).toBeLessThanOrEqual(tray.height - 1)
    for (const other of end.slice(i + 1)) expect(Math.hypot(other.x - pose.x, other.y - pose.y)).toBeGreaterThan(2)
  })
}

describe('solids', () => {
  it('have as many faces as numbers', () => {
    expect(names.map((n) => SOLIDS[n].faces.length)).toEqual([4, 6, 8, 10, 12, 20, 10])
    for (const n of names) {
      expect(new Set(SOLIDS[n].faces.map((f) => f.label)).size).toBe(SOLIDS[n].faces.length)
      expect(new Set(SOLIDS[n].faces.map((f) => f.corners.length)).size).toBe(1)
    }
  })

  it('carry matching numbers on opposite faces', () => {
    for (const n of names.filter((n) => n !== 'd4')) {
      const { faces } = SOLIDS[n]
      faces.forEach((f, i) => {
        const back = faces[faces.length - 1 - i]
        f.normal.forEach((v, k) => expect(v + back.normal[k]).toBeCloseTo(0, 5))
      })
    }
  })

  it('lie flat with any number on top, the right way up', () => {
    for (const n of names) {
      SOLIDS[n].faces.forEach((f, i) => {
        const turn = lying(n, i)
        expect(rotate(turn, f.normal)[2]).toBeCloseTo(1, 5)
        expect(rotate(turn, f.up)[1]).toBeCloseTo(1, 5)
        expect(heightOf(n, turn)).toBeGreaterThan(0.3)
      })
    }
  })
})

describe('tumble', () => {
  it('ends with the rolled numbers on top, inside the tray and apart', () => {
    for (const [width, height] of [[336, 260], [320, 220], [700, 420]]) {
      for (const count of [1, 2, 7, 13, 20]) {
        for (let seed = 1; seed <= 12; seed++) {
          const random = seeded(seed * 7919 + count)
          const tray = trayFor(count, width, height)
          const bodies = Array.from({ length: count }, (_, i): Body => {
            const solid = names[(i + seed) % names.length]
            return { solid, face: Math.floor(random() * SOLIDS[solid].faces.length) }
          })
          const path = tumble(bodies, tray, random)
          check(bodies, path, tray)
          expect(path.length / RATE).toBeGreaterThan(0.8)
          expect(path.length / RATE).toBeLessThan(3.5)
        }
      }
    }
  })

  it('rolls one die again without moving the others', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = seeded(seed * 104729)
      const tray = trayFor(20, 336, 260)
      const bodies = Array.from({ length: 20 }, (): Body => ({ solid: 'd6', face: 0 }))
      const before = tumble(bodies, tray, random).at(-1)!
      const again = bodies.map((b, i): Body => ({ ...b, face: i === 3 ? 4 : 0, rest: before[i], fixed: i !== 3 }))
      const path = tumble(again, tray, random)
      check(again, path, tray)
      expect(path.length / RATE).toBeLessThan(3)
      for (const step of path) expect(step.filter((_, i) => i !== 3)).toEqual(before.filter((_, i) => i !== 3))
    }
  })
})
