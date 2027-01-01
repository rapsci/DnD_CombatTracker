/** Hörner und Rippen sind dieselbe Form: ein Strang, der sich biegt und zuläuft. */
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
  /** 1 = gleichmäßig gebogen wie eine Rippe, höher = rollt sich erst am Ende ein */
  curl?: number
  /** klein = bleibt lange dick und endet stumpf wie ein Knochen */
  taper?: number
}

const STEPS = 48

function strand({ x, y = 310, length, width, lean = 0, bend = 0, curl = 1, taper = 0.85 }: Strand): string {
  const left: string[] = []
  const right: string[] = []
  let px = x
  let py = y
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS
    const angle = lean + bend * t ** curl
    const half = (width / 2) * (1 - t) ** taper
    left.push(`${(px - Math.cos(angle) * half).toFixed(1)} ${(py - Math.sin(angle) * half).toFixed(1)}`)
    right.unshift(`${(px + Math.cos(angle) * half).toFixed(1)} ${(py + Math.sin(angle) * half).toFixed(1)}`)
    px += (Math.sin(angle) * length) / STEPS
    py -= (Math.cos(angle) * length) / STEPS
  }
  return `M${left.join(' ')} ${right.join(' ')}Z`
}

const strands = (list: Strand[]) => list.map(strand).join('')

interface Skull {
  /** Lage in der Szene */
  at: string
  bone: string
  /** Löcher, durch die man den Hintergrund sieht */
  gaps: string
}

/** Von der Seite, Schnauze nach rechts */
const DRAGON: Skull = {
  at: 'translate(72 76) rotate(-4) scale(1.15)',
  bone:
    'M30 120C35 85 70 62 110 58L130 44C145 60 160 70 178 78 210 90 240 92 260 95L277 80C282 95 300 104 312 120 318 132 314 142 306 146' +
    'L300 172 290 145 282 146 276 165 268 143 258 144 253 161 245 141 234 142 230 157 222 139 210 140 207 153 199 137 186 136' +
    'C170 134 158 140 150 150L140 178 112 182C96 160 84 150 60 150 44 146 32 136 30 120Z' +
    'M106 170C130 184 150 190 178 191L190 191 195 173 203 192 214 193 219 176 227 195 238 196 243 180 250 198 262 199 271 178 279 201' +
    'C285 208 280 216 268 218 220 224 170 222 130 208 112 200 102 186 106 170Z' +
    strands([
      { x: 84, y: 78, length: 190, width: 40, lean: -1.25, bend: 1.15 },
      { x: 50, y: 108, length: 125, width: 28, lean: -1.5, bend: 0.9 },
      { x: 52, y: 138, length: 70, width: 20, lean: -1.8, bend: 0.5 },
      { x: 124, y: 196, length: 62, width: 22, lean: -2, bend: 0.5 },
    ]),
  gaps:
    'M120 106C128 90 148 86 168 97 160 113 140 121 124 116ZM186 103C200 101 214 105 224 112 208 120 192 118 186 103Z' +
    'M270 110C280 107 292 113 297 122 286 126 274 121 270 110ZM78 112C86 104 98 102 106 106 102 120 90 128 80 126Z',
}

interface Half {
  /** blasse Ebene dahinter */
  far: string
  /** Boden samt allem, was direkt aus ihm wächst */
  ground: string
  skull?: Skull
}

/** Wirbelstacheln entlang der Bodenlinie, sie verbinden beide Hälften */
const spine = (from: number, heights: number[]) =>
  strands(heights.map((length, i) => ({ x: from + i * 46, y: 300, length, width: 34, lean: -0.15, bend: 0.8 })))

// Zwei Hälften zu je 700 x 300, die an den Bildschirmrändern hängen. Hohes steht außen, zur Mitte hin wird es flach.

const LEFT: Half = {
  far:
    'M0 300V196C120 184 260 206 380 228 500 250 600 262 700 266V300Z' +
    strands([0, 1, 2].map((i) => ({
      x: 500 + i * 58, length: 168 - i * 34, width: 22 - i * 2, lean: -0.45, bend: 2, taper: 0.4,
    }))),
  ground:
    'M0 300V214C40 206 84 214 122 232 160 250 190 254 262 254 330 254 380 250 430 254 520 262 610 274 700 276V300Z' +
    spine(486, [118, 104, 92, 80, 70]),
  skull: DRAGON,
}

const RIGHT: Half = {
  far:
    'M0 300V266C140 262 300 248 440 224 560 204 640 192 700 188V300Z' +
    strands([0, 1, 2, 3].map((i) => ({
      x: 672 - i * 84, length: 372 - i * 62, width: 28 - i * 3, lean: 0.3, bend: -2, taper: 0.4,
    }))),
  ground:
    'M0 300V276C90 276 170 272 250 264 310 258 350 254 400 256 470 258 540 250 600 238 640 230 672 226 700 224V300Z' +
    spine(16, [64, 60, 58, 58, 62, 68, 76, 86]) +
    strands([0, 1, 2, 3].map((i) => ({
      x: 708 - i * 84, length: 345 - i * 62, width: 42 - i * 5, lean: 0.25, bend: -1.9, taper: 0.45,
    }))),
}

const Side = ({ far, ground, skull }: Half) => (
  <svg viewBox="0 0 700 300">
    <path className="far" d={far} />
    {skull && (
      // Erst nach dem Filter ausgestanzt, sonst liefen die Löcher wieder zu
      <mask id="holes" maskUnits="userSpaceOnUse" x="-100" y="-200" width="900" height="600">
        <path fill="#fff" d="M-100-200H800V400H-100Z" />
        <path fill="#000" d={skull.gaps} transform={skull.at} />
      </mask>
    )}
    <g className="near" filter="url(#melt)" mask={skull && 'url(#holes)'}>
      <path d={ground} />
      {skull && <path d={skull.bone} transform={skull.at} />}
    </g>
  </svg>
)

/** Ein im Boden versunkenes Skelett an der Unterkante: liegt hinter allem und reagiert auf nichts. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <svg width="0" height="0">
        {/* Füllt die Winkel zwischen Knochen und Boden auf, damit alles eine Masse wird. Spitzen bleiben scharf. */}
        <filter id="melt" x="-10%" y="-40%" width="120%" height="150%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="7" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </svg>
      <Side {...LEFT} />
      <Side {...RIGHT} />
    </div>
  )
}
