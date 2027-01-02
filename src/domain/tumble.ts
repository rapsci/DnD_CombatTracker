import { inverse, lying, multiply, STILL, turnBy, type SolidName, type Turn } from './solids'

/** Lage eines Würfels. Einheit ist sein Radius, die linke untere Ecke des Tabletts ist 0/0. */
export interface Pose {
  x: number
  y: number
  /** Abstand zum Boden */
  hop: number
  turn: Turn
}

export interface Body {
  solid: SolidName
  face: number
  /** Lage vor dem Wurf */
  rest?: Pose
  /** liegt schon und bleibt liegen */
  fixed?: boolean
}

export interface Tray { width: number; height: number }

/** Schritte je Sekunde */
export const RATE = 120
const STEP = 1 / RATE
const LONGEST = 5 * RATE
const GRAVITY = 70
const FRICTION = 13
const BOUNCE = 0.42
/** Abstand zweier liegender Würfel, zwei Radien und etwas Luft */
const APART = 2.04
/** So schnell rutschen Würfel auseinander, die sich am Ende noch berühren */
const PUSH = 0.25

interface Moving {
  x: number; y: number; hop: number
  vx: number; vy: number; vz: number
  /** Drehgeschwindigkeit */
  spin: [number, number, number]
  turn: Turn
  fixed: boolean
  /** Ein neu geworfener Würfel fliegt über die anderen hinweg, bis er aufkommt */
  flying: boolean
  /** ist ganz im Tablett, ab dann hält ihn auch der vordere Rand */
  inside: boolean
}

/**
 * Die ganze Bahn eines Wurfs: je Schritt die Lage aller Würfel. Was oben liegt, steht vorher fest. Die Bahn bestimmt nur
 * die Drehung, daraus folgt die Lage am Anfang, mit der genau diese Seite oben landet.
 */
export function tumble(bodies: Body[], tray: Tray, random: () => number = Math.random): Pose[][] {
  const between = (a: number, b: number) => a + (b - a) * random()
  const movers = launch(bodies, tray, between)
  const free = movers.filter((m) => !m.fixed)

  const steps: Pose[][] = []
  const note = () => steps.push(movers.map(({ x, y, hop, turn }) => ({ x, y, hop, turn })))
  note()
  while (steps.length < LONGEST) {
    for (const m of free) move(m, tray)
    const touching = collide(movers, tray)
    note()
    if (!touching && free.every((m) => !m.flying && m.inside && !m.hop && !m.vx && !m.vy)) break
  }

  const ends = bodies.map((b, i) => {
    const turned = steps[steps.length - 1][i].turn
    return multiply(inverse(turned), lying(b.solid, b.face, between(-0.35, 0.35)))
  })
  return steps.map((poses) => poses.map((pose, i) =>
    (bodies[i].fixed ? bodies[i].rest! : { ...pose, turn: multiply(pose.turn, ends[i]) })))
}

function launch(bodies: Body[], { width, height }: Tray, between: (a: number, b: number) => number): Moving[] {
  const still = { vx: 0, vy: 0, vz: 0, spin: [0, 0, 0] as [number, number, number], turn: STILL }
  const count = bodies.filter((b) => !b.rest).length
  const perRow = Math.max(1, Math.min(count, Math.floor((width - 0.6) / 2.2)))
  const rows = Math.ceil(count / perRow)
  const aim = between(-0.25, 0.25)
  let index = 0
  return bodies.map((b): Moving => {
    if (b.fixed) return { ...still, x: b.rest!.x, y: b.rest!.y, hop: 0, fixed: true, flying: false, inside: true }
    const spin: [number, number, number] = [between(-16, -6), between(-9, 9), between(-7, 7)]
    if (b.rest) {
      // Landet dort, wo er lag, denn dort ist sicher Platz
      const time = 0.42
      const from = { x: between(0.3, 0.7) * width, y: -2 }
      const vz = between(6, 9)
      return {
        ...from, hop: (GRAVITY * time * time) / 2 - vz * time, vz, vx: (b.rest.x - from.x) / time, vy: (b.rest.y - from.y) / time,
        spin, turn: STILL, fixed: false, flying: true, inside: false,
      }
    }
    // Aus der Hand des DM: in Reihen vor dem vorderen Rand
    const row = Math.floor(index / perRow)
    const inRow = Math.min(perRow, count - row * perRow)
    const x = width / 2 + ((index % perRow) - (inRow - 1) / 2) * 2.2
    index++
    const way = rows * 2.2 + height * between(1.3, 1.9)
    const speed = Math.sqrt(2 * FRICTION * way)
    return {
      x, y: -1.5 - row * 2.2, hop: between(0.6, 1.8), vz: between(0, 5),
      vx: speed * (aim + between(-0.2, 0.2)), vy: speed, spin, turn: STILL, fixed: false, flying: false, inside: false,
    }
  })
}

