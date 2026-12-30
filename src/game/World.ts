import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Color, Vector3 } from 'three'
import { beam, buoy, Buoys, dispose, Flags, Gulls, words } from '../sea/Effects'
import { model, moored } from '../sea/Fleet'
import type { Mood } from '../sea/Light'
import { boulder, CREAM, DARK, GLASS, Ground, house, jetty, Kit, noise, RED, scatter, sheep, STEEL, WHITE, YELLOW } from '../sea/Scenery'
import { ahead, far } from '../sea/Sea'
import type { Point, Sea } from '../sea/Sea'
import { Batch, flat, seeded, shade, snow } from '../sea/Shapes'
import { Water } from '../sea/Water'
import { RAMP } from './Boat'
import type { Course } from './Coast'
import type { Place } from './Courses'

const INK = 0x0b2430, ORANGE = 0xf07a22, GREEN = 0x2f9d5b, SHIRTS = [0xdf3b30, 0xffbe3d, 0x4fb0c9, 0xf6f3ea, 0x74b98a, 0xe98a7a, 0x8d5bd1, 0x3f7fd0]
const m4 = new Matrix4(), q = new Quaternion(), p3 = new Vector3(), one = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0)
const decal = (b: Batch, opacity: number) => { const m = new Mesh(b.geometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity })); m.renderOrder = 1; return m }

/** One course: the islands, the marks that show the way, and everybody who has come to watch. */
export class World {
  readonly root = new Group()
  readonly course: Course
  private water: Water
  private kit: Kit
  private buoys: Buoys
  private flags = new Flags()
  private gulls: Gulls
  private lamp?: Mesh
  private floats: { mesh: InstancedMesh; at: Point[] }[] = []
  private ramps: { mesh: Group; x: number; z: number; yaw: number }[] = []
  private moored: { mesh: Group; x: number; z: number; yaw: number }[] = []
  private crowd: { mesh: InstancedMesh; at: { x: number; y: number; z: number; yaw: number; a: number }[] }[] = []

