import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Batch } from '../sea/Shapes'
import type { Colour, Place } from '../sea/Shapes'

// The boatyard's tools. Most of them came from cars.ts in Tiny Tarmac: Open Wheels.
export const CHROME = 0xd3d8dd, BLACK = 0x15161a
export const BODY = 0xffffff // in the painted parts, white is whatever colour the boat is
export type V = [x: number, y: number, z: number]
type Line = (t: number) => number
/** What something is made of, and its colour. */
export type Skin = [on: 'paint' | 'trim' | 'shine', colour: Colour]
export const pair = (f: (side: number) => void) => { f(-1); f(1) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n))
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }
/** A smooth line through some points that never overshoots them. */
function line(keys: [at: number, value: number][]): Line {
  const n = keys.length, d = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const m = keys.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return at => {
    if (at <= keys[0][0]) return keys[0][1]
    if (at >= keys[n - 1][0]) return keys[n - 1][1]
    const i = keys.findIndex(([x]) => x > at) - 1, w = keys[i + 1][0] - keys[i][0], t = (at - keys[i][0]) / w, u = 1 - t
    return keys[i][1] * (1 + 2 * t) * u * u + m[i] * w * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * w * t * t * u
  }
}
/** Rows of points as a surface that faces away from the middle of the boat. */
export function sheet(rows: V[][]) {
  const p: number[] = []
  const tri = (a: V, b: V, c: V) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    p.push(...a, ...((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.2) > 0 ? [...b, ...c] : [...c, ...b]))
  }
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < rows[k].length - 1; j++) { tri(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1]); tri(rows[k][j], rows[k + 1][j + 1], rows[k + 1][j]) }
  return solid(p)
}

/** The shape of a hull, each line given along it from the stern (0) to the bow (1), in metres. */
export interface Form {
  z: [stern: number, bow: number]
  /** Half the width at the rail, and the heights of the rail and the keel. */
  half: Line; rail: Line; keel: Line
  /** Where the bottom turns into the side: how far out, and how far up, as shares. */
  chine: [number, number]
  /** How hollow the sides are at the bow, 0 to 1. */
  flare?: number
  /** How much higher the middle of the deck is than the rail. */
  crown: number
  /** Holes in the deck, from back to front, and the height of the floor. */
  pits?: [number, number, number][]
  bottom: Skin; boot: Skin; side: Skin; rim: Skin; inside: Skin; deck: Skin[]; floor: Skin
}
/** One slice of a simple shape: where its middle is, half its width and height, and how square it is. */
interface Slice { z: number; x?: number; y: number; w: number; h: number; p?: number }

/** Everything that goes into a boat, or a part of one, sorted by what it's made of. */
export class Kit {
  /** Painted, matt, shiny, see-through, and lit up. */
  paint = new Batch(); trim = new Batch(); shine = new Batch(); glass = new Batch(); lamp = new Batch()
  badges: { p: number[]; uv: number[] } = { p: [], uv: [] }
  private form!: Form

  private at(z: number) { const { z: [from, to], half, rail, keel, chine } = this.form, t = (z - from) / (to - from), h = Math.max(0.015, half(t)), r = rail(t), k = Math.min(r - 0.03, keel(t)); return { t, h, r, k, cy: k + (r - k) * chine[1] } }
  /** Half the width of the hull, `u` of the way up from the chine to the rail. */
  private out(u: number, z: number) { const { t, h } = this.at(z), { chine, flare = 0 } = this.form; return h * mix(chine[0], 1, u + flare * Math.max(0, t * 2 - 1) * (u * u - u)) }
  /** Half the width of the hull at a height. */
  side(y: number, z: number) { const { r, cy } = this.at(z); return this.out(Math.max(0, Math.min(1, (y - cy) / (r - cy))), z) }
  /** Height of the deck. */
  top(x: number, z: number) { const { h, r } = this.at(z), w = Math.max(0.01, h - 0.13); return r + this.form.crown * (1 - Math.min(1, Math.abs(x) / w) ** 2) * Math.min(1, h) }

