import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, SRGBColorSpace, SphereGeometry } from 'three'
import type { Material } from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CREAM, DARK, RED, STEEL, WHITE, WOOD, YELLOW } from '../sea/Scenery'
import { Batch, flat, shade } from '../sea/Shapes'
import type { Colour } from '../sea/Shapes'
import { sheet as sprayed } from '../sea/Water'
import { BOAT } from './Boat'
import type { Boat, BoatDef, Model } from './Boat'
import { BLACK, BODY, CHROME, Kit, mix, pair, sheet, steps } from './Kit'
import type { Skin, V } from './Kit'

const LEATHER = 0xa8402c, SKY = 0xa9d6de, SKIN = 0xf0b48a, ALLOY = 0xa9b1b8
const PAINT: Skin = ['paint', BODY]

/** 7 is painted as 07. */
export const digits = (n: number) => String(n).padStart(2, '0')
const numbers = new Map<number, CanvasTexture>() // ponytail: never freed, 100 small pictures at the very most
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
  numbers.set(n, map)
  return map
}

/** A bow that starts to close at `t0`: 1 along the sides, 0 at the stem. */
const taper = (t: number, t0: number, p = 2.2) => 1 - Math.max(0, (t - t0) / (1 - t0)) ** p
/** A windscreen bent round the front of a cockpit, with a frame: how wide, where the middle of its foot is, how far the sides sweep back, how tall and how far it leans. */
function screen(k: Kit, half: number, z: number, sweep: number, tall: number, lean: number, frame: Colour = CHROME) {
  const pane = (t: number) => steps(-half, half, 14).map((x): V => { const back = z - sweep * x * x; return [x, k.top(x, back) - 0.02 + tall * t * (1 - 0.16 * x * x), back - lean * t] }), rows = [0, 0.5, 1].map(pane), rim = rows[2]
  k.glass.add(sheet(rows), SKY); k.pipe(k.shine, frame, rim, 0.022, 7, 2).pipe(k.shine, frame, rows[0].map(([x, y, w]): V => [x, y + 0.03, w]), 0.018, 6, 2)
  for (const i of [0, 4, 10, 14]) k.rod(rows[0][i], rim[i], 0.017, k.shine, frame)
}
/** A propeller of three blades, facing back, and the nut in the middle. */
const screw = (k: Kit, y: number, z: number, r: number, colour: Colour = 0xc9a24a) => { for (let i = 0; i < 3; i++) { const a = i * 2.094; k.soft(k.shine, colour, r * 0.62, r, 0.03, { x: Math.sin(a) * r * 0.55, y: y + Math.cos(a) * r * 0.55, z, rz: -a, ry: 0.5 }, 0.014) } k.drum(k.shine, colour, 0.06, 0.18, { y, z }, 12, 0.02) }

