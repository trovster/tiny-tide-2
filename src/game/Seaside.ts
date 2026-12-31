import { ConeGeometry } from 'three'
import { body, moored } from '../sea/Fleet'
import type { Post, Wall } from '../sea/Hull'
import { CREAM, DARK, GLASS, RED, STEEL, WHITE, WOOD, YELLOW } from '../sea/Scenery'
import type { Ground, Kit } from '../sea/Scenery'
import { ahead } from '../sea/Sea'
import type { Point, Pose } from '../sea/Sea'
import { Batch, shade } from '../sea/Shapes'
import type { Colour, Grid, Place as At } from '../sea/Shapes'
import type { Course } from './Coast'
import type { Place } from './Courses'

export const SHIRTS = [0xdf3b30, 0xffbe3d, 0x4fb0c9, 0xf6f3ea, 0x74b98a, 0xe98a7a, 0x8d5bd1, 0x3f7fd0]
const SKINS = [0xf6c9a4, 0xe0a878, 0x9a6844, 0x6f4a34], PASTELS = [0x8fd0d8, 0xf6b0a4, 0xf8dc86, 0xb6dba0, 0xc9b6e6, 0xf3ead6], STRIPES = [0xdf3b30, 0x3f7fd0, 0x2f9d5b, 0xf07a22, 0x8d5bd1], ORANGE = 0xf07a22
const pair = (f: (side: number) => void) => { f(-1); f(1) }

export interface Spot { x: number; y: number; z: number; yaw: number; a: number }
export interface Site {
  kit: Kit; course: Course; ground: Ground
  /** Whatever floats: it's moved up and down by the swell when it's drawn. */
  afloat: Grid
  /** Places that are used up: [x, z, how far round]. */
  taken: [number, number, number][]
  people: Spot[]
  /** What a boat bounces off, and the flags that it knocks over. */
  walls: Wall[]; flags: Post[]
  /** Metres from the middle of the course. */
  off(x: number, z: number): number
}

/** How long and how wide each kind of moored boat is (m). */
const SIZES = [[4, 1.8], [5.8, 2.3], [7.4, 2.4]]
/** Something that boats can't go through, with round ends: how long it is along its yaw, how wide, and how far left of `at` (m). */
export const solid = (at: Pose, long: number, wide: number, left = 0): Wall => { const h = (long - wide) / 2, a = ahead(at, -h, left), b = ahead(at, h, left); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, r: wide / 2 } }
export const berth = (site: Pick<Site, 'walls'>, at: Pose, kind: number, left = 0) => site.walls.push(solid(at, SIZES[kind][0], SIZES[kind][1], left))

// --- People and small things. They all stand on the origin, looking along +z. ---

/** Somebody sitting or standing in a boat, or on a beach. */
function person(b: Batch, kit: Kit, { x = 0, y = 0, z = 0, ry = 0 }: At, cheering = kit.rand() < 0.4) {
  const c = kit.pick(SHIRTS), skin = kit.pick(SKINS), s = Math.sin(ry), k = Math.cos(ry)
  b.taper(c, 0.52, 0.8, 0.36, 0.42, 0.32, { x, y, z, ry }).blob(skin, 0.24, { x, y: y + 1.02, z }).blob(kit.pick([0x3a2a20, 0x6b4a2c, 0xd9b45a, 0x2a2b31]), 0.23, { x: x - s * 0.06, y: y + 1.1, z: z - k * 0.06 })
  pair(e => b.box(cheering ? skin : c, 0.14, 0.62, 0.16, { x: x + e * k * 0.32, y: y + (cheering ? 0.66 : 0.12), z: z - e * s * 0.32, ry, rz: e * (cheering ? -0.45 : 0.16) }))
}
const PENNANTS = [0xdf3b30, 0xffbe3d, 0x4fb0c9, 0x74b98a, 0xf6f3ea]
/** Little flags on a string, from one place to another. */
function bunting(b: Batch, [x0, y0, z0]: number[], [x1, y1, z1]: number[], sag = 0.5) {
  const long = Math.hypot(x1 - x0, z1 - z0, y1 - y0), n = Math.max(3, Math.round(long / 0.7)), ry = Math.atan2(x1 - x0, z1 - z0)
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.cone(PENNANTS[i % 5], 0.24, 0.46, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z: z0 + (z1 - z0) * t, ry, rx: Math.PI }, 3) }
}
/** A round top in stripes: parasols, and the roofs of kiosks. */
const striped = (b: Batch, colour: Colour, r: number, h: number, place: At) => { for (let i = 0; i < 8; i++) b.add(new ConeGeometry(r, h, 2, 1, true, i * Math.PI / 4, Math.PI / 4).translate(0, h / 2, 0), i % 2 ? WHITE : colour, place) }

