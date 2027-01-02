/**
 * Die Körper der Würfel und der Blick auf sie. x zeigt nach rechts, y vom DM weg, z nach oben.
 * Jeder Körper passt in eine Kugel mit Radius 1.
 */
export type Vec = [x: number, y: number, z: number]
/** Drehung als Quaternion */
export type Turn = [x: number, y: number, z: number, w: number]

export type SolidName = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20' | 'tens'

interface Face {
  corners: Vec[]
  normal: Vec
  center: Vec
  /** wohin die Oberkante der Zahl zeigt */
  up: Vec
  /** größter Kreis um die Mitte, der in die Fläche passt */
  inner: number
  label: string
}

export interface Solid {
  corners: Vec[]
  /** in der Reihenfolge der Zahlen */
  faces: Face[]
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: Vec, f: number): Vec => [a[0] * f, a[1] * f, a[2] * f]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const length = (a: Vec) => Math.hypot(...a)
const unit = (a: Vec): Vec => scale(a, 1 / length(a))

export const multiply = ([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
]
export const inverse = ([x, y, z, w]: Turn): Turn => [-x, -y, -z, w]
export const STILL: Turn = [0, 0, 0, 1]

/** Drehung um einen Vektor, seine Länge ist der Winkel */
export function turnBy(v: Vec): Turn {
  const angle = length(v)
  if (angle < 1e-9) return STILL
  return [...scale(v, Math.sin(angle / 2) / angle), Math.cos(angle / 2)]
}

export function rotate([x, y, z, w]: Turn, v: Vec): Vec {
  const t = scale(cross([x, y, z], v), 2)
  return add(add(v, scale(t, w)), cross([x, y, z], t))
}

const signs = [1, -1]
const PHI = (1 + Math.sqrt(5)) / 2

/** Je zwei Ecken im Wechsel über und unter der Mitte, so hoch, dass die zehn Drachenvierecke eben sind */
function kiteCorners(): Vec[] {
  const cos = Math.cos(Math.PI / 5)
  const low = (1 - cos) / (1 + cos)
  const ring = Array.from({ length: 10 }, (_, i): Vec => {
    const angle = (i * Math.PI) / 5
    return [Math.cos(angle), Math.sin(angle), i % 2 ? low : -low]
  })
  return [[0, 0, 1], [0, 0, -1], ...ring]
}

const CORNERS: Record<Exclude<SolidName, 'tens'>, Vec[]> = {
  d4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  d6: signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec => [x, y, z]))),
  d8: signs.flatMap((s): Vec[] => [[s, 0, 0], [0, s, 0], [0, 0, s]]),
  d10: kiteCorners(),
  d12: [
    ...signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec => [x, y, z]))),
    ...signs.flatMap((a) => signs.flatMap((b): Vec[] =>
      [[0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [a * PHI, 0, b / PHI]])),
  ],
  d20: signs.flatMap((a) => signs.flatMap((b): Vec[] => [[0, a, b * PHI], [a, b * PHI, 0], [a * PHI, 0, b]])),
}

/** Alle Seitenflächen: Ebenen durch drei Ecken, auf deren einer Seite keine weitere liegt */
function facesOf(corners: Vec[]): Omit<Face, 'label'>[] {
  const found: Omit<Face, 'label'>[] = []
  corners.forEach((a, i) => corners.slice(i + 1).forEach((b, j) => corners.slice(i + j + 2).forEach((c) => {
    let normal = unit(cross(sub(b, a), sub(c, a)))
    if (dot(normal, a) < 0) normal = scale(normal, -1)
    const level = dot(normal, a)
    if (corners.some((p) => dot(normal, p) > level + 1e-6) || found.some((f) => dot(f.normal, normal) > 1 - 1e-6)) return
    const on = corners.filter((p) => dot(normal, p) > level - 1e-6)
    const middle = scale(on.reduce(add), 1 / on.length)
    const right = unit(sub(on[0], middle))
    const side = cross(normal, right)
    const angle = (p: Vec) => Math.atan2(dot(sub(p, middle), side), dot(sub(p, middle), right))
    found.push(describe(on.sort((p, q) => angle(p) - angle(q)), normal))
  })))
  return found
}

function describe(corners: Vec[], normal: Vec): Omit<Face, 'label'> {
  // Schwerpunkt der Fläche, beim Drachenviereck liegt er nicht in der Mitte der Ecken
  let center: Vec = [0, 0, 0]
  let area = 0
  for (let i = 1; i < corners.length - 1; i++) {
    const part = length(cross(sub(corners[i], corners[0]), sub(corners[i + 1], corners[0])))
    area += part
    center = add(center, scale(add(add(corners[0], corners[i]), corners[i + 1]), part / 3))
  }
  center = scale(center, 1 / area)
  const far = corners.map((p) => length(sub(p, center)))
  const isSquare = corners.length === 4 && Math.max(...far) - Math.min(...far) < 1e-6
  const top = isSquare ? scale(add(corners[0], corners[1]), 0.5) : corners[far.indexOf(Math.max(...far))]
  const inner = Math.min(...corners.map((p, i) => {
    const edge = unit(sub(corners[(i + 1) % corners.length], p))
    return length(cross(sub(center, p), edge))
  }))
  return { corners, normal, center, up: unit(sub(top, center)), inner }
}