/** Turns with the wheel (`motor`) or spins (`prop`), about the place it's drawn from. */
interface Part { k: Kit; y: number; z: number }
interface Parts { body: Kit; crew: Kit; motor?: Part; prop?: Part; /** Where the flames come out on the boost. */ pipes: [x: number, y: number, z: number, r: number][]; /** Half the width where the spray leaves it, and how high the plume behind goes (m). */ spray: [half: number, plume: number] }
const BUILD: Record<Model, () => Parts> = {
  /** A runabout: an open boat with a windscreen, two seats and too big an outboard. */
  nipper() {
    const k = new Kit(), crew = new Kit(), m = new Kit(), floor = 0.16
    k.hull({
      z: [-2.9, 3.35], half: t => (1.16 + 0.2 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * taper(t, 0.42, 2.3), rail: t => 0.74 + 0.36 * t ** 2, keel: t => -0.34 + 0.98 * Math.max(0, (t - 0.55) / 0.45) ** 2.2,
      chine: [0.8, 0.36], flare: 0.75, crown: 0.15, pits: [[-2.5, 0.62, floor]], bottom: ['shine', WHITE], boot: ['shine', WHITE], side: PAINT, rim: ['shine', CREAM], inside: ['trim', 0xe7dcc4], deck: [PAINT, PAINT, PAINT, PAINT], floor: ['trim', WOOD],
    }).rub(['shine', CREAM]).strakes(['shine', WHITE])
    k.onDeck([[0, 1.05], [0, 3.1]], 0.5, ['shine', WHITE], false).onDeck([[0.34, 1.05], [0.22, 3.0]], 0.05, ['shine', WHITE]).onSide([[-2.86, 0.5], [0.5, 0.56], [2.6, 0.86]], 0.07, ['shine', WHITE]).onSide([[-2.86, 0.4], [0.5, 0.45], [2.2, 0.72]], 0.03, ['shine', WHITE])
    for (let i = -5; i <= 5; i++) k.trim.box(shade(WOOD, 0.72), 0.022, 0.008, 3, { x: i * 0.19, y: floor, z: -0.95 })
    // The dashboard, with a screen round it.
    k.soft(k.paint, BODY, 2.02, 0.34, 0.3, { y: 0.74, z: 0.56 }, 0.08).soft(k.trim, 0x2a2b31, 1.7, 0.24, 0.05, { y: 0.77, z: 0.405, rx: 0.1 }, 0.02).dials([[-0.74, 0.8], [-0.26, 0.8], [0.12, 0.8], [0.34, 0.8]], 0.37)
    screen(k, 0.98, 1.02, 0.42, 0.5, 0.36); k.wheel(-0.5, 0.92, 0.2)
    pair(s => k.seat(LEATHER, CREAM, 0.62, { x: s * 0.5, y: floor, z: -0.66 }))
    k.seat(LEATHER, CREAM, 1.7, { y: floor - 0.02, z: -1.95 }, 0.4)
    // What everybody has rolling about in the back.
    k.soft(k.shine, RED, 0.34, 0.32, 0.5, { x: 0.72, y: floor + 0.17, z: -1.3 }, 0.07).soft(k.trim, BLACK, 0.1, 0.06, 0.1, { x: 0.72, y: floor + 0.35, z: -1.3 }).pipe(k.trim, BLACK, [[0.72, 0.5, -1.4], [0.9, 0.34, -1.8], [0.62, 0.3, -2.3], [0.3, 0.7, -2.75], [0.16, 0.94, -3.05]], 0.025)
    k.soft(k.shine, 0x3f8fc0, 0.42, 0.3, 0.32, { x: -0.72, y: floor + 0.16, z: -1.3 }, 0.05).soft(k.shine, WHITE, 0.44, 0.08, 0.34, { x: -0.72, y: floor + 0.34, z: -1.3 }, 0.03)
    // The foredeck: a rail, a hatch, cleats and lamps.
    pair(s => { k.pipe(k.shine, CHROME, [[s * 0.98, k.top(0.98, 1.35), 1.4], [s * 0.92, k.top(0.9, 1.6) + 0.26, 1.62], [s * 0.58, k.top(0.5, 2.5) + 0.3, 2.5], [0, k.top(0, 3.1) + 0.32, 3.12]], 0.022).rod([s * 0.62, k.top(0.6, 2.4) - 0.02, 2.4], [s * 0.62, k.top(0.6, 2.4) + 0.28, 2.42], 0.018).cleat(s * 1.02, 0.77, -2.7).cleat(s * 0.86, 0.9, 1.35, s * -0.3) })
    k.cleat(0, k.top(0, 2.78), 2.78, Math.PI / 2).ball(k.lamp, 0x7dffb0, 0.05, { x: -0.14, y: k.top(0, 3) + 0.05, z: 3 }).ball(k.lamp, 0xff6a5a, 0.05, { x: 0.14, y: k.top(0, 3) + 0.05, z: 3 }).ring(k.shine, CHROME, 0.06, 0.016, { y: 0.62, z: 3.24, ry: Math.PI / 2 }, 12)
    pair(s => { for (const z of [-1.9, -0.2]) k.drum(k.trim, WHITE, 0.11, 0.36, { x: s * 1.42, y: 0.42, z, rx: Math.PI / 2 }, 12).rod([s * 1.42, 0.6, z], [s * 1.3, 0.78, z], 0.012, k.trim, CREAM); k.soft(k.shine, STEEL, 0.4, 0.02, 0.3, { x: s * 0.78, y: -0.06, z: -3.02 }, 0.008) })
    k.rod([0.98, 0.76, -2.72], [0.98, 1.72, -2.78], 0.018).ball(k.lamp, 0xfff2cf, 0.06, { x: 0.98, y: 1.76, z: -2.78 }); k.trim.box(YELLOW, 0.02, 0.3, 0.46, { x: 0.98, y: 1.34, z: -3.02 })
    // The outboard: far too much of it.
    m.loft(m.shine, 0x24252b, [{ z: -0.66, y: 0.56, w: 0.14, h: 0.2, p: 3 }, { z: -0.5, y: 0.6, w: 0.29, h: 0.33, p: 3 }, { z: 0, y: 0.66, w: 0.34, h: 0.4, p: 3 }, { z: 0.3, y: 0.62, w: 0.3, h: 0.33, p: 3 }, { z: 0.42, y: 0.58, w: 0.18, h: 0.22, p: 3 }])
    m.loft(m.paint, BODY, [{ z: -0.62, y: 0.5, w: 0.225, h: 0.075, p: 4 }, { z: -0.45, y: 0.5, w: 0.33, h: 0.08, p: 4 }, { z: 0, y: 0.52, w: 0.36, h: 0.08, p: 4 }, { z: 0.34, y: 0.52, w: 0.3, h: 0.075, p: 4 }]).plate(m.shine, WHITE, 0.345, 0.012, [[-0.38, 0.72], [0.16, 0.76], [0.1, 0.86], [-0.34, 0.82]])
    for (let i = 0; i < 4; i++) m.soft(m.trim, BLACK, 0.34, 0.012, 0.035, { y: 1.066 - Math.abs(i - 1.5) * 0.008, z: -0.24 + i * 0.09 }, 0.005)
    m.plate(m.shine, 0x33343c, 0, 0.2, [[-0.26, 0.4], [0.2, 0.4], [0.12, -0.5], [0.06, -1.02], [-0.3, -1.02], [-0.22, -0.5]]).soft(m.shine, 0x33343c, 0.36, 0.035, 0.66, { y: -0.6, z: -0.16 }, 0.012).loft(m.shine, 0x33343c, [{ z: -0.38, y: -0.98, w: 0.07, h: 0.07 }, { z: 0, y: -0.98, w: 0.11, h: 0.12 }, { z: 0.26, y: -0.98, w: 0.03, h: 0.04 }]).soft(m.shine, STEEL, 0.42, 0.56, 0.16, { y: 0.02, z: 0.2 }, 0.04)
    screw(m, -0.98, -0.46, 0.26)
    const [x, y, z] = crew.sitter(0x2f6f9f, 0xf07a22, { x: -0.5, y: 0.5, z: -0.62 }, [[-0.68, 0.94, 0.14], [-0.32, 0.94, 0.14]])
    crew.ball(crew.trim, SKIN, 0.19, { x, y, z }).ball(crew.shine, YELLOW, 0.23, { x, y: y + 0.03, z: z - 0.03, sz: 1.08 }).soft(crew.shine, WHITE, 0.09, 0.02, 0.4, { x, y: y + 0.255, z: z - 0.04 }, 0.008).soft(crew.shine, 0x223240, 0.32, 0.12, 0.1, { x, y: y + 0.01, z: z + 0.18 }, 0.04).soft(crew.trim, BLACK, 0.44, 0.05, 0.4, { x, y: y + 0.01, z: z - 0.02 }, 0.02)
    k.number([1.98, 0.5], [-0.62, 0.55, 0.23])
    return { body: k, crew, motor: { k: m, y: 0.6, z: -3.14 }, pipes: [[-0.12, 0.72, -3.7, 0.085], [0.12, 0.72, -3.7, 0.085]], spray: [1.12, 0.9] }
  },
  /** A mahogany launch, from when petrol was cheap and everybody waved. */
  duchess() {
    const k = new Kit(), crew = new Kit(), floor = 0.18, wood: Skin[] = [0x7a3a1e, 0x98502c, 0x8a4526, 0xa25a34, 0x8f4a29, 0xa86038].map(c => ['shine', c])
    k.hull({
      z: [-3.7, 3.95], half: t => (1.04 + 0.34 * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)) * taper(t, 0.46, 2), rail: t => 0.66 + 0.42 * t ** 1.6, keel: t => -0.4 + 1.02 * Math.max(0, (t - 0.68) / 0.32) ** 2.4,
      chine: [0.88, 0.32], flare: 0.6, crown: 0.2, pits: [[-2.1, -0.8, floor], [-0.4, 1, floor]], bottom: ['shine', 0x7c1f1a], boot: ['shine', CREAM], side: PAINT, rim: wood[0], inside: ['trim', shade(LEATHER, 0.8)], deck: wood, floor: ['trim', 0x5c3320],
    }).rub(['shine', CHROME], 0.05).strakes(['shine', 0x8a2a22])
    // Caulking between the planks, and a gold line down each side.
    for (let i = 1; i < 6; i++) { const lines: [number, number][][] = [[[-3.66, 0], [-2.16, 0]], [[-0.74, 0], [-0.46, 0]], [[1.06, 0], [3.5 - i * 0.02, 0]]]; for (const [[a], [c]] of lines) { const w = (z: number) => Math.max(0.02, k.side(1, z) - 0.13) * (1 - i / 6); k.onDeck(steps(a, c, Math.ceil((c - a) / 0.4)).map(z => [w(z), z]), 0.016, ['trim', 0xead9b4]) } }
    k.onDeck([[0, -3.66], [0, -2.16]], 0.016, ['trim', 0xead9b4], false, 0.013).onDeck([[0, 1.06], [0, 3.8]], 0.016, ['trim', 0xead9b4], false, 0.013).onSide([[-3.66, 0.52], [0, 0.55], [3.3, 0.86]], 0.035, ['shine', 0xe3b04b])
    k.seat(LEATHER, shade(LEATHER, 0.7), 1.86, { y: floor, z: -1.55 }, 0.5).seat(LEATHER, shade(LEATHER, 0.7), 1.92, { y: floor, z: 0.12 }, 0.5)
    k.soft(k.shine, 0x8a4526, 2.1, 0.3, 0.2, { y: 0.78, z: 0.93 }, 0.05).dials([[-0.72, 0.8], [-0.24, 0.8], [0, 0.8], [0.24, 0.8]], 0.8).wheel(-0.5, 0.96, 0.62, 0xf3ead6, 0.23).soft(k.shine, 0x6a3018, 0.5, 0.2, 0.03, { x: 0.62, y: 0.78, z: 0.82 }, 0.01).ball(k.shine, CHROME, 0.025, { x: 0.62, y: 0.78, z: 0.8 })
    // A screen in two halves, like a pair of spectacles.
    pair(s => {
      const foot = (t: number): V => { const x = mix(0.02, 1.0, t), z = 1.42 - t * 0.52; return [s * x, k.top(x, z) - 0.02, z] }, head = (t: number): V => { const [x, y, z] = foot(t); return [x * 0.96, y + 0.44 - t * 0.08, z - 0.24] }
      const row = (f: typeof foot) => steps(0, 1, 6).map(f); k.glass.add(sheet([row(foot), row(head)]), SKY); k.pipe(k.shine, CHROME, [foot(0), head(0), head(0.5), head(1), foot(1)], 0.026).pipe(k.shine, CHROME, row(foot).map(([x, y, z]): V => [x, y + 0.03, z]), 0.02, 7, 2)
      for (let i = 0; i < 5; i++) k.soft(k.shine, CHROME, 0.42, 0.03, 0.06, { x: s * 0.46, y: k.top(0.46, -2.5 - i * 0.16) + 0.02, z: -2.5 - i * 0.16, rx: -0.5, rz: -s * 0.1 }, 0.012) // louvres over the engine
      k.loft(k.shine, CHROME, [{ z: 2.26, x: 0.5, y: 1.0, w: 0.045, h: 0.045 }, { z: 2.7, x: 0.5, y: 1.02, w: 0.05, h: 0.05 }, { z: 2.86, x: 0.5, y: 1.02, w: 0.11, h: 0.11 }], true).soft(k.shine, CHROME, 0.05, 0.12, 0.1, { x: s * 0.5, y: 0.95, z: 2.42 }) // horns
      k.drum(k.shine, CHROME, 0.095, 0.34, { x: s * 0.52, y: 0.16, z: -3.76 }).drum(k.trim, BLACK, 0.075, 0.02, { x: s * 0.52, y: 0.16, z: -3.935 }).cleat(s * 1.0, 0.68, -3.4).cleat(s * 0.6, 0.96, 3.0, s * -0.3).rod([s * 0.96, 0.7, -2.3], [s * 0.96, 0.92, -2.24], 0.02).soft(k.shine, CHROME, 0.3, 0.03, 0.2, { x: s * 1.1, y: 0.75, z: -0.6 }, 0.01)
    })
    k.pipe(k.shine, CHROME, [[0, 0.24, 3.45], [0, 0.62, 3.84], [0, 1.02, 3.98], [0, 1.16, 3.86], [0, 1.17, 3.1]], 0.035) // the cutwater, up the stem and over the top
    k.soft(k.shine, CHROME, 0.11, 0.09, 0.24, { y: 1.22, z: 3.1 }, 0.04).ball(k.lamp, 0x7dffb0, 0.045, { x: -0.07, y: 1.23, z: 3.16 }).ball(k.lamp, 0xff6a5a, 0.045, { x: 0.07, y: 1.23, z: 3.16 })
    k.rod([0, 0.82, -3.45], [0, 1.94, -3.86], 0.024).ball(k.shine, 0xe3b04b, 0.05, { y: 1.96, z: -3.87 }); k.plate(k.paint, BODY, 0, 0.03, [[-3.7, 1.42], [-3.84, 1.86], [-4.56, 1.76], [-4.42, 1.32]]).plate(k.shine, WHITE, 0, 0.042, [[-3.75, 1.57], [-3.79, 1.71], [-4.51, 1.61], [-4.47, 1.47]])
    for (const y of [0.42, 0.55]) k.shine.box(0xe3b04b, 0.9, 0.03, 0.02, { y, z: -3.715 })
    k.plate(k.shine, 0xc9a24a, 0, 0.04, [[-3.72, 0.02], [-3.98, 0.02], [-4.0, -0.5], [-3.76, -0.5]])
    const [x, y, z] = crew.sitter(0x1f3f63, 0x1f3f63, { x: -0.5, y: 0.52, z: 0.12 }, [[-0.7, 0.98, 0.58], [-0.3, 0.98, 0.58]])
    crew.ball(crew.trim, SKIN, 0.2, { x, y, z }).ball(crew.trim, SKIN, 0.05, { x, y: y - 0.02, z: z + 0.2 }) // a captain, with a beard to match
    crew.ball(crew.trim, WHITE, 0.18, { x, y: y - 0.11, z: z + 0.07, sy: 0.9 }).soft(crew.trim, WHITE, 0.2, 0.05, 0.08, { x, y: y - 0.06, z: z + 0.19 }, 0.02).soft(crew.trim, 0x1a2a3e, 0.42, 0.09, 0.42, { x, y: y + 0.13, z: z - 0.01 }, 0.04).soft(crew.trim, WHITE, 0.5, 0.1, 0.5, { x, y: y + 0.21, z: z - 0.02 }, 0.045).soft(crew.shine, BLACK, 0.34, 0.025, 0.18, { x, y: y + 0.11, z: z + 0.24, rx: 0.16 }, 0.01).ball(crew.shine, 0xe3b04b, 0.045, { x, y: y + 0.16, z: z + 0.21 })
    // And a dog in the back, who comes for the wind.
    const dog = 0xd9b07a, ear = 0x8a5a34
    crew.loft(crew.trim, dog, [{ z: -1.72, x: 0.42, y: 0.72, w: 0.13, h: 0.2 }, { z: -1.5, x: 0.42, y: 0.8, w: 0.17, h: 0.25 }, { z: -1.32, x: 0.42, y: 0.86, w: 0.12, h: 0.2 }]).ball(crew.trim, dog, 0.17, { x: 0.42, y: 1.18, z: -1.38 }).soft(crew.trim, dog, 0.14, 0.12, 0.2, { x: 0.42, y: 1.13, z: -1.2 }, 0.05).ball(crew.trim, BLACK, 0.04, { x: 0.42, y: 1.17, z: -1.09 }).soft(crew.trim, 0xe98a7a, 0.07, 0.03, 0.12, { x: 0.42, y: 1.07, z: -1.1 }, 0.012).ring(crew.trim, RED, 0.13, 0.035, { x: 0.42, y: 1.02, z: -1.4, rx: 1.3 }, 14)
    pair(s => crew.soft(crew.trim, ear, 0.05, 0.12, 0.2, { x: 0.42 + s * 0.17, y: 1.23, z: -1.5, ry: s * 0.5, rz: s * 0.5 }, 0.02).ball(crew.trim, BLACK, 0.024, { x: 0.42 + s * 0.07, y: 1.23, z: -1.24 }).rod([0.42 + s * 0.08, 0.76, -1.36], [0.42 + s * 0.08, 0.5, -1.28], 0.045, crew.trim, dog))
    k.number([2.05, 0.46], [-1.45, 0.5, 0.2])
    return { body: k, crew, pipes: [[-0.52, 0.16, -3.92, 0.1], [0.52, 0.16, -3.92, 0.1]], spray: [1.22, 0.7] }
  },
  /** An airboat: a tin tray, a kitchen chair and an aeroplane's engine. */
  fan() {
    const k = new Kit(), crew = new Kit(), rudders = new Kit(), blades = new Kit(), ring = 1.32, y = 2.02, z = -2, floor = 0.12
    k.hull({
      z: [-3, 3.05], half: t => 1.36 - 0.26 * Math.max(0, (t - 0.6) / 0.4) ** 2, rail: t => 0.56 + 0.34 * Math.max(0, (t - 0.5) / 0.5) ** 2, keel: t => -0.2 + 0.9 * Math.max(0, (t - 0.66) / 0.34) ** 1.8,
      chine: [0.93, 0.2], crown: 0, pits: [[-2.75, 2.05, floor]], bottom: ['shine', ALLOY], boot: ['shine', ALLOY], side: PAINT, rim: ['shine', 0x3a3d45], inside: ['trim', 0x8b949b], deck: [PAINT, ['shine', WHITE], PAINT, ['shine', WHITE]], floor: ['trim', 0x9aa4aa],
    }).rub(['trim', DARK], 0.05, 0.04)
    for (let r = 0; r < 15; r++) for (let c = 0; c < 8; c++) k.trim.box(0x87929a, 0.15, 0.008, 0.03, { x: (c - 3.5) * 0.3 + (r % 2 ? 0.075 : -0.075), y: floor, z: -2.5 + r * 0.31, ry: (r + c) % 2 ? 0.7 : -0.7 }) // chequer plate
    k.onSide([[-2.95, 0.42], [1.2, 0.42], [2.6, 0.66]], 0.08, ['shine', WHITE])
    pair(s => { // grab rails, and the frame that holds the seat up
      k.pipe(k.shine, CHROME, [[s * 1.26, 0.56, -0.9], [s * 1.26, 0.86, -0.75], [s * 1.26, 0.88, 1.1], [s * 1.2, 0.62, 1.3]], 0.026)
      k.pipe(k.shine, STEEL, [[s * 0.42, floor, -0.35], [s * 0.4, 0.7, -0.14], [s * 0.4, 1.02, 0.0], [s * 0.4, 1.04, 0.62], [s * 0.42, 0.66, 0.86], [s * 0.44, floor, 1.02]], 0.036).rod([s * 0.42, floor, 0.94], [s * 0.4, 1.02, 0.0], 0.026, k.shine, STEEL).soft(k.trim, BLACK, 0.2, 0.03, 0.3, { x: s * 0.2, y: 0.5, z: 1.12, rx: -0.5 }, 0.01)
    })
    k.rod([-0.42, 0.48, 0.95], [0.42, 0.48, 0.95], 0.026, k.shine, STEEL).seat(0x2f3038, YELLOW, 0.66, { y: 0.94, z: 0.36 }, 0.6).pipe(k.trim, BLACK, [[0.48, 1.0, 0.3], [0.52, 1.2, 0.5], [0.5, 1.56, 0.62]], 0.028).ball(k.shine, RED, 0.06, { x: 0.5, y: 1.6, z: 0.64 })
    k.soft(k.shine, 0x3f8f6a, 0.56, 0.4, 0.8, { x: 0.82, y: 0.33, z: 1.15 }, 0.06).soft(k.shine, WHITE, 0.58, 0.1, 0.82, { x: 0.82, y: 0.56, z: 1.15 }, 0.03).soft(k.shine, RED, 0.5, 0.3, 0.7, { x: -0.86, y: 0.28, z: -0.5 }, 0.07).drum(k.trim, BLACK, 0.06, 0.05, { x: -0.86, y: 0.45, z: -0.6, rx: Math.PI / 2 }, 12).ring(k.trim, 0xe9dfc6, 0.2, 0.06, { x: -0.8, y: 0.19, z: 1.5, rx: Math.PI / 2 }).ring(k.trim, 0xe9dfc6, 0.17, 0.06, { x: -0.8, y: 0.28, z: 1.5, rx: Math.PI / 2 })
    // A duck, for luck.
    k.loft(k.trim, YELLOW, [{ z: 2.34, y: 1.06, w: 0.05, h: 0.06 }, { z: 2.54, y: 1.02, w: 0.16, h: 0.13 }, { z: 2.72, y: 1.02, w: 0.13, h: 0.12 }, { z: 2.8, y: 1.02, w: 0.05, h: 0.06 }]).ball(k.trim, YELLOW, 0.115, { y: 1.22, z: 2.7 }).soft(k.trim, 0xf07a22, 0.1, 0.035, 0.12, { y: 1.2, z: 2.83 }, 0.014); pair(s => k.ball(k.trim, BLACK, 0.017, { x: s * 0.06, y: 1.26, z: 2.79 }))
    // The engine: a flat six, out in the open.
    k.soft(k.shine, 0x5b6068, 0.5, 0.44, 0.94, { y: y - 0.02, z: z + 0.74 }, 0.08).drum(k.shine, 0x4a4e56, 0.17, 0.34, { y, z: z + 0.2 }).soft(k.shine, RED, 0.34, 0.12, 0.6, { y: y + 0.26, z: z + 0.78 }, 0.04).drum(k.shine, CHROME, 0.2, 0.13, { y: y + 0.4, z: z + 0.78, rx: Math.PI / 2 }, 20).soft(k.trim, BLACK, 0.4, 0.05, 0.3, { y: y - 0.2, z: z + 1.24 }, 0.02)
    pair(s => {
      for (let i = 0; i < 3; i++) { const at = z + 0.46 + i * 0.28; for (let f = 0; f < 4; f++) k.drum(k.shine, 0x9aa0a8, 0.125, 0.025, { x: s * (0.3 + f * 0.05), y, z: at, ry: Math.PI / 2 }, 14); k.soft(k.shine, CHROME, 0.06, 0.22, 0.22, { x: s * 0.52, y, z: at }, 0.03).pipe(k.shine, 0xb59a7c, [[s * 0.36, y - 0.1, at], [s * 0.44, y - 0.3, at], [s * 0.42, y - 0.36, at + 0.16]], 0.034) }
      k.drum(k.shine, 0xa88f74, 0.06, 1.1, { x: s * 0.42, y: y - 0.37, z: z + 0.92 }).drum(k.trim, BLACK, 0.045, 0.02, { x: s * 0.42, y: y - 0.37, z: z + 0.365 })
      for (const [a, b] of [[z + 1.3, z + 1.1], [z + 0.3, z + 0.5]]) k.rod([s * 0.7, floor, a], [s * 0.2, y - 0.22, b], 0.036, k.shine, STEEL); k.rod([s * 0.7, floor, z + 1.3], [s * 0.7, floor + 0.02, z + 0.3], 0.03, k.shine, STEEL).rod([s * 0.95, 0.5, z + 0.3], [s * 0.93, y - 0.93, z + 0.02], 0.04, k.shine, STEEL)
    })
    // The cage: hoops, and spokes and rings across the front to keep hats out.
    for (const d of [0.4, 0.02, -0.34]) k.ring(k.paint, BODY, ring, 0.042, { y, z: z + d }, 40)
    for (const r of [0.44, 0.88]) k.ring(k.shine, ALLOY, r, 0.012, { y, z: z + 0.42 }, 34)
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.rod([c * ring, y + s * ring, z + 0.4], [c * ring, y + s * ring, z - 0.34], 0.016, k.shine, ALLOY).rod([c * 0.2, y + s * 0.2, z + 0.42], [c * ring, y + s * ring, z + 0.42], 0.011, k.shine, ALLOY) }
    k.soft(k.shine, STEEL, 0.6, 0.5, 0.1, { y: 0.44, z: z - 0.36 }, 0.03).ball(k.lamp, 0xfff2cf, 0.07, { y: y + ring + 0.08, z: z + 0.2 }); for (const x of [-0.42, -0.14, 0.14, 0.42]) k.drum(k.shine, BLACK, 0.085, 0.1, { x, y: 0.98 - Math.abs(x) * 0.02, z: 2.02 }).drum(k.lamp, 0xfff2cf, 0.07, 0.02, { x, y: 0.98 - Math.abs(x) * 0.02, z: 2.08 })
    // Two rudders in the blast, which is all the steering there is.
    pair(s => { rudders.plate(rudders.paint, BODY, s * 0.5, 0.05, [[-0.06, -0.95], [-0.7, -0.9], [-0.76, 0.86], [-0.5, 1.02], [-0.06, 1.02]]) })
    rudders.plate(rudders.shine, WHITE, 0.5, 0.062, [[-0.05, 0.32], [-0.755, 0.32], [-0.765, 0.6], [-0.05, 0.6]]).rod([-0.5, -0.86, -0.2], [0.5, -0.86, -0.2], 0.028).rod([-0.5, 0.94, -0.2], [0.5, 0.94, -0.2], 0.028)
    for (let i = 0; i < 3; i++) { const a = i * 2.094, c = Math.cos(a), s = Math.sin(a), at = (r: number) => ({ x: -s * r, y: c * r, rz: a, ry: 0.32 }); blades.soft(blades.shine, 0x2f3036, 0.2, 0.62, 0.05, at(0.42), 0.022).soft(blades.shine, 0x2f3036, 0.16, 0.5, 0.04, at(0.88), 0.018).soft(blades.shine, YELLOW, 0.155, 0.16, 0.045, at(1.14), 0.02) }
    blades.drum(blades.shine, RED, 0.15, 0.26, { z: -0.1 }, 18, 0.15).ball(blades.shine, RED, 0.15, { z: -0.23, sz: 0.7 })
    const [x, h, d] = crew.sitter(0x4f6b3a, 0xe5772e, { y: 1.26, z: 0.38 }, [[-0.3, 1.46, 0.86], [0.5, 1.6, 0.62]])
    crew.ball(crew.trim, 0x8a5a3c, 0.2, { x, y: h, z: d }).ball(crew.trim, 0x2a1c14, 0.205, { x, y: h + 0.05, z: d - 0.04 }).soft(crew.trim, 0x2a1c14, 0.2, 0.14, 0.12, { x, y: h - 0.13, z: d + 0.13 }, 0.05).soft(crew.shine, BLACK, 0.3, 0.09, 0.08, { x, y: h + 0.03, z: d + 0.18 }, 0.03).pipe(crew.shine, 0x3f8f86, [[-0.22, h, d], [-0.17, h + 0.2, d], [0, h + 0.27, d], [0.17, h + 0.2, d], [0.22, h, d]], 0.03); pair(s => crew.drum(crew.shine, 0x3f8f86, 0.1, 0.09, { x: x + s * 0.22, y: h - 0.01, z: d, ry: Math.PI / 2 }))
    k.number([2.55, 0.36], [0.4, 0.36, 0.2])
    return { body: k, crew, motor: { k: rudders, y, z: z - 0.42 }, prop: { k: blades, y, z }, pipes: [[-0.42, y - 0.37, z + 0.36, 0.08], [0.42, y - 0.37, z + 0.36, 0.08]], spray: [1.3, 0.35] }
  },
  /** A hydroplane: two floats out in front, an engine behind, and as little boat as possible in between. */
  hot() {
    const k = new Kit(), crew = new Kit(), all = [k.paint, k.trim, k.shine]
    for (const s of [-1, 1]) { // the floats
      for (const b of all) b.offset = { x: s * 1.08 }
      k.hull({ z: [-0.6, 3.2], half: t => 0.37 * taper(t, 0.45, 2), rail: t => 0.74 - 0.06 * t, keel: t => -0.22 + 0.72 * Math.max(0, (t - 0.4) / 0.6) ** 2, chine: [0.92, 0.3], crown: 0.1, bottom: ['shine', WHITE], boot: ['shine', YELLOW], side: PAINT, rim: ['shine', YELLOW], inside: PAINT, deck: [PAINT, PAINT, ['shine', YELLOW]], floor: PAINT })
      k.rub(['shine', YELLOW], 0.026, 0.05).soft(k.shine, STEEL, 0.03, 0.34, 0.5, { x: s * 0.33, y: -0.2, z: -0.2 }, 0.01) // a fin, to hold on to the corners with
    }
    for (const b of all) b.offset = undefined
    k.hull({
      z: [-3.5, 3.75], half: t => (0.62 + 0.07 * Math.sin(t * Math.PI)) * taper(t, 0.5, 2.4), rail: t => 0.92 - 0.2 * t, keel: t => 0.02 + 0.56 * Math.max(0, (t - 0.6) / 0.4) ** 1.8, chine: [0.86, 0.26], crown: 0.17,
      pits: [[-0.55, 0.62, 0.3]], bottom: ['shine', WHITE], boot: ['shine', WHITE], side: PAINT, rim: PAINT, inside: ['trim', 0x33343c], deck: [PAINT, PAINT, PAINT, PAINT], floor: ['trim', DARK],
    })
    // The wing between them, and flames down the sides.
    pair(s => {
      k.loft(k.paint, BODY, [{ z: -0.42, x: s * 0.72, y: 0.7, w: 0.36, h: 0.02, p: 6 }, { z: 0.6, x: s * 0.72, y: 0.72, w: 0.36, h: 0.075, p: 6 }, { z: 1.8, x: s * 0.72, y: 0.7, w: 0.36, h: 0.06, p: 6 }, { z: 2.12, x: s * 0.72, y: 0.67, w: 0.36, h: 0.02, p: 6 }], false, 26)
      for (const [z, w, c] of [[1.5, 0.22, YELLOW], [1.2, 0.12, WHITE]] as const) k.shine.box(c, 0.4, 0.012, w, { x: s * 0.72, y: 0.782 - (z - 0.6) * 0.012, z })
      for (let i = 0; i < 3; i++) k.onSide([[1.1 - i * 0.5, 0.42 + i * 0.13], [-1.4 - i * 0.55, 0.5 + i * 0.13]], 0.09 - i * 0.014, ['shine', i === 1 ? 0xf07a22 : YELLOW])
      k.plate(k.paint, BODY, s * 0.98, 0.07, [[-2.4, 0.66], [-3.5, 0.66], [-3.78, 1.92], [-3.1, 1.96]]).plate(k.shine, YELLOW, s * 0.98, 0.082, [[-3.03, 1.72], [-3.75, 1.7], [-3.8, 1.94], [-3.08, 1.98]])
      k.loft(k.paint, BODY, [{ z: -3.42, x: s * 0.78, y: 0.64, w: 0.24, h: 0.025, p: 6 }, { z: -2.9, x: s * 0.78, y: 0.66, w: 0.24, h: 0.055, p: 6 }, { z: -2.4, x: s * 0.78, y: 0.66, w: 0.22, h: 0.02, p: 6 }])
      for (let i = 0; i < 4; i++) { const z = -0.98 - i * 0.29; k.pipe(k.shine, CHROME, [[s * 0.26, 1.14, z], [s * 0.42, 1.2, z - 0.03], [s * 0.6, 1.42, z - 0.14], [s * 0.66, 1.62, z - 0.24]], 0.062).ring(k.trim, BLACK, 0.046, 0.018, { x: s * 0.664, y: 1.625, z: z - 0.243, rx: Math.PI / 2 - 0.4 }, 12).drum(k.shine, RED, 0.05, 0.05, { x: s * 0.2, y: 1.3, z, rx: Math.PI / 2 }, 10) }
      k.soft(k.shine, RED, 0.16, 0.12, 1.2, { x: s * 0.23, y: 1.2, z: -1.42, rz: -s * 0.5 }, 0.04).cleat(s * 0.42, 0.98, 1.0)
      k.rod([s * 0.4, 0.86, -0.58], [s * 0.3, 1.52, -0.66], 0.035).rod([s * 0.3, 1.5, -0.66], [s * 0.34, 0.98, -1.3], 0.026)
    })
    k.rod([-0.3, 1.52, -0.66], [0.3, 1.52, -0.66], 0.035)
    k.blade(k.shine, WHITE, 1.06, 0.86, 1.97, -3.36, -0.12).blade(k.paint, BODY, 1.06, 0.26, 2.06, -3.78, -0.5)
    // The engine: a blower, a scoop, and eight pipes.
    k.soft(k.shine, 0x4a4e56, 0.52, 0.4, 1.36, { y: 1.02, z: -1.42 }, 0.06).soft(k.shine, ALLOY, 0.34, 0.24, 0.9, { y: 1.42, z: -1.42 }, 0.06); for (let i = 0; i < 7; i++) k.soft(k.trim, 0x5b6068, 0.36, 0.2, 0.025, { y: 1.43, z: -1.08 - i * 0.11 }, 0.01)
    k.loft(k.paint, BODY, [{ z: -1.8, y: 1.62, w: 0.2, h: 0.08, p: 4 }, { z: -1.2, y: 1.7, w: 0.25, h: 0.14, p: 4 }, { z: -0.92, y: 1.72, w: 0.26, h: 0.15, p: 4 }]).soft(k.trim, BLACK, 0.44, 0.22, 0.03, { y: 1.72, z: -0.915 }, 0.01); for (const x of [-0.13, 0, 0.13]) k.drum(k.shine, CHROME, 0.055, 0.03, { x, y: 1.72, z: -0.9 }, 14)
    k.drum(k.shine, CHROME, 0.13, 0.05, { y: 1.16, z: -0.72 }, 18).drum(k.shine, CHROME, 0.09, 0.05, { y: 1.42, z: -0.92 }, 16).soft(k.trim, BLACK, 0.05, 0.34, 0.05, { x: 0.1, y: 1.3, z: -0.76, rz: 0.08 }, 0.015)
    k.onDeck([[0, 1.02], [0, 3.6]], 0.3, ['shine', WHITE], false).onDeck([[0.24, 1.02], [0.12, 3.1]], 0.05, ['shine', YELLOW]).onDeck([[0, -3.44], [0, -2.24]], 0.5, ['shine', WHITE], false)
    screen(k, 0.42, 0.9, 0.7, 0.32, 0.34); k.soft(k.trim, 0x3a3b43, 0.64, 0.62, 0.16, { y: 0.78, z: -0.46, rx: -0.12 }, 0.06).soft(k.shine, 0x33343c, 0.74, 0.18, 0.16, { y: 0.8, z: 0.58 }, 0.05).dials([[-0.2, 0.83], [0, 0.85], [0.2, 0.83]], 0.48, 0.055).wheel(0, 0.86, 0.28, BLACK, 0.16)
    k.plate(k.shine, STEEL, 0, 0.05, [[-3.42, 0.2], [-3.86, 0.2], [-3.82, -0.46], [-3.5, -0.46]]).soft(k.shine, STEEL, 0.36, 0.12, 0.2, { y: 0.3, z: -3.56 }, 0.03).rod([0, 0, -2.6], [0, -0.24, -3.72], 0.03); screw(k, -0.24, -3.78, 0.2); k.ball(k.lamp, 0xff6a5a, 0.05, { x: -0.3, y: 0.78, z: -3.52 }).ball(k.lamp, 0xff6a5a, 0.05, { x: 0.3, y: 0.78, z: -3.52 })
    const [x, y, z] = crew.sitter(WHITE, RED, { y: 0.5, z: -0.2 }, [[-0.16, 0.88, 0.22], [0.16, 0.88, 0.22]])
    crew.ball(crew.shine, RED, 0.235, { x, y, z, sz: 1.1 }).soft(crew.shine, RED, 0.3, 0.14, 0.16, { x, y: y - 0.13, z: z + 0.16 }, 0.05).soft(crew.shine, WHITE, 0.1, 0.02, 0.44, { x, y: y + 0.232, z: z - 0.02 }, 0.008)
    crew.shine.add(new SphereGeometry(0.243, 18, 6, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.38, Math.PI * 0.19), 0x1b2a38, { x, y, z, sz: 1.1 })
    k.number([1.82, 0.36], [-3.06, 1.26, 0.31, 1.018])
    return { body: k, crew, pipes: [[-0.42, 0.62, -3.5, 0.16], [0.42, 0.62, -3.5, 0.16]], spray: [1.36, 3.1] }
  },
}