type Thing = (b: Batch, kit: Kit) => void
const parasol: Thing = (b, kit) => {
  const c = kit.pick(STRIPES), lean = (kit.rand() - 0.5) * 0.4
  b.cylinder(0xe9e2d2, 0.05, 2.2, { rz: lean }, 6); striped(b, c, 1.45, 0.6, { x: -Math.sin(lean) * 2, y: 1.85, rz: lean })
  b.box(kit.pick(SHIRTS), 0.9, 0.05, 1.9, { x: 1.1, z: 0.2 }).box(WHITE, 0.9, 0.055, 0.24, { x: 1.1, z: 0.6 }).box(kit.pick(SHIRTS), 0.9, 0.05, 1.9, { x: -1, z: 0.3 })
  const lying = (x: number, c: number) => { const skin = kit.pick(SKINS); b.box(skin, 0.42, 0.2, 1, { x, y: 0.06, z: 0.1 }).box(c, 0.44, 0.22, 0.36, { x, y: 0.06, z: 0.36 }).blob(skin, 0.18, { x, y: 0.2, z: -0.55 }); pair(s => b.box(skin, 0.16, 0.16, 0.62, { x: x + s * 0.12, y: 0.06, z: 0.86 })) }
  lying(1.1, kit.pick(SHIRTS)); if (kit.rand() < 0.5) lying(-1, kit.pick(SHIRTS)); else b.cylinder(RED, 0.16, 0.26, { x: -1, y: 0.05, z: 0.7 }, 8, 0.2).cone(0xf0d9a4, 0.3, 0.34, { x: -0.6, y: 0.05, z: 1.4 }, 6)
}
const windbreak: Thing = (b, kit) => { const c = kit.pick(STRIPES); for (let i = 0; i < 9; i++) b.box(i % 2 ? c : kit.pick([WHITE, YELLOW]), 0.42, 1.05, 0.05, { x: (i - 4) * 0.42, y: 0.12 }); for (const x of [-1.9, -0.63, 0.63, 1.9]) b.cylinder(WOOD, 0.05, 1.45, { x, z: -0.05 }, 5); b.box(kit.pick(SHIRTS), 1.7, 0.05, 1.2, { x: -0.7, z: 1.1 }); person(b, kit, { x: -0.8, z: 1.1, y: -0.1 }, false) }
const deckchairs: Thing = (b, kit) => { for (const x of [-0.8, 0.8]) { const c = kit.pick(STRIPES); pair(s => b.box(WOOD, 0.07, 0.07, 1.5, { x: x + s * 0.4, y: 0.34, z: 0, rx: 0.52 }).box(WOOD, 0.07, 0.07, 1.1, { x: x + s * 0.4, y: 0.26, z: -0.1, rx: -0.5 })); for (let i = 0; i < 5; i++) b.box(i % 2 ? WHITE : c, 0.15, 0.04, 1.35, { x: x + (i - 2) * 0.15, y: 0.4, z: 0, rx: 0.48 }); if (kit.rand() < 0.7) person(b, kit, { x, y: 0.42, z: 0 }, false) } }
/** Beach huts: a row of three. */
const huts: Thing = (b, kit) => {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.75, c = PASTELS[Math.floor(kit.rand() * PASTELS.length)]
    b.box(0x9a7a58, 2.5, 1.1, 3.3, { x, y: -0.85, z: 0.2 })
    for (let k = 0; k < 6; k++) b.box(k % 2 ? WHITE : c, 0.375, 2.1, 2.3, { x: x + (k - 2.5) * 0.375, y: 0.25, z: -0.2 })
    b.gable(shade(c, 0.72), WHITE, 3, 0.95, 2.62, { x, y: 2.35, z: -0.1, ry: Math.PI / 2 }).box(shade(c, 0.6), 0.86, 1.6, 0.06, { x, y: 0.25, z: 0.98 }).box(YELLOW, 0.1, 0.1, 0.06, { x: x + 0.28, y: 0.95, z: 1.03 }).box(WOOD, 1.2, 0.2, 0.5, { x, y: -0.1, z: 2.05 })
  }
}
const marquee: Thing = (b, kit) => {
  const c = kit.pick(STRIPES), w = 6, d = 4.4
  pair(s => pair(t => b.box(0xe9e2d2, 0.12, 3, 0.12, { x: s * w / 2, y: -0.5, z: t * d / 2 })))
  for (let i = 0; i < 6; i++) b.box(i % 2 ? WHITE : c, w / 6, 0.62, d + 0.1, { x: (i - 2.5) * w / 6, y: 2.3 })
  b.taper(c, w + 0.2, 1.6, d + 0.2, 0.6, 0.4, { y: 2.92 }).cylinder(0xe9e2d2, 0.05, 1.3, { y: 4.4 }, 5).box(YELLOW, 0.7, 0.4, 0.04, { x: 0.36, y: 5.2 }).box(WOOD, w - 1.2, 1.3, 0.7, { y: -0.4, z: d / 2 - 0.5 })
  for (let i = 0; i < 5; i++) b.blob(kit.pick([0xc77f45, 0x8fa24d, 0xffbe3d, RED]), 0.22, { x: (i - 2) * 0.85, y: 1.02, z: d / 2 - 0.5 }); person(b, kit, { x: -1, y: 0.4, z: 0.6 }); person(b, kit, { x: 1.2, y: 0.4, z: 0.4 })
}
const wheels = (b: Batch, w: number, at: number[], r = 0.4) => { for (const z of at) pair(s => b.cylinder(DARK, r, 0.26, { x: s * w - 0.13, y: r, z, rz: -Math.PI / 2 }, 10).cylinder(STEEL, r * 0.5, 0.3, { x: s * w - 0.15, y: r, z, rz: -Math.PI / 2 }, 8)) }
/** An ice cream van, side on to the sea. */
const van: Thing = (b, kit) => {
  const c = kit.pick([0xf6b0c4, 0x9fd8dc, 0xf8dc86]), was = b.offset!
  b.offset = { ...was, ry: (was.ry ?? 0) + Math.PI / 2 }
  b.box(CREAM, 2.1, 1.9, 4.6, { y: 0.55 }).box(c, 2.14, 0.7, 4.66, { y: 0.45 }).taper(CREAM, 2, 0.95, 0.9, 1.9, 0.3, { y: 0.55, z: 2.6 }).box(GLASS, 1.8, 0.7, 0.1, { y: 1.5, z: 2.33 }).box(GLASS, 2.16, 0.8, 1.7, { y: 1.35, z: -0.4 }).box(c, 2.3, 0.14, 4.9, { y: 2.45 }); wheels(b, 1, [-1.4, 1.7])
  for (let i = 0; i < 6; i++) b.box(i % 2 ? WHITE : RED, 0.8, 0.06, 0.32, { x: -1.4, y: 2.16, z: -1.2 + i * 0.32, rz: 0.3 })
  b.cone(0xd9a05a, 0.4, 1.1, { y: 3.7, z: 0.9, rx: Math.PI }, 9).blob(WHITE, 0.46, { y: 3.8, z: 0.9 }).blob(0xf6b0c4, 0.34, { y: 4.2, z: 0.9 }).cylinder(0x7a4a2c, 0.06, 0.6, { x: 0.12, y: 4.1, z: 0.9, rz: -0.3 }, 6)
  b.offset = was; for (let i = 0; i < 4; i++) person(b, kit, { x: 0.4 + i * 0.8, z: 2.1 + (i % 2) * 0.3, ry: -1.6 + kit.rand() * 0.6 }, false)
}
const car: Thing = (b, kit) => { const c = kit.pick([...SHIRTS, 0xc9ced4, 0x2f3b4a]); b.box(c, 1.8, 0.62, 4, { y: 0.4 }).taper(GLASS, 1.66, 0.6, 2.3, 1.4, 1.5, { y: 1.02, z: -0.2 }).box(c, 1.42, 0.07, 1.5, { y: 1.6, z: -0.2 }).box(0xfff4d6, 1.5, 0.16, 0.06, { y: 0.72, z: 2 }).box(0xc4302a, 1.5, 0.16, 0.06, { y: 0.74, z: -2 }); wheels(b, 0.86, [-1.25, 1.25], 0.36); if (kit.rand() < 0.4) b.prism(kit.pick(SHIRTS), [[0.3, -1.4], [0.36, 0.6], [0, 1.7], [-0.36, 0.6], [-0.3, -1.4]].reverse() as [number, number][], 0.26, { y: 1.74, z: -0.2 }) }
const cars: Thing = (b, kit) => { const was = b.offset!, s = Math.sin(was.ry ?? 0), k = Math.cos(was.ry ?? 0); for (let i = 0; i < 4; i++) { if (kit.rand() < 0.15) continue; const x = (i - 1.5) * 2.6; b.offset = { ...was, x: was.x! + x * k, z: was.z! - x * s, ry: (was.ry ?? 0) + (kit.rand() < 0.5 ? Math.PI : 0) + (kit.rand() - 0.5) * 0.1 }; car(b, kit) } b.offset = was }
const tents: Thing = (b, kit) => {
  for (const [x, ry] of [[-2.1, 0.5], [2.1, -0.5]]) { const c = kit.pick([ORANGE, 0x3f8f86, 0x4f7fc1, 0xb5533f, YELLOW]); b.gable(c, shade(c, 0.6), 3, 1.6, 2.3, { x, y: -0.1, ry: ry + Math.PI / 2 }).box(shade(c, 0.45), 0.5, 1, 0.05, { x: x + Math.sin(ry) * 1.53, y: -0.1, z: Math.cos(ry) * 1.53, ry }) }
  for (let i = 0; i < 6; i++) b.blob(0x8d8680, 0.18, { x: Math.cos(i) * 0.6, y: 0.05, z: 2 + Math.sin(i) * 0.6 }, 0); b.cone(ORANGE, 0.34, 0.8, { z: 2 }, 6).cone(YELLOW, 0.18, 0.95, { z: 2 }, 5).cylinder(0x7a5a40, 0.18, 1.6, { x: -1.6, y: 0.18, z: 2.8, rz: Math.PI / 2, ry: 0.5 }, 7); person(b, kit, { x: 1.3, y: 0.1, z: 2.6, ry: -1.4 }, false); person(b, kit, { x: -1.3, y: 0.3, z: 2.7, ry: 1.4 }, false)
}
/** A rowing boat, pulled up out of the water. */
const beached: Thing = (b, kit) => { const c = kit.pick(SHIRTS); body(b, 1.8, 4, 0.8, { side: c, stripe: shade(c, 0.7), rail: WOOD, deck: 0x8a6a48, sunk: 0.14 }, { y: 0.04 }); for (const z of [-1.1, 0, 0.9]) b.box(0xd9b98a, 1.3, 0.08, 0.36, { y: 0.88, z }); b.box(0xd9b98a, 0.08, 0.06, 2.8, { x: 0.4, y: 1, ry: 0.1 }).cylinder(0xe9dfc6, 0.3, 0.14, { x: 1.4, z: 1.2 }, 9) }
const bales: Thing = (b, kit) => { for (let i = 0; i < 3; i++) { const p = { x: (i - 1) * 2.2 + kit.rand() * 0.4, y: 0.7, z: kit.rand() * 1.6, ry: kit.rand() * 0.8 }; b.cylinder(0xd2ab55, 0.8, 1.3, { ...p, rz: Math.PI / 2 }, 12).cylinder(0xb98f40, 0.5, 1.34, { ...p, x: p.x + 0.02, rz: Math.PI / 2 }, 10) } }
const tractor: Thing = (b, kit) => { b.box(RED, 1, 0.7, 2.2, { y: 0.7, z: 0.6 }).box(0x2f3036, 0.8, 0.3, 2.5, { y: 0.5, z: 0.4 }).box(RED, 1.7, 0.2, 1.1, { y: 1.2, z: -0.9 }).box(DARK, 0.7, 0.6, 0.2, { y: 1.3, z: -1.2 }).cylinder(DARK, 0.07, 1.1, { x: 0.3, y: 1.4, z: 1.2 }, 6); wheels(b, 0.95, [-0.9], 0.85); wheels(b, 0.7, [1.3], 0.5); person(b, kit, { y: 1.35, z: -0.8 }) }
const barn: Thing = b => { b.box(0xa8382c, 7, 4.2, 6, { y: -0.8 }).gable(0x6b6d75, 0xa8382c, 7.4, 2.2, 6.9, { y: 3.4 }).box(WHITE, 2.8, 2.8, 0.1, { y: -0.2, z: 3.03 }).box(0x8a2c22, 2.4, 2.6, 0.12, { y: -0.2, z: 3.05 }).box(0xb9bec5, 0.05, 0.01, 0.05); for (const r of [0.72, -0.72]) b.box(WHITE, 0.2, 3.3, 0.14 + r * 0.01, { x: Math.sin(r) * 1.6, y: -0.15, z: 3.1, rz: r }); b.cylinder(0xb9bec5, 1.2, 6.4, { x: 5.2, y: -0.8 }, 12).blob(0xd3d8dd, 1.2, { x: 5.2, y: 5.6 }) }
/** A dry stone wall with a gate in it. */
const wall: Thing = (b, kit) => { for (let i = 0; i < 12; i++) if (i !== 6) b.box(shade(0xa09a90, 0.86 + kit.rand() * 0.24), 0.98, 1 + kit.rand() * 0.16, 0.5, { x: (i - 5.5) * 0.98, y: -0.3, ry: (kit.rand() - 0.5) * 0.06 }); for (let k = 0; k < 3; k++) b.box(WOOD, 1, 0.1, 0.08, { x: 0.49, y: 0.1 + k * 0.3 }) }
/** Seals: they lie about, and there's always one looking up. */
const seals: Thing = (b, kit) => { for (let i = 0; i < 3; i++) { const c = kit.pick([0x6f7680, 0x59616b, 0x8d8a80]), x = (i - 1) * 1.7, z = kit.rand(), up = i === 1 ? 0.5 : 0.1; b.blob(c, 0.5, { x, y: 0.32, z, sz: 2, sy: 0.72 }).blob(c, 0.34, { x, y: 0.5 + up * 0.5, z: z + 0.8, sz: 1.2 }).blob(c, 0.25, { x, y: 0.6 + up, z: z + 1.1 }).blob(DARK, 0.07, { x, y: 0.6 + up, z: z + 1.35 }); pair(s => b.box(shade(c, 0.8), 0.6, 0.08, 0.26, { x: x + s * 0.5, y: 0.1, z: z + 0.4, ry: s * 0.4 }).box(shade(c, 0.8), 0.18, 0.08, 0.5, { x: x + s * 0.14, y: 0.16, z: z - 1.1, ry: s * -0.4 })) } }
const igloo: Thing = (b, kit) => { for (let r = 0; r < 5; r++) { const a = r / 5 * 1.4, w = Math.cos(a) * 1.9, n = 10 - r; for (let i = 0; i < n; i++) b.box(shade(0xe6f1fb, 0.88 + kit.rand() * 0.12), w * 6.1 / n, 0.44, 0.4, { x: Math.cos((i + r * 0.5) / n * 6.283) * w, y: Math.sin(a) * 1.9, z: Math.sin((i + r * 0.5) / n * 6.283) * w, ry: -(i + r * 0.5) / n * 6.283 + Math.PI / 2 }) } b.blob(0xe6f1fb, 0.6, { y: 1.8, sy: 0.4 }).box(0xdbe9f6, 1.5, 1.1, 1, { z: 2.1 }).box(0x33485e, 0.9, 0.85, 0.1, { z: 2.58 }) }
/** Where the scientists live: red, on legs, and full of tea. */
const station: Thing = (b, kit) => { for (const x of [-2.6, 0, 2.6]) pair(s => b.box(STEEL, 0.2, 2.2, 0.2, { x, y: -1, z: s * 1.2 })); b.box(0xd2422f, 7, 2.3, 3.2, { y: 1.1 }).box(WHITE, 7.1, 0.3, 3.3, { y: 1.9 }).box(0x7d2a20, 7.3, 0.2, 3.5, { y: 3.4 }); for (let i = -1; i <= 1; i++) b.box(0xffe2a0, 1.1, 0.7, 0.1, { x: i * 2.1, y: 2.3, z: 1.63 }); b.cylinder(STEEL, 0.06, 3, { x: 2.8, y: 3.6 }, 5).blob(WHITE, 0.7, { x: -2.2, y: 4 }).box(ORANGE, 1, 0.6, 0.05, { x: 3.3, y: 6 }); for (let i = 0; i < 3; i++) b.box(STEEL, 1, 0.12, 0.4, { x: 0, y: 0.7 - i * 0.4, z: 1.9 + i * 0.4 }); person(b, kit, { x: 2, z: 2.6 }) }
const crates: Thing = (b, kit) => { for (let i = 0; i < 4; i++) b.box(kit.pick([0xc79a62, 0x3f7fc1, ORANGE]), 1, 0.9, 1, { x: (i % 2) * 1.1 - 0.5, y: Math.floor(i / 3) * 0.9, z: i === 2 ? 1.1 : 0, ry: kit.rand() * 0.2 }); b.box(0xd2422f, 0.9, 0.5, 2, { x: 2.4, y: 0.25 }).box(DARK, 0.6, 0.2, 1, { x: 2.4, y: 0.75, z: -0.3 }).box(DARK, 1, 0.12, 2.4, { x: 2.4 }) }
const driftwood: Thing = (b, kit) => { for (let i = 0; i < 3; i++) b.cylinder(shade(0xb9a68a, 0.8 + kit.rand() * 0.3), 0.16, 1.6 + kit.rand() * 1.6, { x: i * 0.5 - 0.8, y: 0.14 + i * 0.05, z: kit.rand(), rz: Math.PI / 2, ry: kit.rand() * 3 }, 6, 0.08) }