function build(name: SolidName): Solid {
  const source = CORNERS[name === 'tens' ? 'd10' : name]
  const corners = source.map((p) => scale(p, 1 / Math.max(...source.map(length))))
  const left = facesOf(corners)
  const size = left.length
  const faces: Face[] = Array(size)
  const put = (i: number, face: Omit<Face, 'label'>) => {
    faces[i] = { ...face, label: name === 'd10' ? `${i}` : name === 'tens' ? `${i}0` : `${i + 1}` }
  }
  // Gegenüber liegt immer die Gegenzahl, niedrig und hoch wechseln sich ab. Nur der d4 hat keine gegenüberliegenden Seiten.
  for (let i = 0; left.length; i++) {
    const face = left.shift()!
    const back = left.findIndex((f) => dot(f.normal, face.normal) < -1 + 1e-6)
    const at = i % 2 && back >= 0 ? size - 1 - i : i
    put(at, face)
    if (back >= 0) put(size - 1 - at, left.splice(back, 1)[0])
  }
  return { corners, faces }
}

export const SOLIDS: Record<SolidName, Solid> = {
  d4: build('d4'), d6: build('d6'), d8: build('d8'), d10: build('d10'), d12: build('d12'), d20: build('d20'), tens: build('tens'),
}

/** Diese Seite liegt oben, ihre Zahl ist um `angle` gegen den Uhrzeigersinn verdreht */
export function lying(name: SolidName, face: number, angle = 0): Turn {
  const { normal, up } = SOLIDS[name].faces[face]
  // kürzeste Drehung der Seite nach oben, danach um die Hochachse
  const axis = cross(normal, [0, 0, 1])
  const tilt = Math.acos(Math.max(-1, Math.min(1, normal[2])))
  const raise = length(axis) > 1e-9 ? turnBy(scale(unit(axis), tilt)) : normal[2] > 0 ? STILL : turnBy([Math.PI, 0, 0])
  const [x, y] = rotate(raise, up)
  return multiply(turnBy([0, 0, Math.PI / 2 - Math.atan2(y, x) + angle]), raise)
}

/** So hoch liegt die Mitte über dem Boden, wenn der Körper ihn gerade berührt */
export const heightOf = (name: SolidName, turn: Turn): number =>
  -Math.min(...SOLIDS[name].corners.map((p) => rotate(turn, p)[2]))

/** Der Blick fällt leicht von vorn auf das Tablett, sonst sähe ein d6 aus wie ein Quadrat. Ohne Perspektive. */
const TILT = 0.31
export const FLAT = Math.cos(TILT)
const RISE = Math.sin(TILT)
const VIEWER: Vec = [0, -RISE, FLAT]
const LIGHT = unit([-0.45, 0.35, 1])

/** Ort auf dem Bild, y nach unten */
export const project = ([x, y, z]: Vec): [number, number] => [x, -(y * FLAT + z * RISE)]

export interface FaceView {
  points: [number, number][]
  /** 0 = im Schatten, 1 = im vollen Licht */
  light: number
  label: string
  size: number
  /** Abbildung der Zahl auf die Fläche wie in canvas.transform, null = zu schräg zum Lesen */
  text: [number, number, number, number, number, number] | null
}

/** Umriss des Schattens auf dem Boden, von dem Punkt unter der Mitte aus. `height` ist die Höhe der Mitte. */
export function shadowOf(name: SolidName, turn: Turn, height: number): [number, number][] {
  // Der d4 zeigt die Zahl auf der Fläche oben, stünde also auf der Spitze. Mit kurzem Schatten sieht man das nicht.
  const reach = name === 'd4' ? 0.08 : 0.26
  const points = SOLIDS[name].corners.map((corner) => {
    const [x, y, z] = rotate(turn, corner)
    const above = z + height
    return project([x + above * reach, y - above * reach, 0])
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  // konvexe Hülle, erst die eine, dann die andere Hälfte
  const half = (list: [number, number][]) => {
    const line: [number, number][] = []
    for (const p of list) {
      while (line.length > 1) {
        const [a, b] = line.slice(-2)
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        line.pop()
      }
      line.push(p)
    }
    return line.slice(0, -1)
  }
  return [...half(points), ...half([...points].reverse())]
}

/** Die sichtbaren Seiten, von der Mitte des Körpers aus */
export function viewOf(name: SolidName, turn: Turn): FaceView[] {
  return SOLIDS[name].faces.flatMap(({ corners, normal, center, up, inner, label }) => {
    const n = rotate(turn, normal)
    const facing = dot(n, VIEWER)
    if (facing < 0.01) return []
    const top = rotate(turn, up)
    const [a, b] = project(cross(top, n))
    const [c, d] = project(scale(top, -1))
    const [x, y] = project(rotate(turn, center))
    return [{
      points: corners.map((p) => project(rotate(turn, p))),
      light: Math.max(0, dot(n, LIGHT)),
      label,
      size: inner * (label.length > 1 ? 1.2 : 1.45),
      text: facing > 0.3 ? [a, b, c, d, x, y] : null,
    }]
  })
}
