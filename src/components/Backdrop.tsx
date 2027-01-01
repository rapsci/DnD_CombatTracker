import icons from '../data/icons.json'
import type { IconName } from './Icon'

interface Prop {
  icon: IconName
  /** Mitte */
  x: number
  /** Unterkante, etwas unter der Bodenlinie */
  y: number
  size: number
  flip?: boolean
  turn?: number
  /** Am Handy überlappen sich die Hälften, dort fällt es weg */
  wideOnly?: boolean
}

interface Layer { ground: string; props: Prop[] }

// Zwei Hälften zu je 700 x 300, die an den Bildschirmrändern hängen. Hohes steht außen, zur Mitte hin wird es flach.
const MONSTER_SIDE: { far: Layer; near: Layer } = {
  far: {
    ground: 'M0 205 60 196 130 212 210 206 290 226 380 232 470 246 560 244 640 256 700 254V300H0Z',
    props: [
      { icon: 'deadTree', x: 372, y: 242, size: 128 },
      { icon: 'ruins', x: 585, y: 262, size: 100, wideOnly: true },
    ],
  },
  near: {
    ground: 'M0 236 50 230 110 240 180 238 250 254 330 262 410 260 500 272 590 268 700 278V300H0Z',
    props: [
      { icon: 'serpent', x: 128, y: 252, size: 245 },
      { icon: 'spears', x: 290, y: 272, size: 92 },
      { icon: 'tombstone', x: 405, y: 268, size: 46 },
      { icon: 'greatsword', x: 478, y: 264, size: 78, turn: 52, wideOnly: true },
      { icon: 'skeletalHand', x: 655, y: 280, size: 40, wideOnly: true },
    ],
  },
}

const PARTY_SIDE: { far: Layer; near: Layer } = {
  far: {
    ground: 'M0 254 80 258 160 246 250 242 330 226 420 214 500 196 590 190 700 176V300H0Z',
    props: [
      { icon: 'deadTree', x: 250, y: 252, size: 120, flip: true },
      { icon: 'tower', x: 610, y: 200, size: 185 },
    ],
  },
  near: {
    ground: 'M0 278 90 270 170 274 260 262 330 250 400 238 480 234 560 222 640 224 700 214V300H0Z',
    props: [
      { icon: 'tombstone', x: 120, y: 280, size: 38, wideOnly: true },
      { icon: 'spears', x: 205, y: 280, size: 62, flip: true, wideOnly: true },
      { icon: 'archer', x: 345, y: 252, size: 104, flip: true },
      { icon: 'pikeman', x: 436, y: 242, size: 124, flip: true },
      { icon: 'cultist', x: 512, y: 234, size: 104 },
      { icon: 'banner', x: 610, y: 228, size: 170 },
    ],
  },
}

const place = ({ x, y, size, flip, turn = 0 }: Prop) =>
  `translate(${x} ${y - size / 2}) rotate(${turn}) scale(${((flip ? -1 : 1) * size) / 512} ${size / 512}) translate(-256 -256)`

const Side = ({ far, near }: { far: Layer; near: Layer }) => (
  <svg viewBox="0 0 700 300">
    {([['far', far], ['near', near]] as const).map(([depth, { ground, props }]) => (
      <g key={depth} className={depth}>
        <path d={ground} />
        {props.map((p) => <path key={p.icon} className={p.wideOnly ? 'wide-only' : undefined} d={icons[p.icon]} transform={place(p)} />)}
      </g>
    ))}
  </svg>
)

/** Monster links, Party rechts: liegt hinter allem und reagiert auf nichts. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <Side {...MONSTER_SIDE} />
      <Side {...PARTY_SIDE} />
    </div>
  )
}
