/** Hörner, Klauen, Stacheln und Tentakel sind alle dieselbe Form: ein Strang, der sich biegt und spitz zuläuft. */
interface Strand {
  x: number
  /** Ansatzpunkt, ohne Angabe unter der Unterkante */
  y?: number
  length: number
  width: number
  /** Startrichtung: 0 = senkrecht nach oben, positiv = nach rechts (Bogenmaß) */
  lean?: number
  /** gesamte Biegung bis zur Spitze (Bogenmaß) */
  bend?: number
  /** 1 = gleichmäßig gebogen wie ein Horn, höher = rollt sich erst am Ende ein wie ein Tentakel */
  curl?: number
}

const STEPS = 48

function strand({ x, y = 310, length, width, lean = 0, bend = 0, curl = 1 }: Strand): string {
  const left: string[] = []
  const right: string[] = []
  let px = x
  let py = y
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS
    const angle = lean + bend * t ** curl
    const half = (width / 2) * (1 - t) ** 0.85
    left.push(`${(px - Math.cos(angle) * half).toFixed(1)} ${(py - Math.sin(angle) * half).toFixed(1)}`)
    right.unshift(`${(px + Math.cos(angle) * half).toFixed(1)} ${(py + Math.sin(angle) * half).toFixed(1)}`)
    px += (Math.sin(angle) * length) / STEPS
    py -= (Math.cos(angle) * length) / STEPS
  }
  return `M${left.join(' ')} ${right.join(' ')}Z`
}

interface Layer { body: string; strands: Strand[] }
interface Half { far: Layer; near: Layer; eyes: string }

// Zwei Hälften zu je 700 x 300, die an den Bildschirmrändern hängen. Hohes steht außen, zur Mitte hin wird es flach.

/** Gehörnter Schädel, dahinter ein Rücken voller Stacheln, davor Klauen */
const HORNED: Half = {
  far: {
    body: 'M0 300V210C90 190 190 190 300 214 430 242 560 272 700 280V300Z',
    strands: Array.from({ length: 11 }, (_, i) => ({
      x: 262 + i * 38, y: 226 + i * 6.5, length: 118 - i * 8.5, width: 40 - i * 2, lean: 0.12 + i * 0.03, bend: 0.55,
    })),
  },
  near: {
    body: 'M0 300V262C40 250 70 246 88 232 92 196 122 172 160 172S228 196 232 232C260 262 330 270 420 276 520 284 620 286 700 288V300Z',
    strands: [
      { x: 112, y: 206, length: 225, width: 50, lean: -1.25, bend: 2.15 },
      { x: 208, y: 206, length: 225, width: 50, lean: 1.25, bend: -2.15 },
      { x: 140, y: 184, length: 46, width: 20, lean: -0.3, bend: 0.3 },
      { x: 160, y: 182, length: 58, width: 22 },
      { x: 180, y: 184, length: 46, width: 20, lean: 0.3, bend: -0.3 },
      ...[330, 366, 402, 436].map((x, i) => ({ x, length: 92 - Math.abs(i - 1) * 14, width: 30, lean: -0.35, bend: 1.5 })),
    ],
  },
  eyes: 'M118 218 150 232C140 240 124 236 118 218ZM202 218 170 232C180 240 196 236 202 218Z',
}

/** Tentakel, die sich zur Mitte hin einrollen, aus einer Masse mit vielen Augen */
const TENTACLED: Half = {
  far: {
    body: 'M0 300V282C160 274 330 250 460 222 560 200 640 190 700 188V300Z',
    strands: [
      { x: 668, length: 430, width: 64, lean: -0.05, bend: -4.6, curl: 2.4 },
      { x: 505, length: 330, width: 46, lean: 0.3, bend: -4.4, curl: 2.2 },
      { x: 335, length: 200, width: 32, lean: 0.25, bend: -4.2, curl: 2 },
    ],
  },
  near: {
    body: 'M0 300V288C140 286 260 282 350 272 450 260 520 236 590 228 640 224 680 230 700 236V300Z',
    strands: [
      { x: 590, length: 400, width: 62, lean: -0.3, bend: 5, curl: 2.6 },
      { x: 690, length: 300, width: 54, lean: -0.2, bend: -4.6, curl: 2.2 },
      { x: 425, length: 265, width: 42, lean: -0.25, bend: -4.5, curl: 2.3 },
      { x: 290, length: 165, width: 30, lean: 0.1, bend: 4.4, curl: 2.1 },
      { x: 180, length: 100, width: 22, lean: -0.1, bend: -4.2, curl: 2 },
    ],
  },
  eyes: 'M520 262C532 250 548 250 560 262 548 268 532 268 520 262ZM612 250C628 236 648 236 664 250 648 258 628 258 612 250ZM580 282C588 274 600 274 608 282 600 286 588 286 580 282Z',
}

const Side = ({ far, near, eyes }: Half) => (
  <svg viewBox="0 0 700 300">
    <path className="far" d={far.body + far.strands.map(strand).join('')} />
    <path className="near" d={near.body + near.strands.map(strand).join('')} />
    <path className="eyes" d={eyes} />
  </svg>
)

/** Abstrakte Monsterformen an der Unterkante: liegen hinter allem und reagieren auf nichts. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <Side {...HORNED} />
      <Side {...TENTACLED} />
    </div>
  )
}