function move(m: Moving, { width, height }: Tray) {
  m.vz -= GRAVITY * STEP
  m.hop += m.vz * STEP
  if (m.hop <= 0) {
    m.hop = 0
    if (m.flying) {
      m.flying = false
      m.inside = true
      m.vx *= 0.45
      m.vy *= 0.45
    }
    m.vz = m.vz < -3.5 ? -m.vz * BOUNCE : 0
  }
  m.x += m.vx * STEP
  m.y += m.vy * STEP
  if (m.y >= 1) m.inside = true

  const speed = Math.hypot(m.vx, m.vy)
  if (m.hop === 0) {
    // Am Boden rollt er, die Drehung folgt der Bewegung
    const grip = m.vz > 0 ? 0.5 : 0.3
    const goal = [-m.vy / 0.85, m.vx / 0.85, 0]
    m.spin = m.spin.map((s, i) => s + (goal[i] - s) * (i === 2 ? 0.05 : grip)) as Moving['spin']
    const slower = Math.max(0, speed - FRICTION * STEP)
    if (speed) {
      m.vx *= slower / speed
      m.vy *= slower / speed
    }
    if (!slower) m.spin = [0, 0, 0]
  }
  // Wer vor dem Rand ausgebremst wurde, rollt trotzdem hinein
  if (!m.inside && !m.flying) m.vy = Math.max(m.vy, 9)
  m.turn = multiply(turnBy([m.spin[0] * STEP, m.spin[1] * STEP, m.spin[2] * STEP]), m.turn)

  if (m.flying) return
  if (m.x < 1 || m.x > width - 1) {
    if (m.x < 1 === m.vx < 0) m.vx *= -0.6
    m.x = Math.min(Math.max(m.x, 1), width - 1)
  }
  if (m.y > height - 1 || (m.inside && m.y < 1)) {
    if (m.y < 1 === m.vy < 0) m.vy *= -0.6
    m.y = Math.min(Math.max(m.y, 1), height - 1)
  }
}

/** Schiebt Würfel auseinander und überträgt den Stoß. Meldet, ob am Ende noch zwei zu nah beieinander sind. */
function collide(movers: Moving[], { width, height }: Tray): boolean {
  let touching = false
  movers.forEach((a, i) => movers.slice(i + 1).forEach((b) => {
    if ((a.fixed && b.fixed) || a.flying || b.flying) return
    let dx = b.x - a.x
    const dy = b.y - a.y
    if (!dx && !dy) dx = 0.01
    const distance = Math.hypot(dx, dy)
    if (distance >= APART) return
    if (distance < APART - 0.03) touching = true
    const nx = dx / distance
    const ny = dy / distance
    const weight = a.fixed || b.fixed ? 1 : 0.5
    const gap = (APART - distance) * weight * PUSH
    const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
    const hit = into > 0 ? into * weight * 1.6 : 0
    for (const [m, sign] of [[a, -1], [b, 1]] as const) {
      if (m.fixed) continue
      m.x += nx * gap * sign
      m.y += ny * gap * sign
      m.vx += nx * hit * sign
      m.vy += ny * hit * sign
      m.x = Math.min(Math.max(m.x, 1), width - 1)
      if (m.inside) m.y = Math.min(Math.max(m.y, 1), height - 1)
    }
  }))
  return touching
}

/** Größe des Tabletts in Würfelradien und der Radius in Pixeln: wenige Würfel sind groß, viele haben Platz */
export function trayFor(count: number, width: number, height: number): Tray & { unit: number } {
  const unit = Math.min(54, height / 4.4, Math.sqrt((width * height) / (Math.max(1, count) * 9.5)))
  return { unit, width: width / unit, height: height / unit }
}