  constructor(course: Course) {
    const { track, land } = this.course = course, { def } = track, kit = this.kit = new Kit(def.name.length * 977 + 13), rand = seeded(def.name.length * 331 + 7)
    const off = (x: number, z: number) => { let d = Infinity; for (let i = 0; i < track.points.length; i += 3) d = Math.min(d, (track.points[i].x - x) ** 2 + (track.points[i].z - z) ** 2); return Math.sqrt(d) }
    // Houses in rows, wherever a village has room for them.
    const bare = new Ground(land, []), homes: { x: number; z: number; y: number; r: number }[] = [], light = def.lighthouse && { x: def.lighthouse[0], z: def.lighthouse[1] }
    const look = (x: number, z: number) => (land.isle(x, z) as Place).look
    for (let r = 0; r * 9.4 < land.depth; r++) for (let c = 0; c * 8.2 < land.width; c++) {
      const x = c * 8.2 + (r % 2) * 4 + rand() * 1.6, z = r * 9.4 + rand() * 1.6, d = -land.shore(x, z), kind = look(x, z)
      if (d < 7 || d > 30 || !kind || kind === 'wild' || rand() < (kind === 'town' ? 0.12 : 0.8) || light && far(light, { x, z }) < 13) continue
      homes.push({ x, z, r: 4.4, y: Math.max(1.5, bare.height(x, z)) })
    }
    const flats = light ? [...homes, { ...light, r: 5, y: 2.6 }] : homes, ground = new Ground(land, flats)
    this.water = new Water(land)
    homes.forEach(h => house(kit, h.x, h.z, h.y, (rand() - 0.5) * 0.3))
    if (light) { lighthouse(kit, light); this.lamp = beam(light) }
    scatter(kit, land, ground, 1700, (x, z) => (land.isle(x, z).kind !== 'ice') && !homes.some(h => Math.hypot(h.x - x, h.z - z) < 5.4) && !(light && far(light, { x, z }) < 9))
    this.buoys = new Buoys(land.posts, { green: b => buoy(b, GREEN, GREEN), red: b => buoy(b, RED, RED) })
    this.gulls = new Gulls(land.isles.map(i => ({ x: i.shape.reduce((s, [x]) => s + x, 0) / i.shape.length, z: i.shape.reduce((s, [, z]) => s + z, 0) / i.shape.length })))
    // Jetties and moorings, where they won't be run over.
    const shore = land.outlines.flatMap((line, i) => (def.isles[i].look ? line : []).map(p => { const o = land.seaward(p.x, p.z); return { x: p.x - o.x * 0.5, z: p.z - o.z * 0.5, yaw: Math.atan2(o.x, o.z), out: off(p.x, p.z) - track.half } })), piers: Point[] = [], inside = (p: Point) => p.x > 8 && p.z > 8 && p.x < land.width - 8 && p.z < land.depth - 8
    for (const p of shore) {
      const end = ahead(p, 12)
      if (piers.length > 5 || !inside(end) || off(end.x, end.z) < track.half + 8 || land.shore(end.x, end.z) < 7 || piers.some(o => far(o, p) < 50)) continue
      const colour = kit.pick([YELLOW, 0x4fb0c9, 0xe98a7a]); piers.push(p); jetty(kit, p, 10, 3.2, colour); const f = ahead(p, 7.6, 1.5); this.flags.add(f.x, 6.4, f.z, colour)
    }
    for (let i = 0; i < 900 && this.moored.length < 14; i++) { // ponytail: scenery, not walls. They're far enough off the course that only a very lost boat goes through one
      const x = rand() * land.width, z = rand() * land.depth, d = land.shore(x, z)
      if (!inside({ x, z }) || d < 5 || d > 26 || off(x, z) < track.half + 13 || this.moored.some(o => far(o, { x, z }) < 13) || piers.some(o => far(o, { x, z }) < 15)) continue
      const mesh = model(moored(this.moored.length % 3, kit.pick(SHIRTS))); mesh.position.set(x, 0, z); this.moored.push({ mesh, x, z, yaw: rand() * 6 })
    }
    this.marks()
    this.spectators(ground, off, rand)
    this.root.add(this.water.root, ...ground.meshes(), kit.root(), this.buoys.root, this.flags.root, this.gulls.mesh, this.gulls.shadows, ...this.moored.map(m => m.mesh), ...this.ramps.map(r => r.mesh))
    if (this.lamp) this.root.add(this.lamp)
    // The name of the course, on the water by the start line.
    const at = track.beside(58, 0), turn = Math.abs(Math.sin(at.yaw)) > 0.7 ? 0 : Math.PI / 2
    void document.fonts.load('italic 900 100px Barlow').then(() => this.root.add(words(def.name.toUpperCase(), '#ffffff', turn ? 26 : 34, at.x, at.z, { opacity: 0.5, ry: turn })))
  }
  /** What shows the way: floats round the bends, arrows, ramps, and a chequered line to finish at. */
  private marks() {
    const { track } = this.course, lists: Point[][] = [[], []], arrows = new Batch()
    for (const b of track.bends) {
      const boom = track.boom((b.from + b.to) / 2) === b
      if (boom) { let i = 0; for (let s = b.from - 4; s < b.to + 4; s += 1.25 * track.half / (track.half - Math.min(track.half * 0.4, 4))) lists[Math.floor(i++ / 3) % 2].push(track.beside(s, b.side * (track.half + 0.5))) }
      for (let s = b.from - 16; s < b.to; s += 13) { const f = track.beside(s, 0), h = f.yaw; for (const k of [-1, 1]) arrows.poly(YELLOW, [[0, 2.2], [k * 2.4, -0.4], [k * 2.4, -1.9], [0, 0.7]], { x: f.x, y: 0.07, z: f.z, ry: h }) }
    }
    lists.forEach((at, i) => { const b = new Batch().blob(i ? WHITE : ORANGE, 0.6, { y: 0.12, sy: 0.85 }, 1), mesh = new InstancedMesh(b.geometry(), flat(), Math.max(1, at.length)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = at.length; this.floats.push({ mesh, at }); this.root.add(mesh) })
    this.root.add(decal(arrows, 0.5))
    for (const [at, d] of track.def.ramps) {
      const f = track.beside(at * track.length, d), mesh = model(ramp()); mesh.position.set(f.x, 0, f.z); mesh.rotation.y = f.yaw
      this.ramps.push({ mesh, x: f.x, z: f.z, yaw: f.yaw })
    }
    // The line, and a gantry over it.
    const line = new Batch(), n = Math.round(track.half * 2 / 1.5), size = track.half * 2 / n
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) line.quad((i + k) % 2 ? INK : WHITE, size, size, (i + 0.5) * size - track.half, (k - 1) * size, 0.08)
    const mark = decal(line, 0.92), at = track.at(0), gantry = new Batch(), w = track.half + 2.2
    mark.position.set(at.x, 0, at.z); mark.rotation.y = at.yaw
    for (const s of [-1, 1]) {
      gantry.cylinder(RED, 1.7, 0.9, { x: s * w, y: -0.35 }, 14).cylinder(WHITE, 1.72, 0.28, { x: s * w, y: 0 }, 14).cylinder(STEEL, 0.24, 7.4, { x: s * w }, 8)
      for (let i = 0; i < 4; i++) gantry.cylinder(i % 2 ? WHITE : RED, 0.42, 1.1, { x: s * w, y: 1.6 + i * 1.1 }, 10)
    }
    gantry.box(DARK, w * 2, 0.14, 0.5, { y: 7.3 })
    const m = Math.round(w * 2 / 0.7)
    for (let i = 0; i < m; i++) for (let k = 0; k < 2; k++) gantry.box((i + k) % 2 ? INK : WHITE, w * 2 / m, 0.7, 0.14, { x: (i + 0.5) * w * 2 / m - w, y: 5.9 + k * 0.7, rx: -0.5 })
    const top = model(gantry); top.position.set(at.x, 0, at.z); top.rotation.y = Math.cos(at.yaw) > 0.7 ? at.yaw + Math.PI : at.yaw
    this.root.add(mark, top)
  }
  /** A crowd wherever there's land beside the course: people, or penguins where there's nobody else. */
  private spectators(ground: Ground, off: (x: number, z: number) => number, rand: () => number) {
    const { track, land } = this.course, people: World['crowd'][number]['at'] = [], birds: typeof people = [], flock: typeof people = []
    for (const p of land.outlines.flat()) {
      const o = land.seaward(p.x, p.z), near = off(p.x, p.z) - track.half
      for (let k = 0; k < 3; k++) {
        const back = 2 + rand() * 4.5, x = p.x - o.x * back + rand() - 0.5, z = p.z - o.z * back + rand() - 0.5, spot = { x, y: ground.height(x, z), z, yaw: Math.atan2(o.x, o.z) + rand() - 0.5, a: rand() * 6 }, isle = land.isle(x, z) as Place
        if (near > 30 || land.shore(x, z) > -1.5 || rand() < 0.3) continue
        if (isle.kind === 'ice') birds.push(spot); else if (noise(x / 11, z / 11) > (isle.look === 'town' ? 0.35 : 0.62)) people.push(spot)
      }
    }
    for (let i = 0; i < 700 && flock.length < 34; i++) { const x = rand() * land.width, z = rand() * land.depth; if ((land.isle(x, z) as Place).look === 'farm' && land.shore(x, z) < -9 && noise(x / 26 + 5, z / 26) > 0.5) flock.push({ x, y: ground.height(x, z), z, yaw: rand() * 6, a: rand() * 6 }) }
    const person = new Batch().taper(0xffffff, 0.62, 1.05, 0.5, 0.5, 0.4, { y: 0.3 }).box(0xdddddd, 0.18, 0.75, 0.2, { x: 0.38, y: 1, rz: -0.5 }).box(0xdddddd, 0.18, 0.75, 0.2, { x: -0.38, y: 1, rz: 0.5 }).blob(0xf6c9a4, 0.29, { y: 1.62 })
    const penguin = new Batch().blob(0x1d2733, 0.42, { y: 0.55, sy: 1.35 }).blob(WHITE, 0.34, { y: 0.5, z: 0.14, sy: 1.25 }).blob(0x1d2733, 0.27, { y: 1.2 }).cone(ORANGE, 0.1, 0.32, { y: 1.18, z: 0.2, rx: Math.PI / 2 }, 5).box(ORANGE, 0.5, 0.1, 0.4, { z: 0.12 })
    const ewe = new Batch(); sheep(ewe, {}, 1.25)
    for (const [b, at, tint] of [[person, people, true], [penguin, birds, false], [ewe, flock, false]] as const) {
      if (!at.length) continue
      const mesh = new InstancedMesh(b.geometry(), flat(), at.length); mesh.castShadow = true; mesh.frustumCulled = false
      if (tint) at.forEach((_, i) => mesh.setColorAt(i, new Color(SHIRTS[i % SHIRTS.length])))
      this.crowd.push({ mesh, at }); this.root.add(mesh)
    }
  }
  mood(m: Mood) {
    snow.value = this.course.track.def.light === 'snow' ? 1 : 0
    this.water.mood(m.deep, m.shallow, m.glint, m.foam, m.shade); this.kit.mood(m.leaves, m.glow); this.buoys.mood(m.glow); if (this.lamp) this.lamp.visible = m.glow > 0.3
    for (const { mesh } of this.floats) (mesh.material as MeshBasicMaterial).color.setRGB(1 + m.glow * 2, 1 + m.glow * 1.6, 1 + m.glow)
  }
  update(dt: number, sea: Sea) {
    const { time } = sea
    this.water.update(sea); this.buoys.update(dt, sea); this.flags.update(time); this.gulls.update(time, dt); if (this.lamp) this.lamp.rotation.y = time * 0.62
    const lean = (g: Group, x: number, z: number, yaw: number, e: number, extra = 0) => { g.position.y = sea.swell(x, z); g.rotation.set((sea.swell(x, z + e) - sea.swell(x, z - e)) / (e * -2.4), yaw, (sea.swell(x + e, z) - sea.swell(x - e, z)) / (e * 2) + extra) }
    this.moored.forEach((m, i) => lean(m.mesh, m.x, m.z, m.yaw + Math.sin(time * 0.25 + i) * 0.05, 1.6, Math.sin(time * 1.1 + i * 2.3) * 0.03))
    this.ramps.forEach(r => lean(r.mesh, r.x, r.z, r.yaw, 4))
    for (const { mesh, at } of this.floats) { at.forEach((o, i) => mesh.setMatrixAt(i, m4.compose(p3.set(o.x, sea.swell(o.x, o.z), o.z), q.identity(), one))); mesh.instanceMatrix.needsUpdate = true }
    for (const { mesh, at } of this.crowd) { at.forEach((o, i) => mesh.setMatrixAt(i, m4.compose(p3.set(o.x, o.y + Math.max(0, Math.sin(time * 6 + o.a)) * (mesh.instanceColor ? 0.35 : 0.06), o.z), q.setFromAxisAngle(UP, o.yaw + Math.sin(time * 1.4 + o.a) * 0.2), one))); mesh.instanceMatrix.needsUpdate = true }
  }
  dispose() { this.root.removeFromParent(); dispose(this.root) }
}

