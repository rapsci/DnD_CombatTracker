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
  bone: string
  /** Augenhöhlen, Nase und Risse, durch die der Glutschein zu sehen ist */
  gaps: string
}

/** Von der Seite, Schnauze nach rechts */
const DRAGON: Skull = {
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

/** Von vorn, ohne Unterkiefer */
const HUMAN: Skull = {
  bone:
    'M22 96C14 38 56 8 102 8S190 38 182 96C180 110 174 118 174 130L178 152C170 164 158 166 148 168L142 202 62 202 56 168C46 166 34 164 26 152L30 130C30 118 24 110 22 96Z',
  gaps:
    'M38 104C54 99 80 106 93 121 94 133 82 143 63 142 45 140 34 124 38 104ZM166 104C150 99 124 106 111 121 110 133 122 143 141 142 159 140 170 124 166 104Z' +
    'M102 134 90 159 99 163 102 155 105 163 114 159ZM73 178H76V200H73ZM87 176H90V200H87ZM101 176H104V200H101ZM115 176H118V200H115ZM129 178H132V200H129Z' +
    'M128 9 120 34 131 46 122 66 127 47 115 35Z',
}

/** Von vorn, mit eingerollten Hörnern */
const RAM: Skull = {
  bone:
    'M28 22C44 8 76 8 92 22 102 36 98 52 88 64L80 112C78 134 70 146 60 146S42 134 40 112L32 64C22 52 18 36 28 22Z' +
    strands([
      { x: 36, y: 26, length: 250, width: 36, lean: -1, bend: -4.6, curl: 1.25 },
      { x: 84, y: 26, length: 250, width: 36, lean: 1, bend: 4.6, curl: 1.25 },
    ]),
  gaps: 'M28 46 50 56 46 70 35 64ZM92 46 70 56 74 70 85 64ZM55 108 58 130 51 120ZM65 108 62 130 69 120Z',
}

interface Half {
  /** blasse Ebene dahinter */
  far: string
  ground: string
  /** wideOnly: am Handy überlappen sich die Hälften, dort fällt er weg */
  skulls: { skull: Skull; at: string; wideOnly?: boolean }[]
}

// Zwei Hälften zu je 700 x 300, die an den Bildschirmrändern hängen. Hohes steht außen, zur Mitte hin wird es flach.

const LEFT: Half = {
  far:
    'M0 300V216C110 200 230 214 340 236 470 258 590 276 700 282V300Z' +
    strands([1, 2, 3, 4, 5].map((i) => ({
      x: 378 + i * 50, length: 232 - i * 31, width: 23 - i * 2, lean: -0.45, bend: 2, taper: 0.4,
    }))),
  ground: 'M0 300V254C80 244 150 250 230 262 330 274 450 276 560 284 620 288 660 288 700 289V300Z',
  skulls: [
    { skull: DRAGON, at: 'translate(104 30) rotate(-5) scale(1.12)' },
    { skull: HUMAN, at: 'translate(486 226) rotate(-14) scale(0.34)' },
  ],
}

const RIGHT: Half = {
  far:
    'M0 300V284C160 278 330 258 460 236 560 218 640 206 700 202V300Z' +
    strands([0, 1, 2, 3, 4].map((i) => ({
      x: 712 - i * 84, length: 430 - i * 70, width: 32 - i * 3, lean: 0.3, bend: -2, taper: 0.4,
    }))),
  ground: 'M0 300V289C140 288 260 284 360 276 460 266 540 250 620 244 660 242 680 244 700 246V300Z',
  skulls: [
    { skull: RAM, at: 'translate(296 172) rotate(-10) scale(0.78)', wideOnly: true },
    { skull: HUMAN, at: 'translate(500 76) rotate(8) scale(0.94)' },
  ],
}

const Side = ({ far, ground, skulls }: Half) => (
  <svg viewBox="0 0 700 300">
    <path className="far" d={far} />
    {skulls.map(({ skull, at, wideOnly }) => (
      <g key={at} transform={at} className={wideOnly ? 'wide-only' : undefined}>
        <path className="near" d={skull.bone} />
        <path className="gaps" d={skull.gaps} />
      </g>
    ))}
    <path className="near" d={ground} />
  </svg>
)

/** Halb versunkene Schädel und Rippen an der Unterkante: liegen hinter allem und reagieren auf nichts. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <Side {...LEFT} />
      <Side {...RIGHT} />
    </div>
  )
}