/** What goes where on land. Each is [what, metres of shore it takes, how far back from the water, how often]. */
const SHORES: Record<'town' | 'farm' | 'wild' | 'rock' | 'ice', [Thing, number, number, number][]> = {
  town: [[parasol, 4.6, 3.4, 5], [windbreak, 5, 3.6, 2], [deckchairs, 4, 3.6, 3], [beached, 3.4, 3, 2], [huts, 9, 8.4, 4], [van, 7, 7.6, 1], [marquee, 8, 8, 3], [cars, 11, 9.6, 2]],
  farm: [[beached, 3.4, 3, 2], [driftwood, 3, 2.6, 2], [wall, 12, 8.4, 4], [bales, 7, 10, 3], [tractor, 4, 10, 1], [barn, 14, 14, 1.2], [parasol, 4.6, 3.4, 1]],
  wild: [[driftwood, 3, 2.6, 4], [tents, 8, 8, 3], [beached, 3.4, 3, 2], [seals, 6, 2.6, 2], [windbreak, 5, 3.6, 1]],
  rock: [[seals, 6, 3.6, 3], [driftwood, 3, 3, 1]],
  ice: [[igloo, 6, 8, 2], [station, 10, 9, 1], [crates, 6, 6, 2], [seals, 6, 3.4, 3], [tents, 8, 7.4, 1]],
}
const kindOf = (p: Place) => p.kind === 'rock' || p.kind === 'ice' ? p.kind : p.look ?? 'wild'

