import { useEffect, useLayoutEffect, useRef } from 'react'
import { isDropped, solidsOf, type Throw } from '../domain/dice'
import { heightOf, lying, project, shadowOf, SOLIDS, viewOf, type SolidName } from '../domain/solids'
import { RATE, trayFor, tumble, type Body, type Pose, type Tray } from '../domain/tumble'

const FONT = "'Grenze Gotisch Variable', serif"
/** Farbe im Schatten und im Licht, Kante und Zahl. Die Zehner vom d100 sind dunkel, damit man sie nicht verwechselt. */
const BONE = { dark: [122, 103, 76], bright: [245, 234, 210], edge: '#fff8e6', ink: '#3b130f' }
const BLOOD = { dark: [66, 17, 15], bright: [168, 46, 40], edge: '#d1685c', ink: '#fff0dc' }
const materialOf = (solid: SolidName) => (solid === 'tens' ? BLOOD : BONE)

const colorOf = (solid: SolidName, light: number) => {
  const { dark, bright } = materialOf(solid)
  return `rgb(${dark.map((v, i) => Math.round(v + (bright[i] - v) * light ** 1.3)).join(' ')})`
}

interface Piece { die: number; solid: SolidName; faded: boolean }
interface Scene { tray: Tray & { unit: number }; pieces: Piece[]; poses: Pose[] }

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Längste Zeit zwischen zwei Bildern, in Millisekunden. Stockt es doch einmal, geht es danach dort weiter statt zu springen. */
const LONGEST_GAP = 34

/**
 * Was der Browser zum ersten Mal zeichnet, muss die Grafikkarte erst vorbereiten, der erste Wurf ruckelte dadurch. Deshalb
 * laufen alle Würfel nach dem Öffnen einmal unsichtbar, groß und klein. Gibt zurück, womit man es abbricht.
 */
function rehearse(node: HTMLCanvasElement): () => void {
  const solids = Object.keys(SOLIDS) as SolidName[]
  const scenes = [solids.length, 20].flatMap((count) => {
    const pieces = Array.from({ length: count }, (_, i): Piece => ({ die: i, solid: solids[i % solids.length], faded: i % 5 === 4 }))
    const tray = trayFor(count, node.clientWidth, node.clientHeight)
    const path = tumble(pieces.map(({ solid }, i): Body => ({ solid, face: i % SOLIDS[solid].faces.length })), tray)
    return [0.1, 0.25, 0.4, 0.6, 0.8, 1].map((part): Scene => ({ tray, pieces, poses: path[Math.floor((path.length - 1) * part)] }))
  })
  // nicht ganz 0, sonst ließe der Browser das Zeichnen womöglich aus
  node.style.opacity = '0.001'
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    node.style.opacity = ''
  }
  const tick = () => {
    const scene = scenes.shift()
    draw(node, scene ?? null)
    if (scene) frame = requestAnimationFrame(tick)
    else stop()
  }
  frame = requestAnimationFrame(tick)
  return stop
}

interface Props {
  /** null = noch nichts geworfen */
  thrown: Throw | null
  rolling: boolean
  onSettled: () => void
  onPick: (id: number) => void
}