  /**
   * Skins a hull: strips running from the keel, out to the chine, up over the rail and across the deck, on both sides.
   * The stern is closed in rows, from the keel up to the middle of the deck. No row overlaps another, or they would flicker.
   */
  hull(f: Form) {
    this.form = f
    const [from, to] = f.z, pits = f.pits ?? [], planks = f.deck.length
    const slice = (z: number, floor?: number): V[] => {
      const { h, r, k, cy } = this.at(z), cx = h * f.chine[0], w = Math.max(0, h - 0.13)
      return [[0, k, z], [cx * 0.5, mix(k, cy, 0.5), z], [cx, cy, z], [cx + (h - cx) * 0.12, cy + 0.012, z], ...steps(0, 1, 5).slice(1).map((u): V => [this.out(u, z), mix(cy, r, u), z]), [w, r, z], [w, floor ?? r, z],
        ...steps(0, 1, planks).slice(1).map((u): V => [w * (1 - u), floor ?? r + f.crown * (1 - (1 - u) ** 2) * Math.min(1, h), z])]
    }
    const pit = (z: number) => pits.find(([a, c]) => z > a && z < c), zs = [...steps(from, to, 44), ...pits.flatMap(([a, c]) => [a, c])].sort((a, c) => a - c), rings: V[][] = []
    for (const z of zs) { const back = pit(z - 1e-3), front = pit(z + 1e-3); rings.push(slice(z, back?.[2])); if (back !== front) rings.push(slice(z, front?.[2])) }
    const lots = new Map<Skin, number[]>(), quad = (s: Skin, p: V[], side: number) => { let l = lots.get(s); if (!l) lots.set(s, l = []); for (const i of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) l.push(p[i][0] * side, p[i][1], p[i][2]) }
    const strips = [f.bottom, f.bottom, f.boot, f.boot, f.side, f.side, f.side, f.side, f.rim, f.inside]
    for (let i = 1; i < rings.length; i++) for (let k = 0; k + 1 < rings[0].length; k++) {
      const a = rings[i - 1], c = rings[i], step = a[0][2] === c[0][2]
      if (step && k < 9) continue
      const skin = k < 10 ? strips[k] : step ? f.inside : pit((a[0][2] + c[0][2]) / 2) ? f.floor : f.deck[k - 10]
      pair(s => quad(skin, [a[k], c[k], c[k + 1], a[k + 1]], s))
    }
    const back = rings[0]
    for (let k = 0; k + 1 < back.length; k++) if (back[k + 1][1] > back[k][1] + 1e-4) pair(s => quad(k < 2 ? f.bottom : k < 4 ? f.boot : f.side, [[0, back[k][1], from], back[k], back[k + 1], [0, back[k + 1][1], from]], -s))
    for (const [[on, colour], l] of lots) this[on].add(solid(l), colour)
    return this
  }
  /** A rubbing strip all the way round, just below the rail. */
  rub([on, colour]: Skin, r = 0.045, drop = 0.06) {
    const [from, to] = this.form.z, half = steps(from + 0.01, to - 0.02, 22).map((z): V => { const { r: y } = this.at(z); return [this.side(y - drop, z) + r * 0.25, y - drop, z] })
    return this.pipe(this[on], colour, [...half, ...half.map(([x, y, z]): V => [-x, y, z]).reverse()], r, 7, 2)
  }
  /** Ribs along the bottom that throw the water out sideways. */
  strakes([on, colour]: Skin, until = 0.8) {
    const [from, to] = this.form.z
    for (const u of [0.42, 0.72]) pair(s => this.pipe(this[on], colour, steps(from + 0.02, mix(from, to, until), 9).map((z): V => { const { h, k, cy } = this.at(z); return [s * h * this.form.chine[0] * u, mix(k, cy, u), z] }), 0.03, 5, 2))
    return this
  }