/** The spray off a boat at speed: a sheet from under each side, and a plume behind. */
function spray([half, plume]: [number, number]) {
  const pos: number[] = [], uv: number[] = [], tint: number[] = [], ALONG = 16, ACROSS = 5
  const surface = (at: (l: number, v: number) => V, strength: (l: number, v: number) => number, long: number, wide: number, shift: number) => {
    for (let i = 0; i < ALONG; i++) for (let j = 0; j < ACROSS; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { const l = a / ALONG, v = b / ACROSS; pos.push(...at(l, v)); uv.push(v * wide + shift, l * long); tint.push(1, 1, 1, strength(l, v)) }
  }
  pair(s => surface((l, v) => { const out = v * (0.3 + l * 1.9); return [s * (half * (0.86 + 0.14 * Math.min(1, l * 4)) + out), -0.12 + Math.sin(v * 2.7) * (0.25 + 0.65 * Math.sin(Math.min(1, l * 1.5) * Math.PI / 2)) * (1 - l * 0.5), 1.1 - l * 6.4] }, (l, v) => Math.min(1, l * 7) * (1 - l) ** 0.8 * (1.05 - v * 0.6), 6.4, 1.7, s * 7))
  pair(s => surface((l, v) => [s * v * (0.35 + l * 1.5), Math.sin(Math.min(1, l * 1.06) * Math.PI * 0.94) * plume * (1 - v * v * 0.55) - 0.1, -3.3 - l * (2.6 + plume * 1.9)], (l, v) => Math.min(1, l * 9 + 0.3) * (1 - l) ** 0.7 * (1 - v * 0.55), 3 + plume * 2, 1.2, s * 3 + 20))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(tint), 4))
  return g
}
function flames(pipes: Parts['pipes']) { const b = new Batch(); for (const [x, y, z, r] of pipes) b.cone(0xfff6cf, r, r * 8, { x, y, z, rx: -Math.PI / 2 }, 9).cone(0xffa52e, r * 1.5, r * 5.4, { x, y, z, rx: -Math.PI / 2 }, 9); return b.geometry() }

