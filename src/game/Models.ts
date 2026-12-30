import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry } from 'three'
import { model, solid } from '../sea/Fleet'
import { CREAM, DARK, GLASS, RED, STEEL, WHITE, YELLOW } from '../sea/Scenery'
import { Batch, shade } from '../sea/Shapes'
import type { Colour } from '../sea/Shapes'
import { BOAT } from './Boat'
import type { Boat, BoatDef, Model } from './Boat'

const LEATHER = 0xb5442f, CHROME = 0xd9e0e4, PALE = 0x9fd0d8, pair = (f: (side: number) => void) => { f(-1); f(1) }

/** 7 is painted as 07. */
export const digits = (n: number) => String(n).padStart(2, '0')
const numbers = new Map<number, MeshLambertMaterial>() // ponytail: never freed, 100 small pictures at the very most
/** A white roundel with a number on it. */
function roundel(n: number) {
  const known = numbers.get(n)
  if (known) return known
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, map = new CanvasTexture(canvas)
  canvas.width = canvas.height = 256; map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  const draw = () => {
    ctx.clearRect(0, 0, 256, 256); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, 7); ctx.fill()
    ctx.fillStyle = '#0b2430'; ctx.font = 'italic 900 176px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(digits(n), 122, 190); map.needsUpdate = true
  }
  draw(); void document.fonts.load('italic 900 176px Barlow').then(draw)
  const m = new MeshLambertMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  numbers.set(n, m)
  return m
}

/** The shape of a hull, each line given along it from the stern (0) to the bow (1), in metres. */
interface Form {
  z: [stern: number, bow: number]
  /** Half the width at the rail, and the heights of the rail and the keel. */
  half: (t: number) => number; rail: (t: number) => number; keel: (t: number) => number
  /** Where the bottom turns into the side: how far out, and how far up, as shares. */
  chine: [number, number]
  /** How much higher the middle of the deck is than the rail. */
  crown: number
  /** Holes in the deck, from back to front, and the height of the floor. */
  pits?: [number, number, number][]
  bottom: Colour; side: Colour; stripe: Colour; rim: Colour; inside: Colour; deck: Colour[]; floor: Colour
}
/** Skins a hull: strips running from the keel, up over the rail and across the deck, on both sides. */
function hull(b: Batch, f: Form) {
  const [from, to] = f.z, length = to - from, pits = f.pits ?? [], RIM = 0.13, planks = f.deck.length
  const slice = (z: number, floor?: number) => {
    const t = (z - from) / length, h = Math.max(0.02, f.half(t)), r = f.rail(t), k = Math.min(r - 0.03, f.keel(t)), cx = h * f.chine[0], cy = k + (r - k) * f.chine[1], w = Math.max(0, h - RIM), out: [number, number, number][] = [[0, k, z], [cx, cy, z], [cx + (h - cx) * 0.62, cy + (r - cy) * 0.6, z], [h, r, z], [w, r, z], [w, floor ?? r - 0.01, z]]
    for (let i = 1; i <= planks; i++) { const u = i / planks; out.push([w * (1 - u), floor ?? r - 0.01 + f.crown * (1 - (1 - u) ** 2) * Math.min(1, h), z]) }
    return out
  }
  const edges = pits.flat().filter((_, i) => i % 3 < 2), n = 18, zs = [...Array.from({ length: n + 1 }, (_, i) => from + length * i / n), ...edges].sort((a, c) => a - c), slices: { p: [number, number, number][]; sunk: boolean }[] = []
  const pit = (z: number) => pits.find(([a, c]) => z > a && z < c)
  zs.forEach(z => { const back = pit(z - 1e-3), front = pit(z + 1e-3); slices.push({ p: slice(z, back?.[2]), sunk: !!front && !back }); if (back !== front) slices.push({ p: slice(z, front?.[2]), sunk: !!front }) })
  const skins = new Map<Colour, number[]>(), quad = (c: Colour, p: number[][], side: number) => { let l = skins.get(c); if (!l) skins.set(c, l = []); for (const i of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) l.push(p[i][0] * side, p[i][1], p[i][2]) }
  const flat = [f.bottom, f.stripe, f.side, f.rim, f.inside]
  for (let i = 1; i < slices.length; i++) for (let k = 0; k + 1 < slices[0].p.length; k++) {
    const a = slices[i - 1], c = slices[i], mid = (a.p[0][2] + c.p[0][2]) / 2, colour = k < 5 ? flat[k] : a.p[0][2] === c.p[0][2] ? f.inside : pit(mid) ? f.floor : f.deck[k - 5]
    pair(s => quad(colour, [a.p[k], c.p[k], c.p[k + 1], a.p[k + 1]], s))
  }
  const back = slices[0].p // the transom
  for (let k = 0; k < 4; k++) pair(s => quad(k ? f.side : f.bottom, [[0, back[0][1], from], back[k], back[k + 1], [0, back[4][1], from]], -s))
  for (const [c, l] of skins) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(l), 3)); b.add(g, c) }
}
/** A bow that starts to close at `t0`: 1 along the sides, 0 at the stem. */
const taper = (t: number, t0: number, p = 2.2) => 1 - Math.max(0, (t - t0) / (1 - t0)) ** p