/** Das Tablett. Für Screenreader und Tastatur stehen dieselben Würfel darunter als Buttons. */
export function DiceTray({ thrown, rolling, onSettled, onPick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene | null>(null)
  const settled = useRef(onSettled)
  /** bricht die Probe ab */
  const stopRehearsal = useRef(() => {})
  useLayoutEffect(() => {
    settled.current = onSettled
  })

  useEffect(() => {
    const node = canvas.current!
    const redraw = () => draw(node, scene.current)
    const observer = new ResizeObserver(redraw)
    observer.observe(node)
    // Ohne die Schrift stünden die ersten Zahlen in einer anderen da
    let closed = false
    void document.fonts.load(`600 20px ${FONT}`, '0123456789').then(() => {
      if (closed) return
      if (scene.current || reducedMotion()) redraw()
      else stopRehearsal.current = rehearse(node)
    })
    return () => {
      closed = true
      stopRehearsal.current()
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const node = canvas.current!
    if (!thrown) return
    stopRehearsal.current()
    const pieces = thrown.dice.flatMap((die) =>
      solidsOf(die.kind).map((solid): Piece => ({ die: die.id, solid, faded: isDropped(die, thrown) })))
    const faces = thrown.dice.flatMap((die) => die.faces)
    // Beim Neuwerfen bleibt das Tablett, wie es ist, sonst lägen die anderen Würfel plötzlich woanders
    const again = thrown.fresh.length < thrown.dice.length ? scene.current : null
    const tray = again?.tray ?? trayFor(pieces.length, node.clientWidth, node.clientHeight)
    const bodies = pieces.map(({ solid, die }, i): Body =>
      ({ solid, face: faces[i], rest: again?.poses[i], fixed: !!again && !thrown.fresh.includes(die) }))
    const path = tumble(bodies, tray)
    // Solange sie rollen, ist noch keiner der beiden d20 der schlechtere
    const rollingPieces = pieces.map((p) => ({ ...p, faded: false }))
    const last = path.length - 1
    const finish = () => {
      scene.current = { tray, pieces, poses: path[last] }
      draw(node, scene.current)
      settled.current()
    }
    if (reducedMotion()) return finish()

    let frame = 0
    let before: number | null = null
    let elapsed = 0
    const tick = (now: number) => {
      elapsed += Math.min(LONGEST_GAP, now - (before ?? now))
      before = now
      const step = Math.floor((elapsed / 1000) * RATE)
      if (step >= last) return finish()
      scene.current = { tray, pieces: rollingPieces, poses: path[step] }
      draw(node, scene.current)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [thrown])

  const pick = (e: React.MouseEvent) => {
    if (rolling || !scene.current) return
    const { tray, pieces, poses } = scene.current
    const { scale, left, bottom } = fit(canvas.current!, tray)
    const near = poses.map((pose, i) => {
      const [x, y] = project([pose.x, pose.y, heightOf(pieces[i].solid, pose.turn)])
      return Math.hypot(left + x * scale - e.nativeEvent.offsetX, bottom + y * scale - e.nativeEvent.offsetY) / scale
    })
    const nearest = near.indexOf(Math.min(...near))
    if (near[nearest] < 1.1) onPick(pieces[nearest].die)
  }

  return <canvas ref={canvas} className={thrown && !rolling ? 'settled' : undefined} aria-hidden="true" onClick={pick} />
}

/** Wurde das Fenster seit dem Wurf kleiner oder größer, wächst das Tablett als Ganzes mit. */
function fit(node: HTMLCanvasElement, { width, height, unit }: Scene['tray']) {
  const scale = unit * Math.min(node.clientWidth / (width * unit), node.clientHeight / (height * unit))
  return { scale, left: (node.clientWidth - width * scale) / 2, bottom: (node.clientHeight + height * scale) / 2 }
}

function trace(ctx: CanvasRenderingContext2D, points: [number, number][]) {
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
}

function draw(node: HTMLCanvasElement, scene: Scene | null) {
  const ctx = node.getContext('2d')
  if (!ctx) return
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.round(node.clientWidth * ratio)
  const height = Math.round(node.clientHeight * ratio)
  if (node.width !== width || node.height !== height) {
    node.width = width
    node.height = height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (!scene) return
  const { tray, pieces, poses } = scene
  const { scale, left, bottom } = fit(node, tray)
  const size = scale * ratio
  const place = (x: number, y: number) => ctx.setTransform(size, 0, 0, size, (left + x * scale) * ratio, (bottom + y * scale) * ratio)

  const items = poses.map((pose, i) => ({ ...pieces[i], ...pose, height: pose.hop + heightOf(pieces[i].solid, pose.turn) }))
  for (const { solid, turn, x, y, height, faded } of items) {
    place(...project([x, y, 0]))
    ctx.globalAlpha = faded ? 0.3 : 1
    ctx.fillStyle = '#0007'
    ctx.shadowColor = '#000a'
    ctx.shadowBlur = size * 0.24
    trace(ctx, shadowOf(solid, turn, height))
    ctx.fill()
  }
  ctx.shadowColor = 'transparent'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  // von hinten nach vorn, was hoch fliegt zuletzt
  items.sort((a, b) => (a.hop > 1 ? 1 : 0) - (b.hop > 1 ? 1 : 0) || b.y - a.y)
  for (const { solid, turn, x, y, height, faded } of items) {
    const { edge, ink } = materialOf(solid)
    ctx.globalAlpha = faded ? 0.35 : 1
    for (const { points, light, label, size: font, text } of viewOf(solid, turn)) {
      place(...project([x, y, height]))
      trace(ctx, points)
      ctx.fillStyle = colorOf(solid, light)
      ctx.fill()
      ctx.strokeStyle = edge
      ctx.lineWidth = 0.035
      ctx.stroke()
      // in kleinen Einheiten setzen, weil Browser winzige Schriftgrößen anders runden
      ctx.transform(...text)
      ctx.scale(font / 100, font / 100)
      ctx.fillStyle = ink
      ctx.font = `600 100px ${FONT}`
      const box = ctx.measureText(label)
      ctx.fillText(label, 0, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2)
      // 6 und 9 sähen auf dem Kopf gleich aus
      if ((label === '6' || label === '9') && solid !== 'd4') ctx.fillRect(-18, box.actualBoundingBoxAscent / 2 + 9, 36, 7)
    }
  }
}

/** Der Würfel als Zeichen für die Auswahl */
export function DieIcon({ solid }: { solid: SolidName }) {
  return (
    <svg className="die" viewBox="-1.05 -1.05 2.1 2.1" aria-hidden="true">
      {viewOf(solid, lying(solid, SOLIDS[solid].faces.length - 1)).map(({ points, light }, i) => (
        <polygon key={i} points={points.join(' ')} fill={colorOf(solid, light)} stroke={materialOf(solid).edge} strokeWidth="0.04" strokeLinejoin="round" />
      ))}
    </svg>
  )
}