type Lot = Record<'paint' | 'trim' | 'shine' | 'glass' | 'lamp', BufferGeometry | undefined>
interface Built { body: Lot; crew: Lot; motor?: { lot: Lot; y: number; z: number }; prop?: { lot: Lot; y: number; z: number }; badges: BufferGeometry; flames: BufferGeometry; spray: BufferGeometry }
/** The shapes of a boat's body, crew, motor and propeller, as they're drawn. Also for the tests. */
export function shapes(id: Model) {
  const { body, crew, motor, prop, ...rest } = BUILD[id]()
  const lot = ({ paint, trim, shine, glass, lamp }: Kit) => Object.fromEntries(Object.entries({ paint, trim, shine, glass, lamp }).map(([name, b]) => { const g = b.geometry(); return [name, g.attributes.position.count ? toCreasedNormals(g, 0.62) : undefined] })) as Lot
  return { ...rest, badges: body.badges, body: lot(body), crew: lot(crew), motor: motor && { lot: lot(motor.k), y: motor.y, z: motor.z }, prop: prop && { lot: lot(prop.k), y: prop.y, z: prop.z } }
}
const built = new Map<Model, Built>() // each boat is only made once; its colour and number are added when it's drawn
function build(id: Model): Built {
  let c = built.get(id)
  if (!c) {
    const { pipes, spray: size, badges: { p, uv }, ...rest } = shapes(id), badges = new BufferGeometry()
    badges.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); badges.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); badges.computeVertexNormals()
    built.set(id, c = { ...rest, badges, flames: flames(pipes), spray: spray(size) })
  }
  return c
}