/** Whoever is driving, sitting down, with their hands on the wheel. */
function driver(b: Batch, suit: Colour, hat: Colour, { x = 0, y = 0, z = 0, cap = false } = {}) {
  b.taper(suit, 0.56, 0.62, 0.42, 0.46, 0.34, { x, y, z }).box(shade(suit, 0.82), 0.44, 0.2, 0.5, { x, y: y - 0.04, z: z + 0.3 })
  pair(s => b.box(suit, 0.15, 0.15, 0.56, { x: x + s * 0.29, y: y + 0.36, z: z + 0.28, rx: 0.16, ry: -s * 0.24 }).blob(0xf0b48a, 0.1, { x: x + s * 0.2, y: y + 0.38, z: z + 0.56 }))
  if (cap) b.blob(0xf0b48a, 0.23, { x, y: y + 0.86, z }).cylinder(hat, 0.26, 0.14, { x, y: y + 0.94, z }, 12, 0.29).box(DARK, 0.4, 0.05, 0.2, { x, y: y + 0.94, z: z + 0.25 }).box(WHITE, 0.4, 0.14, 0.36, { x, y: y + 0.6, z }).box(WHITE, 0.16, 0.08, 0.6, { x: x - 0.1, y: y + 0.64, z: z - 0.42, rx: 0.1 })
  else b.blob(hat, 0.31, { x, y: y + 0.86, z }, 2).box(DARK, 0.42, 0.16, 0.2, { x, y: y + 0.8, z: z + 0.2 }).box(WHITE, 0.12, 0.05, 0.5, { x, y: y + 1.12, z: z - 0.03 })
}
const wheel = (b: Batch, x: number, y: number, z: number) => b.add(new TorusGeometry(0.2, 0.035, 6, 14), DARK, { x, y, z, rx: -0.5 })