/** A wooden ramp on barrels, going up along +z. */
function ramp() {
  const b = new Batch(), { length: l, width: w, height: h } = RAMP, tilt = Math.atan2(h, l), n = 12
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, z = (u - 0.5) * l; b.box(i % 3 === 2 ? RED : i % 3 === 1 ? CREAM : shade(YELLOW, 0.96), w, 0.16, l / n - 0.05, { y: u * h - 0.08, z, rx: -tilt }) }
  for (const s of [-1, 1]) {
    b.box(WHITE, 0.24, 0.34, l * 1.03, { x: s * w / 2, y: h / 2 - 0.12, rx: -tilt })
    for (let i = 1; i < 4; i++) { const u = i / 4 + 0.1; b.box(0x7a5a40, 0.2, u * h + 0.3, 0.2, { x: s * (w / 2 - 0.3), y: -0.3, z: (u - 0.5) * l }) }
    b.cylinder(0x3f7fc1, 0.55, w * 0.8, { x: -w * 0.4, y: 0, z: s * l * 0.32, rz: -Math.PI / 2 }, 12)
  }
  return b
}
function lighthouse(kit: Kit, at: Point) {
  const y = 2.6, b = kit.solid.put(at, 0, y), c = kit.clean.put(at, 0, y), g = kit.glass.put(at, 0, y), R = [2.5, 2.28, 2.06, 1.84, 1.62, 1.42]
  b.cylinder(0xb9b3a8, 3.4, 1.8, { y: -0.8 }, 16)
  for (let i = 0; i < 5; i++) c.cylinder(i % 2 ? 0xf6f1e4 : 0xd23b30, R[i], 2.4, { y: 1 + i * 2.4 }, 16, R[i + 1])
  for (const h of [2.4, 7, 9.6]) g.box(GLASS, 0.6, 0.9, 0.3, { y: h, z: 2.45 - h * 0.1 })
  b.cylinder(DARK, 2.1, 0.24, { y: 13 }, 16).cylinder(0x3b4048, 2.1, 0.08, { y: 13.8 }, 16, 2.1).cylinder(0xd23b30, 1.5, 1.2, { y: 14.8 }, 12, 0.2); g.cylinder(0xffe7b0, 1.05, 1.7, { y: 13.2 }, 10)
  boulder(kit, at.x + 5, at.z + 3, y - 0.3, 1.1)
}