const trim = flat(), shine = new MeshPhongMaterial({ vertexColors: true, specular: 0x8a8a8a, shininess: 70 }), glass = new MeshPhongMaterial({ vertexColors: true, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide })
const lamp = new MeshBasicMaterial({ vertexColors: true }), fire = new MeshBasicMaterial({ vertexColors: true }), lift = new Color(0xffffff)
/** Boats are lifted and warmed at night, so that they still stand out. Goes for every boat made after it. */
export const boatMood = (glow: number) => { lift.setRGB(1 + glow * 1.6, 1 + glow * 1.2, 1 + glow * 0.75); for (const m of [trim, shine, glass]) m.color.copy(lift) }

/** A racing boat. It leans, pitches and jumps with its hull, throws up spray, and spits flame on the boost. */
export class BoatModel {
  readonly root = new Group()
  private crew = new Group()
  private motor?: Group
  private prop?: Group
  private wet: Mesh
  private flames: Mesh
  private own: Material[]
  private spin = 0
  constructor(def: BoatDef, colour: number, number: number) {
    const c = build(def.id), paint = new MeshPhongMaterial({ vertexColors: true, color: new Color(colour).multiply(lift), specular: 0x6a6a6a, shininess: 55 }), badge = new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift }), water = sprayed(), skins = { paint, trim, shine, glass, lamp }
    this.own = [paint, badge, water]
    const add = (g: BufferGeometry, m: Material, to = this.root, cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; to.add(o); return o }
    const lot = (l: Lot, to: Group) => { for (const [name, g] of Object.entries(l) as [keyof Lot, BufferGeometry | undefined][]) if (g) add(g, skins[name], to, name !== 'glass' && name !== 'lamp') }
    const part = (p: Built['motor']) => { if (!p) return; const g = new Group(); g.position.set(0, p.y, p.z); lot(p.lot, g); this.root.add(g); return g }
    this.root.rotation.order = 'YXZ'; this.root.add(this.crew)
    lot(c.body, this.root); lot(c.crew, this.crew); this.motor = part(c.motor); this.prop = part(c.prop)
    add(c.badges, badge, this.root, false).receiveShadow = true
    this.flames = add(c.flames, fire, this.root, false); this.flames.visible = false
    this.wet = add(c.spray, water, this.root, false); this.wet.visible = false; this.wet.renderOrder = 3
  }
  update(b: Boat, dt: number) {
    const quick = Math.max(0, b.v) / BOAT.top, water = this.wet.material as MeshBasicMaterial, ease = 1 - Math.exp(-7 * dt)
    this.root.position.set(b.x, b.y + 0.24 * quick, b.z); this.root.rotation.set(-b.pitch, b.yaw, -b.roll)
    this.crew.rotation.z = b.steer * 0.12 * quick; this.crew.position.y = Math.min(0.12, Math.max(0, -b.vy * 0.012)) * (b.aloft ? 1 : 0)
    if (this.motor) this.motor.rotation.y = b.steer * 0.42
    water.opacity += ((b.aloft ? 0 : Math.min(1, Math.max(0, quick - 0.12) * 1.25)) - water.opacity) * (b.aloft ? ease * 1.6 : ease)
    this.wet.visible = water.opacity > 0.03; this.wet.scale.set(1, 0.5 + 0.5 * Math.min(1.2, quick), 0.6 + 0.4 * Math.min(1.2, quick))
    this.flames.visible = b.boosting; if (b.boosting) this.flames.scale.setZ(1 + 0.04 * Math.random())
    this.turn(dt, 8 + 34 * Math.max(b.throttle, quick * 0.6))
  }
  turn(dt: number, speed: number) { if (this.prop) this.prop.rotation.z = this.spin += dt * speed }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}