interface Parts { body: Batch; crew: Batch; /** Turns with the wheel, about the place it's drawn from. */ motor?: { b: Batch; y: number; z: number }; /** Spins. */ prop?: { b: Batch; y: number; z: number }; /** Where the numbers go: on the deck, and on both sides. */ top: [y: number, z: number, size: number, tilt: number]; sides: [x: number, y: number, z: number, size: number, lean?: number][] }
const BUILD: Record<Model, (paint: Colour) => Parts> = {
  /** A runabout: an open boat with a windscreen, two seats and too big an outboard. */
  nipper(paint) {
    const body = new Batch(), crew = new Batch(), b = new Batch()
    hull(body, { z: [-2.9, 3.3], half: t => (1.16 + 0.2 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * taper(t, 0.42, 2.3), rail: t => 0.74 + 0.34 * t ** 2, keel: t => -0.34 + 0.95 * Math.max(0, (t - 0.55) / 0.45) ** 2.2, chine: [0.8, 0.42], crown: 0.14, pits: [[-2.5, 0.75, 0.16]], bottom: WHITE, stripe: paint, side: paint, rim: CREAM, inside: CREAM, deck: [paint, paint, WHITE], floor: 0xb98a57 })
    pair(s => body.box(LEATHER, 0.72, 0.3, 0.62, { x: s * 0.52, y: 0.18, z: -0.62 }).box(LEATHER, 0.72, 0.62, 0.18, { x: s * 0.52, y: 0.36, z: -1, rx: -0.16 }).box(WHITE, 0.74, 0.1, 0.2, { x: s * 0.52, y: 0.95, z: -1.06, rx: -0.16 }).box(PALE, 0.9, 0.44, 0.05, { x: s * 0.46, y: 0.92, z: 0.84, rx: -0.62, ry: s * 0.24 }).box(CHROME, 0.94, 0.05, 0.07, { x: s * 0.46, y: 1.28, z: 0.58, rx: -0.62, ry: s * 0.24 }))
    body.box(CREAM, 1.9, 0.34, 0.32, { y: 0.62, z: 0.52 }).box(0xe5772e, 0.5, 0.36, 0.5, { x: 0.55, y: 0.18, z: -1.75 }).cylinder(RED, 0.2, 0.5, { x: -0.6, y: 0.18, z: -1.8 }, 10).cylinder(CHROME, 0.06, 0.3, { y: 1.06, z: 2.6 }, 8).box(CHROME, 0.5, 0.06, 0.08, { y: 1.2, z: 2.6 })
    wheel(body, -0.5, 0.96, 0.26); driver(crew, 0x2f6f9f, YELLOW, { x: -0.5, y: 0.48, z: -0.6 })
    b.box(DARK, 0.3, 0.9, 0.34, { y: -0.5 }).box(STEEL, 0.2, 0.7, 0.3, { y: -1 }).taper(DARK, 0.66, 0.66, 0.92, 0.5, 0.66, { y: 0.32, z: -0.1 }).box(paint, 0.68, 0.14, 0.94, { y: 0.44, z: -0.1 }).box(WHITE, 0.4, 0.04, 0.4, { y: 0.98, z: -0.1 })
    return { body, crew, motor: { b, y: 0.6, z: -3.1 }, top: [1.04, 1.72, 1.16, 0.09], sides: [[1.36, 0.62, -0.7, 0.62, 0.3]] }
  },
  /** A mahogany launch, from when petrol was cheap and everybody waved. */
  duchess(paint) {
    const body = new Batch(), crew = new Batch(), wood = [0x8a4526, 0x9c5230, 0x8a4526, 0xa85b36, 0x93492a, 0xb06640]
    hull(body, { z: [-3.7, 3.9], half: t => (1.04 + 0.34 * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)) * taper(t, 0.46, 2), rail: t => 0.66 + 0.4 * t ** 1.6, keel: t => -0.4 + 1 * Math.max(0, (t - 0.68) / 0.32) ** 2.4, chine: [0.88, 0.36], crown: 0.2, pits: [[-2.05, -0.75, 0.18], [-0.35, 0.95, 0.18]], bottom: 0x7c1f1a, stripe: paint, side: paint, rim: CHROME, inside: LEATHER, deck: wood, floor: 0x5c3320 })
    for (const z of [-1.72, 0.02]) body.box(LEATHER, 2, 0.32, 0.58, { y: 0.18, z }).box(shade(LEATHER, 1.12), 2, 0.6, 0.18, { y: 0.4, z: z - 0.32, rx: -0.2 })
    pair(s => {
      body.box(PALE, 1.02, 0.46, 0.05, { x: s * 0.5, y: 0.98, z: 1.1, rx: -0.5, ry: s * 0.34 }).box(CHROME, 1.06, 0.05, 0.07, { x: s * 0.5, y: 1.4, z: 0.88, rx: -0.5, ry: s * 0.34 })
      for (let i = 0; i < 4; i++) body.box(CHROME, 0.34, 0.03, 0.06, { x: s * 0.5, y: 0.93, z: -2.4 - i * 0.2 }) // the engine's vents
      body.cylinder(CHROME, 0.1, 0.2, { x: s * 0.62, y: 0.98, z: 2.5, rx: Math.PI / 2 }, 10).cylinder(DARK, 0.08, 0.16, { x: s * 0.5, y: 0.2, z: -3.82, rx: Math.PI / 2 }, 8)
    })
    body.box(CHROME, 0.06, 0.06, 1.1, { y: 1.2, z: 3.1, rx: -0.03 }).cylinder(CHROME, 0.04, 1.1, { y: 0.8, z: -3.4, rx: -0.2 }, 6).box(paint, 0.04, 0.4, 0.66, { y: 1.44, z: -3.96 }).box(WHITE, 0.05, 0.12, 0.67, { y: 1.58, z: -3.96 })
    wheel(body, -0.5, 1, 0.66); driver(crew, 0x1f3f63, WHITE, { x: -0.5, y: 0.5, z: 0.04, cap: true })
    return { body, crew, top: [1.13, 2.02, 1.1, 0.08], sides: [[1.36, 0.56, -1.3, 0.6, 0.12]] }
  },
  /** An airboat: a tin tray, a kitchen chair and an aeroplane's engine. */
  fan(paint) {
    const body = new Batch(), crew = new Batch(), b = new Batch(), ring = 1.32, y = 2.02, z = -2
    hull(body, { z: [-3, 3], half: t => 1.36 - 0.26 * Math.max(0, (t - 0.6) / 0.4) ** 2, rail: t => 0.56 + 0.3 * Math.max(0, (t - 0.5) / 0.5) ** 2, keel: t => -0.2 + 0.88 * Math.max(0, (t - 0.68) / 0.32) ** 1.7, chine: [0.94, 0.12], crown: 0, pits: [[-2.7, 2.1, 0.12]], bottom: STEEL, stripe: paint, side: paint, rim: DARK, inside: shade(paint, 0.8), deck: [paint, WHITE, paint, WHITE], floor: 0x9aa4aa })
    for (let i = 0; i < 9; i++) body.box(0x86919a, 2.3, 0.03, 0.06, { y: 0.13, z: -2.3 + i * 0.5 })
    // The seat, up on legs, and the stick beside it.
    pair(s => { body.cylinder(STEEL, 0.05, 1, { x: s * 0.34, y: 0.12, z: 0.05 }, 6).cylinder(STEEL, 0.05, 1, { x: s * 0.34, y: 0.12, z: 0.65 }, 6).box(STEEL, 0.05, 0.05, 1.1, { x: s * 0.34, y: 0.6, z: 0.3, rx: 0.5 }).box(0x3f8f6a, 0.6, 0.36, 0.9, { x: s * 0.78, y: 0.13, z: 1.2 }) })
    body.box(LEATHER, 0.86, 0.14, 0.76, { y: 1.08, z: 0.32 }).box(LEATHER, 0.86, 0.72, 0.14, { y: 1.2, z: -0.04, rx: -0.14 }).cylinder(DARK, 0.04, 0.8, { x: 0.52, y: 0.9, z: 0.7, rx: 0.1 }, 6).blob(RED, 0.09, { x: 0.52, y: 1.7, z: 0.78 })
    // The engine, the cage and two rudders behind it.
    body.box(DARK, 0.7, 0.6, 0.9, { y: y - 0.3, z: z + 0.62 }).cylinder(STEEL, 0.13, 0.5, { y, z: z + 0.1, rx: Math.PI / 2 }, 8); pair(s => { for (let i = 0; i < 3; i++) body.cylinder(CHROME, 0.13, 0.42, { x: s * 0.34, y: y + 0.05, z: z + 0.36 + i * 0.27, rz: -s * 1.2 }, 8); body.cylinder(0xc98a4a, 0.06, 0.9, { x: s * 0.5, y: y - 0.25, z: z + 1, rx: -1.4 }, 6).cylinder(STEEL, 0.05, 2, { x: s * 0.7, y: 0.12, z: z + 1.05, rx: -0.42 }, 6) })
    for (const d of [0.34, -0.3]) body.add(new TorusGeometry(ring, 0.05, 6, 26), paint, { y, z: z + d })
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; body.box(STEEL, 0.035, 0.035, 0.66, { x: Math.cos(a) * ring, y: y + Math.sin(a) * ring, z: z + 0.02 }) }
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.44, h = Math.sqrt(ring ** 2 - x ** 2); body.box(STEEL, 0.03, h * 2, 0.03, { x, y: y - h, z: z + 0.36 }) }
    body.box(DARK, 0.5, 0.75, 0.12, { y: 0.12, z: z - 0.32 })
    const r = new Batch(); pair(s => r.box(paint, 0.07, 1.9, 0.74, { x: s * 0.48, y: -0.95, z: -0.4 }).box(WHITE, 0.08, 0.34, 0.75, { x: s * 0.48, y: 0.3, z: -0.4 })); r.box(STEEL, 1.1, 0.06, 0.08, { y: -0.95 })
    b.box(DARK, 0.2, 2.36, 0.07, { y: -1.18 }).box(DARK, 2.36, 0.2, 0.07, { y: -0.1 }).box(YELLOW, 0.21, 0.26, 0.08, { y: 0.92 }).box(YELLOW, 0.21, 0.26, 0.08, { y: -1.18 }).box(YELLOW, 0.26, 0.21, 0.08, { x: 1.05, y: -0.105 }).box(YELLOW, 0.26, 0.21, 0.08, { x: -1.05, y: -0.105 }).cylinder(RED, 0.15, 0.2, { rx: Math.PI / 2, z: -0.1 }, 10)
    driver(crew, 0xe5772e, 0x3f8f86, { y: 1.2, z: 0.3 })
    return { body, crew, motor: { b: r, y, z: z - 0.4 }, prop: { b, y, z }, top: [0.86, 2.55, 0.86, -0.1], sides: [[1.38, 0.42, 1.1, 0.56, 0.06]] }
  },
  /** A hydroplane: two floats out in front, an engine behind, and as little boat as possible in between. */
  hot(paint) {
    const body = new Batch(), crew = new Batch(), dark = shade(paint, 0.72)
    hull(body, { z: [-3.5, 3.7], half: t => (0.62 + 0.06 * Math.sin(t * Math.PI)) * taper(t, 0.5, 2.4), rail: t => 0.92 - 0.2 * t, keel: t => 0.02 + 0.55 * Math.max(0, (t - 0.6) / 0.4) ** 1.8, chine: [0.86, 0.3], crown: 0.16, pits: [[-0.55, 0.65, 0.3]], bottom: WHITE, stripe: WHITE, side: paint, rim: paint, inside: DARK, deck: [paint, paint, WHITE], floor: DARK })
    pair(s => { // the floats, and the wing that joins them to the middle
      body.offset = { x: s * 1.1 }
      hull(body, { z: [-0.5, 3.1], half: t => 0.36 * taper(t, 0.45, 2), rail: () => 0.72, keel: t => -0.22 + 0.7 * Math.max(0, (t - 0.4) / 0.6) ** 2, chine: [0.9, 0.3], crown: 0.1, bottom: WHITE, stripe: WHITE, side: paint, rim: YELLOW, inside: paint, deck: [YELLOW, paint], floor: paint })
      body.offset = undefined
      body.box(paint, 0.62, 0.1, 2.4, { x: s * 0.66, y: 0.62, z: 0.9 }).box(WHITE, 0.63, 0.03, 0.3, { x: s * 0.66, y: 0.72, z: 1.7 }).box(YELLOW, 0.63, 0.03, 0.3, { x: s * 0.66, y: 0.72, z: 1.2 })
      body.box(YELLOW, 0.5, 0.03, 2, { x: s * 1.1, y: 0.8, z: 0.7 }).box(dark, 0.09, 1.25, 0.9, { x: s * 0.98, y: 0.62, z: -3, rx: -0.12 }).box(YELLOW, 0.1, 0.28, 0.86, { x: s * 0.98, y: 1.6, z: -3.12, rx: -0.12 }).box(paint, 0.56, 0.1, 0.9, { x: s * 0.76, y: 0.6, z: -2.9 })
      for (let i = 0; i < 4; i++) body.cylinder(CHROME, 0.085, 0.62, { x: s * 0.36, y: 1.02, z: -1.02 - i * 0.3, rz: -s * 0.8, rx: -0.3 }, 8) // exhausts
      body.box(GLASS, 0.06, 0.24, 0.9, { x: s * 0.5, y: 0.86, z: 0.12, rz: s * 0.2 })
    })
    body.box(WHITE, 2.3, 0.09, 0.8, { y: 1.86, z: -3.16, rx: -0.1 }).box(RED, 2.31, 0.1, 0.2, { y: 1.9, z: -3.44, rx: -0.1 })
    body.box(DARK, 0.66, 0.36, 1.36, { y: 0.92, z: -1.46 }).box(STEEL, 0.5, 0.2, 1.1, { y: 1.26, z: -1.46 }).cylinder(CHROME, 0.2, 0.3, { y: 1.42, z: -1.16 }, 12, 0.26).cylinder(CHROME, 0.2, 0.3, { y: 1.42, z: -1.74 }, 12, 0.26)
    body.box(PALE, 0.86, 0.36, 0.05, { y: 0.9, z: 0.78, rx: -0.8 }).box(LEATHER, 0.7, 0.62, 0.16, { y: 0.62, z: -0.42, rx: -0.1 }).box(DARK, 0.08, 0.5, 0.24, { y: -0.24, z: -3.4 })
    wheel(body, 0, 0.92, 0.42); driver(crew, WHITE, RED, { y: 0.42, z: -0.06 })
    return { body, crew, top: [1, 1.75, 0.96, -0.06], sides: [[1.03, 1.2, -3.02, 0.78]] }
  },
}
const ROUND = new PlaneGeometry(1, 1)