  /** A smooth shape through some slices, closed at both ends. `both` makes one on each side of the boat. */
  loft(b: Batch, colour: Colour, slices: Slice[], both = false, n = 22) {
    const keys = (f: (s: Slice) => number) => line(slices.map(s => [s.z, f(s)])), x = keys(s => s.x ?? 0), y = keys(s => s.y), w = keys(s => s.w), h = keys(s => s.h), p = keys(s => s.p ?? 2)
    const z0 = slices[0].z, z1 = slices[slices.length - 1].z, count = Math.max(6, Math.ceil((z1 - z0) / 0.1))
    const rings = steps(z0, z1, count).map(z => Array.from({ length: n }, (_, i): V => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / p(z); return [x(z) + Math.sign(c) * Math.abs(c) ** e * w(z), y(z) + Math.sign(s) * Math.abs(s) ** e * h(z), z] }))
    const middle = (r: V[]): V => [r.reduce((t, q) => t + q[0], 0) / n, r.reduce((t, q) => t + q[1], 0) / n, r[0][2]], out: number[] = [], tri = (q: V, r: V, s: V) => { out.push(...q, ...r, ...s); if (both) out.push(-q[0], q[1], q[2], -s[0], s[1], s[2], -r[0], r[1], r[2]) }
    const a = middle(rings[0]), c = middle(rings[count])
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(a, rings[0][j], rings[0][i]); tri(c, rings[count][i], rings[count][j]); for (let k = 0; k < count; k++) { tri(rings[k][i], rings[k][j], rings[k + 1][j]); tri(rings[k][i], rings[k + 1][j], rings[k + 1][i]) } }
    b.add(solid(out), colour); return this
  }
  /** One blade of a wing, right across the boat: half its span, how long it is, and how steep. */
  blade(b: Batch, colour: Colour, half: number, long: number, y: number, z: number, pitch: number, thick = 0.16) {
    const profile = [[0.5, 0], [0.42, 0.5], [0.2, 0.62], [-0.15, 0.4], [-0.5, 0.05], [-0.15, -0.14], [0.2, -0.24], [0.42, -0.3]], out: number[] = [], n = profile.length, c = Math.cos(pitch), s = Math.sin(pitch)
    const [a, e] = [-half, half].map(x => profile.map(([u, v]): V => { const f = u * long, g = v * long * thick; return [x, y - f * s + g * c, z + f * c + g * s] })), tri = (p: V, q: V, r: V) => out.push(...p, ...q, ...r)
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(a[i], e[j], a[j]); tri(a[i], e[i], e[j]) }
    for (let i = 1; i < n - 1; i++) { tri(a[0], a[i], a[i + 1]); tri(e[0], e[i + 1], e[i]) }
    b.add(solid(out), colour); return this
  }
  /** A flat plate standing up along the boat, on both sides if x isn't 0, through [z, y] corners. */
  plate(b: Batch, colour: Colour, x: number, thick: number, corners: [number, number][]) {
    const out: number[] = [], n = corners.length, area = corners.reduce((t, [z, y], i) => { const [u, v] = corners[(i + 1) % n]; return t + z * v - u * y }, 0), c = area < 0 ? corners : [...corners].reverse()
    for (const s of x ? [-1, 1] : [1]) {
      const at = ([z, y]: [number, number], o: number): V => [s * x + o * thick / 2, y, z]
      for (let i = 1; i < n - 1; i++) { out.push(...at(c[0], 1), ...at(c[i], 1), ...at(c[i + 1], 1)); out.push(...at(c[0], -1), ...at(c[i + 1], -1), ...at(c[i], -1)) }
      for (let i = 0; i < n; i++) { const p = c[i], q = c[(i + 1) % n]; out.push(...at(p, 1), ...at(p, -1), ...at(q, -1), ...at(p, 1), ...at(q, -1), ...at(q, 1)) }
    }
    b.add(solid(out), colour); return this
  }
  /** A bent pipe through some points. */
  pipe(b: Batch, colour: Colour, path: V[], r: number, sides = 8, fine = 6) { b.add(new TubeGeometry(new CatmullRomCurve3(path.map(p => new Vector3(...p))), path.length * fine, r, sides), colour); return this }
  /** A box with soft edges. Its `y` is the middle, unlike Batch's boxes. */
  soft(b: Batch, colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { b.add(new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < 0.2 ? 1 : 2, r), colour, place); return this }
  ring(b: Batch, colour: Colour, r: number, thick: number, place: Place = {}, fine = 24) { b.add(new TorusGeometry(r, thick, 8, fine), colour, place); return this }
  ball(b: Batch, colour: Colour, r: number, place: Place = {}) { b.add(r < 0.1 ? new SphereGeometry(r, 8, 6) : new SphereGeometry(r, 16, 11), colour, place); return this }
  /** A straight pipe from one place to another. */
  rod(a: V, b: V, r: number, to = this.shine, colour: Colour = CHROME) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z), l = Math.hypot(flat, y)
    to.add(new CylinderGeometry(r, r, l, 8).translate(0, l / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** A round thing lying along the boat, its middle at `z`: exhausts, tanks, drums. */
  drum(b: Batch, colour: Colour, r: number, l: number, place: Place, sides = 16, tip = r) { b.add(new CylinderGeometry(tip, r, l, sides).rotateX(Math.PI / 2), colour, place); return this }

  /** A strip of paint that follows the deck, through [x, z]. `both` repeats it on the other side. */
  onDeck(path: [number, number][], wide: number, [on, colour]: Skin, both = true, lift = 0.012) { return this.strip(path, wide, (x, z, s) => [s * x, this.top(x, z) + lift, z], this[on], colour, both) }
  /** The same along both sides, through [z, height]. */
  onSide(path: [number, number][], wide: number, [on, colour]: Skin, lift = 0.012) { return this.strip(path, wide, (z, y, s) => [s * (this.side(y, z) + lift), y, z], this[on], colour) }
  private strip(path: [number, number][], wide: number, at: (u: number, v: number, side: number) => V, b: Batch, colour: Colour, both = true) {
    const fine = path.flatMap(([u, v], i) => { if (!i) return [[u, v]]; const [a, c] = path[i - 1], n = Math.ceil(Math.hypot(u - a, v - c) / 0.12); return steps(0, 1, n).slice(1).map(t => [mix(a, u, t), mix(c, v, t)]) }), across = Math.max(1, Math.ceil(wide / 0.1))
    for (const s of both ? [-1, 1] : [1]) b.add(sheet(fine.map(([u, v], i) => { const [a, c] = fine[Math.max(0, i - 1)], [e, f] = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(e - a, f - c) || 1; return steps(-wide / 2, wide / 2, across).map(o => at(u - (f - c) / l * o, v + (e - a) / l * o, s)) })), colour)
    return this
  }
  /** White circles for the number: one lying on the deck, read from behind, and one on each side, on the hull or on something flat at `x`. */
  number([tz, tr]: [z: number, r: number], [dz, dy, dr, x]: [z: number, y: number, r: number, x?: number]) {
    const { p, uv } = this.badges, n = 8
    const patch = (at: (u: number, v: number) => V) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { p.push(...at(a / n * 2 - 1, b / n * 2 - 1)); uv.push(a / n, b / n) } }
    patch((u, v) => [-u * tr, this.top(u * tr, tz + v * tr) + 0.024, tz + v * tr])
    pair(s => patch((u, v) => [s * ((x ?? this.side(dy + v * dr, dz - s * u * dr)) + 0.024), dy + v * dr, dz - s * u * dr]))
    return this
  }

  /** A seat with a pleated cushion. `y` is the floor it stands on. */
  seat(colour: Colour, piping: Colour, w: number, { x = 0, y = 0, z = 0 }: Place, tall = 0.62) {
    const n = Math.max(3, Math.round(w / 0.17)), d = w / n
    this.soft(this.trim, piping, w + 0.06, 0.2, 0.62, { x, y: y + 0.14, z }).soft(this.trim, piping, w + 0.06, tall + 0.1, 0.1, { x, y: y + 0.3 + tall / 2, z: z - 0.4, rx: -0.16 })
    for (let i = 0; i < n; i++) { const o = x - w / 2 + d * (i + 0.5); this.soft(this.trim, colour, d * 0.98, 0.16, 0.62, { x: o, y: y + 0.27, z: z + 0.01 }, 0.06).soft(this.trim, colour, d * 0.98, tall, 0.14, { x: o, y: y + 0.36 + tall / 2, z: z - 0.35, rx: -0.16 }, 0.06) }
    return this
  }
  /** Steering wheel and column. */
  wheel(x: number, y: number, z: number, colour: Colour = BLACK, r = 0.2) {
    this.ring(this.trim, colour, r, 0.024, { x, y, z, rx: 0.5 }).rod([x, y, z], [x, y - 0.16, z + 0.3], 0.028, this.trim, 0x3a3b43).ball(this.shine, CHROME, 0.04, { x, y, z })
    for (const a of [0.5, 2.6, 4.71]) this.rod([x, y, z], [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.88, z + Math.sin(a) * r * 0.48], 0.014)
    return this
  }
  /** Dials in a row, facing back. */
  dials(at: [number, number][], z: number, r = 0.07) { for (const [x, y] of at) { this.ring(this.shine, CHROME, r, 0.012, { x, y, z }, 16).drum(this.trim, 0xf6f3ea, r, 0.02, { x, y, z }).soft(this.trim, 0xdf3b30, 0.012, r * 0.8, 0.01, { x: x + 0.01, y: y + r * 0.3, z: z - 0.014, rz: x * 3 }, 0.003) } return this }
  /** A cleat, for tying up to. */
  cleat(x: number, y: number, z: number, ry = 0) { return this.soft(this.shine, CHROME, 0.05, 0.05, 0.26, { x, y: y + 0.08, z, ry }, 0.02).soft(this.shine, CHROME, 0.05, 0.1, 0.08, { x, y: y + 0.035, z, ry }, 0.015) }
  /** Somebody sitting down in a lifejacket, holding on to something at `hands`. Their head goes on afterwards, at the place it returns. */
  sitter(suit: Colour, jacket: Colour, { x = 0, y = 0, z = 0 }: Place, hands: [V, V], skin: Colour = 0xf0b48a): V {
    this.soft(this.trim, suit, 0.46, 0.6, 0.28, { x, y: y + 0.34, z, rx: -0.08 }, 0.1).soft(this.trim, jacket, 0.52, 0.46, 0.36, { x, y: y + 0.38, z, rx: -0.08 }, 0.1).soft(this.trim, 0x26272d, 0.56, 0.06, 0.41, { x, y: y + 0.27, z, rx: -0.08 }, 0.02).soft(this.shine, CHROME, 0.08, 0.075, 0.05, { x, y: y + 0.27, z: z + 0.2 }, 0.01)
    pair(s => {
      const hand = hands[s > 0 ? 1 : 0], elbow: V = [x + s * 0.36, y + 0.3, z + 0.2]
      this.rod([x + s * 0.27, y + 0.54, z], elbow, 0.075, this.trim, suit).ball(this.trim, suit, 0.078, { x: elbow[0], y: elbow[1], z: elbow[2] }).ball(this.trim, suit, 0.095, { x: x + s * 0.26, y: y + 0.55, z }).rod(elbow, hand, 0.06, this.trim, suit).ball(this.trim, skin, 0.07, { x: hand[0], y: hand[1], z: hand[2] })
      this.rod([x + s * 0.13, y + 0.1, z], [x + s * 0.16, y + 0.14, z + 0.5], 0.1, this.trim, suit).rod([x + s * 0.16, y + 0.14, z + 0.5], [x + s * 0.17, y - 0.26, z + 0.66], 0.08, this.trim, suit).soft(this.trim, 0x26272d, 0.15, 0.1, 0.28, { x: x + s * 0.17, y: y - 0.3, z: z + 0.72 }, 0.04)
    })
    this.rod([x, y + 0.6, z], [x, y + 0.74, z + 0.01], 0.08, this.trim, skin)
    return [x, y + 0.88, z + 0.03]
  }
}