/** Everything along the shores that can be seen from the course. */
export function shores({ kit, course: { track, land }, ground, taken, off }: Site) {
  const { rand } = kit
  for (const [n, line] of land.outlines.entries()) {
    const list = SHORES[kindOf(land.isles[n] as Place)], total = list.reduce((s, t) => s + t[3], 0)
    for (const p of line) for (let k = 0; k < 2; k++) {
      let pick = rand() * total
      const [thing, wide, back] = list.find(t => (pick -= t[3]) <= 0) ?? list[0], o = land.seaward(p.x, p.z), x = p.x - o.x * back, z = p.z - o.z * back, r = wide / 2
      if (off(x, z) > track.half + 40 || land.shore(x, z) > -back * 0.72 || rand() < 0.35 || taken.some(([u, v, w]) => Math.hypot(u - x, v - z) < w + r)) continue
      taken.push([x, z, r]); thing(kit.solid.put({ x, z }, Math.atan2(o.x, o.z) + (rand() - 0.5) * 0.25, ground.height(x, z)), kit)
    }
  }
}

// --- On the water. ---

/** Rows of seats under a striped roof, on piles, facing +z. */
function stand(site: Site, at: Point & { yaw: number }, long: number, colour: number) {
  const { kit, people } = site, { rand } = kit, b = kit.solid.put(at, at.yaw), c = kit.clean.put(at, at.yaw), s = Math.sin(at.yaw), k = Math.cos(at.yaw), y0 = 1.1
  pair(e => site.walls.push(solid({ ...at, yaw: at.yaw + Math.PI / 2 }, long + 2, 1, e * 4), solid(at, 9, 1, e * (long / 2 + 0.5)))) // all four sides
  b.box(0xb48a5c, long + 2, 0.3, 9, { y: y0 - 0.3 }).box(0x7a5a40, long + 2.2, 0.36, 0.24, { y: y0 - 0.4, z: 4.5 })
  for (let u = -long / 2; u <= long / 2 + 0.1; u += long / 6) pair(e => b.cylinder(0x6b5140, 0.26, 4.4, { x: u, y: -3, z: e * 4.4 }, 8).cylinder(WHITE, 0.27, 0.16, { x: u, y: 1.4, z: e * 4.4 }, 8))
  for (let r = 0; r < 5; r++) {
    const v = 2 - r * 1.15, h = y0 + 0.3 + r * 0.6
    b.box(shade(0xb8b2a6, 0.86 + r * 0.03), long, h - y0, 1.15, { y: y0, z: v }); c.box(r % 2 ? colour : shade(colour, 0.84), long - 0.6, 0.16, 0.5, { y: h, z: v - 0.24 })
    for (let u = -long / 2 + 0.8; u < long / 2 - 0.6; u += 0.95) if (rand() < 0.75) people.push({ x: at.x + k * u + s * v, y: h, z: at.z - s * u + k * v, yaw: at.yaw, a: rand() * 6 })
  }
  b.box(0x8f9399, long + 0.1, 5.4, 0.25, { y: y0, z: -3.4 })
  for (let u = -long / 2; u <= long / 2 + 0.1; u += long / 4) b.box(DARK, 0.2, 6.4, 0.2, { x: u, y: y0, z: -3.1 }).box(DARK, 0.18, 0.2, 4.6, { x: u, y: 7.2, z: -1.2, rx: -0.12 })
  for (let i = 0, n = Math.round(long / 2); i < n; i++) c.box(i % 2 ? WHITE : colour, long / n, 0.12, 3.6, { x: (i + 0.5) * long / n - long / 2, y: 7.5, z: -1.8, rx: -0.12 }) // the back rows are in the shade
  for (const u of [-long / 2, 0, long / 2]) c.cylinder(0xe9e2d2, 0.06, 2.4, { x: u, y: 7.4, z: -3.2 }, 5).box(kit.pick(SHIRTS), 1.2, 0.7, 0.05, { x: u + 0.62, y: 9.1, z: -3.2 })
  bunting(c, [-long / 2, 2.5, 4.3], [0, 2.5, 4.3], 0.3); bunting(c, [0, 2.5, 4.3], [long / 2, 2.5, 4.3], 0.3); for (const u of [-long / 2, 0, long / 2]) b.cylinder(WHITE, 0.07, 1.6, { x: u, y: y0, z: 4.3 }, 6)
}
/** Boats tied up side by side, with everybody out on deck to watch. */
function raft(site: Site, at: Point & { yaw: number }, n: number) {
  const { kit, afloat } = site, { rand } = kit, s = Math.sin(at.yaw), k = Math.cos(at.yaw), tops: number[][] = []
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 3, kind = 1 + Math.floor(rand() * 2), x = at.x + k * u, z = at.z - s * u, b = afloat.put({ x, z }, at.yaw + (rand() < 0.3 ? Math.PI : 0))
    berth(site, at, kind, u); moored(kind, kit.pick(SHIRTS), b); tops.push([u, kind === 2 ? 8.4 : 2, kind === 2 ? 0.9 : 0.5])
    for (let j = 0; j < 3; j++) person(b, kit, { x: (rand() - 0.5) * 0.9, y: 0.72, z: [-1.9, -0.9, 2][j] + rand() * 0.3, ry: (rand() - 0.5) * 2 })
    pair(e => b.cylinder(WHITE, 0.16, 0.7, { x: e * 1.28, y: 0.1, z: -0.6 }, 7))
  }
  const b = afloat.put(at, at.yaw); for (let i = 1; i < n; i++) if (tops[i - 1][1] > 4 || tops[i][1] > 4) bunting(b, tops[i - 1], tops[i])
}
/** An orange boat with a marshal in it, waving a flag. */
function marshal(site: Site, at: Point & { yaw: number }) {
  const { kit, afloat } = site, b = afloat.put(at, at.yaw), c = kit.pick([YELLOW, 0x2f9d5b, 0x3f7fd0])
  site.walls.push(solid(at, 5.2, 2.4))
  pair(s => b.cylinder(ORANGE, 0.36, 3.6, { x: s * 0.86, y: 0.3, z: -2, rx: Math.PI / 2 }, 9).cylinder(ORANGE, 0.36, 1.5, { x: s * 0.86, y: 0.3, z: 1.55, rx: Math.PI / 2, ry: -s * 0.62 }, 9, 0.24).cylinder(DARK, 0.37, 0.3, { x: s * 0.86, y: 0.3, z: -2.25, rx: Math.PI / 2 }, 9).box(WHITE, 0.03, 0.18, 1.6, { x: s * 1.22, y: 0.24, z: -0.6 }))
  b.box(0x4a4e56, 1.3, 0.2, 3.5, { y: 0.08, z: -0.2 }).box(WHITE, 0.6, 0.8, 0.5, { y: 0.2, z: 0.3 }).box(GLASS, 0.6, 0.3, 0.05, { y: 1, z: 0.45, rx: -0.3 }).box(DARK, 0.5, 0.9, 0.5, { y: 0.2, z: -2.3 }).box(WHITE, 0.52, 0.16, 0.52, { y: 0.8, z: -2.3 })
  person(b, kit, { y: 0.4, z: -0.5 }, false); person(b, kit, { x: 0.3, y: 0.3, z: -1.4 }); b.cylinder(0xe9e2d2, 0.04, 1.9, { x: 0.7, y: 1, z: -1.4, rz: -0.35 }, 5).box(c, 1, 0.62, 0.04, { x: 1.75, y: 2.2, z: -1.4, rz: -0.35 })
}
/** A tall flag on a float, like a feather. */
export function feather(b: Batch, colour: Colour) {
  b.cylinder(DARK, 0.55, 0.3, { y: -0.08 }, 10, 0.5).cylinder(0xe9e2d2, 0.05, 4.2, { y: 0.2 }, 5)
  for (let i = 0; i < 6; i++) { const w = [0.72, 0.9, 0.98, 0.98, 0.86, 0.5][i]; b.box(i === 1 || i === 3 ? WHITE : colour, w, 0.56, 0.06, { x: w / 2 + 0.05, y: 1 + i * 0.56, rz: 0 }) }
}
/** A big blow-up mark for the outside of a bend. */
function mark(site: Site, at: Point & { yaw: number }, colour: number) { const b = site.afloat.put(at, at.yaw); site.walls.push(solid(at, 2.8, 2.8)); b.cylinder(colour, 1.35, 0.8, { y: -0.3 }, 14).cylinder(WHITE, 1.35, 0.7, { y: 0.5 }, 14).cylinder(colour, 1.35, 0.9, { y: 1.2 }, 14).cylinder(colour, 1.35, 0.35, { y: 2.1 }, 14, 0.9).cylinder(DARK, 1.42, 0.14, { y: -0.1 }, 14).cylinder(STEEL, 0.12, 0.3, { y: 2.45 }, 6) }
/** The floats round the inside of a bend: fat tubes on a rope. */
function boom(site: Site, from: number, to: number, d: number) {
  const { track } = site.course, long = 2.3, n = Math.round((to - from) * Math.max(0.3, 1 - Math.abs(d) / 90) / long)
  for (let i = 0; i < n; i++) {
    const a = track.beside(from + (to - from) * i / n, d), e = track.beside(from + (to - from) * (i + 1) / n, d), yaw = Math.atan2(e.x - a.x, e.z - a.z), l = Math.hypot(e.x - a.x, e.z - a.z) - 0.35, b = site.afloat.put(a, yaw), c = i % 4 < 2 ? ORANGE : WHITE
    b.cylinder(c, 0.5, l, { y: 0.22, rx: Math.PI / 2, z: 0 }, 10).cylinder(c, 0.28, 0.2, { y: 0.22, z: l, rx: Math.PI / 2 }, 10, 0.5).cylinder(c, 0.28, 0.2, { y: 0.22, z: 0, rx: -Math.PI / 2 }, 10).cylinder(DARK, 0.08, 0.5, { y: 0.22, z: l + 0.1, rx: Math.PI / 2 }, 6).cylinder(shade(c, 0.72), 0.52, 0.16, { y: 0.22, z: l / 2, rx: Math.PI / 2 }, 10)
  }
}
/** Rocks that stand up out of the sea, and what sits on them. */
function skerry(site: Site, at: Point, r: number, ice: boolean) {
  const { kit } = site, { rand } = kit, b = kit.solid.put(at, rand() * 6)
  for (let i = 0; i < 4; i++) { const a = i * 1.7, e = i ? r * 0.75 : 0, w = r * (i ? 0.36 + rand() * 0.24 : 0.75); b.blob(ice ? shade(0xcfe4f5, 0.9 + rand() * 0.14) : shade(0x8d8680, 0.86 + rand() * 0.24), w, { x: Math.cos(a) * e, y: 0.05, z: Math.sin(a) * e, sy: i ? 0.8 : ice ? 1.7 : 1.25, rx: rand(), ry: rand() * 3 }, i ? 0 : 1) }
  if (!ice) { b.blob(0x7f9a48, r * 0.42, { y: r * 0.72, sy: 0.4 }); for (let i = 0; i < 3; i++) b.blob(0xf4f6f7, 0.2, { x: (i - 1) * 0.6, y: r * 0.9, sz: 1.6 }).blob(0xf4f6f7, 0.12, { x: (i - 1) * 0.6, y: r * 0.9 + 0.22, z: 0.24 }).cone(YELLOW, 0.05, 0.2, { x: (i - 1) * 0.6, y: r * 0.9 + 0.22, z: 0.34, rx: Math.PI / 2 }, 4) }
}