export class BoatModel {
  readonly root = new Group()
  private crew: Group
  private motor?: Group
  private prop?: Group
  private spin = 0
  constructor(def: BoatDef, colour: number, number: number) {
    const { body, crew, motor, prop, top, sides } = BUILD[def.id](colour), badge = roundel(number)
    this.root.rotation.order = 'YXZ'; this.root.add(solid(body)); this.root.add(this.crew = model(crew))
    if (motor) { this.motor = model(motor.b); this.motor.position.set(0, motor.y, motor.z); this.root.add(this.motor) }
    if (prop) { this.prop = model(prop.b); this.prop.position.set(0, prop.y, prop.z); this.root.add(this.prop) }
    const [y, z, size, tilt] = top, deck = new Mesh(ROUND, badge)
    deck.position.set(0, y, z); deck.rotation.set(-Math.PI / 2 - tilt, 0, 0); deck.scale.setScalar(size); this.root.add(deck)
    for (const [x, h, at, s, lean = 0] of sides) pair(side => { const m = new Mesh(ROUND, badge); m.rotation.order = 'YXZ'; m.position.set(side * x, h, at); m.rotation.set(lean, side * Math.PI / 2, 0); m.scale.setScalar(s); this.root.add(m) })
  }
  update(b: Boat, dt: number) {
    const quick = Math.max(0, b.v) / BOAT.top
    this.root.position.set(b.x, b.y + 0.24 * quick, b.z); this.root.rotation.set(-b.pitch, b.yaw, -b.roll)
    this.crew.rotation.z = b.steer * 0.16 * quick
    if (this.motor) this.motor.rotation.y = b.steer * 0.42
    this.turn(dt, 8 + 34 * Math.max(b.throttle, quick * 0.6))
  }
  turn(dt: number, speed: number) { if (this.prop) this.prop.rotation.z = this.spin += dt * speed }
  dispose() { this.root.traverse(o => { if (o instanceof Mesh && o.geometry !== ROUND) o.geometry.dispose() }) }
}