/** Everything on the water beside the course: seats by the start, boats full of people, marshals, flags and marks. */
export function afloat(site: Site) {
  const { course: { track, land }, taken, off, kit } = site, { rand } = kit, ice = track.def.light === 'snow'
  /** Beside the course, facing it, if there's enough water: `d` is from the buoys to its middle. */
  const beside = (s: number, side: number, d: number, r: number, deep = 1.4) => {
    const p = track.beside(s, side * (track.half + d)), yaw = p.yaw + side * Math.PI / 2
    if (p.x < 6 - 40 || p.z < 6 - 40 || land.shore(p.x, p.z) < Math.min(r, deep + r * 0.5) || off(p.x, p.z) < track.half + d - 0.6 || taken.some(([x, z, w]) => Math.hypot(x - p.x, z - p.z) < w + r)) return
    taken.push([p.x, p.z, r]); return { x: p.x, z: p.z, yaw }
  }
  for (const b of track.bends) {
    if (track.boom((b.from + b.to) / 2) !== b) continue
    boom(site, b.from - 4, b.to + 4, b.side * (track.half + 0.5))
    for (const t of [0.12, 0.5, 0.88]) { const p = beside(b.from + (b.to - b.from) * t, -b.side, 3.4, 1.6); if (p) mark(site, p, t === 0.5 ? YELLOW : RED) }
  }
  for (const s of [26, 60, -26, -58]) pair(side => { const at = beside(s, side, 9.5, 12, -7); if (at && [-12, 12].every(u => { const p = ahead(at, 4.5, u); return off(p.x, p.z) > track.half + 2 })) stand(site, at, 22, s === 26 || s === -26 ? RED : 0x3f7fd0) })
  for (let s = 12; s < track.length; s += 17) pair(side => { if (rand() < 0.3) return; const at = beside(s, side, 2.9, 0.8); if (at) site.flags.push({ ...at, yaw: at.yaw + Math.PI / 2, r: 0.5, kind: 'feather' + Math.floor(s / 90) % 3, down: false, dx: 0, dz: 0, wobble: 0 }) })
  for (let s = 44; s < track.length; s += 58) { const at = beside(s, Math.floor(s / 58) % 2 ? 1 : -1, 5.4, 2.6) ?? beside(s, Math.floor(s / 58) % 2 ? -1 : 1, 5.4, 2.6); if (at) marshal(site, at) }
  for (let s = 0; s < track.length; s += 21) pair(side => { if (rand() < 0.42) return; const n = 2 + Math.floor(rand() * 3), at = beside(s, side, 9.6 + rand() * 6, n * 1.5 + 2.6, 2.4); if (at) raft(site, at, n) })
  for (let s = 9; s < track.length; s += 26) pair(side => { if (rand() < 0.35) return; const r = 1.1 + rand() * 1.5, at = beside(s, side, 7 + rand() * 15, r + 1); if (at) { site.walls.push(solid(at, r * 2.2, r * 2.2)); skerry(site, at, r, ice) } })
}
