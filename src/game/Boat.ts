import { closest } from '../sea/Hull'
import type { Post } from '../sea/Hull'
import type { Land } from '../sea/Land'
import { ahead, clamp, Wake } from '../sea/Sea'
import type { Pose, Sea } from '../sea/Sea'
import { wrap } from './Track'
import type { Track } from './Track'

/** brake: astern. There are no brakes. */
export interface Drive { steer: number; throttle: number; brake: number; boost: number }
export const COAST: Drive = { steer: 0, throttle: 0, brake: 0, boost: 0 }

/** What every boat shares. */
export const BOAT = {
  halfWidth: 1.4, halfLength: 3.5,
  top: 31, // m/s
  accel: 12.5, // m/s² from rest, falling to nothing at top speed
  astern: 13, // which is all there is to slow down with
  coast: 0.16, // what the water takes, for each m/s (per s)
  reverse: 6,
  corner: 15.5, // the most the hull holds in a corner (m/s²)
  steer: 2.2, // the most the bow turns (rad/s)
  gravity: 15,
  /** Boost: more push and more speed. A full tank lasts `lasts` seconds. Every second in the air puts in `fill`. */
  boost: { push: 13, top: 1.22, lasts: 2.2, fill: 0.68 },
  /** The churned water behind another boat: how long it lasts (s), and what it takes off your speed and grip. */
  wash: { lasts: 1.7, speed: 0.1, grip: 0.18 },
}
/** A floating ramp (m). */
export const RAMP = { length: 8, width: 6.4, height: 1.45 }
const LEAVE = 2 // the water has to be rising this fast to throw a boat off it (m/s)

export type Model = 'nipper' | 'duchess' | 'fan' | 'hot'
/** Everything is a share of the standard boat. mass: who gives way in a bump. slip: how far the tail hangs out. wake: how high (m). */
export interface BoatDef { id: Model; name: string; note: string; colour: number; number: number; top: number; accel: number; corner: number; air: number; mass: number; slip: number; wake: number; /** Pushed along by a propeller in the air, so it steers up there too. */ fan?: boolean }
export const BOATS: BoatDef[] = [
  { id: 'nipper', name: 'Nipper', note: 'Small, keen, and gone before you’ve sat down', colour: 0xdf3b30, number: 7, top: 0.98, accel: 1.14, corner: 1.03, air: 1, mass: 0.85, slip: 1, wake: 0.5 },
  { id: 'duchess', name: 'Duchess', note: 'Eleven coats of varnish. Mind them', colour: 0x2f7d55, number: 1, top: 0.99, accel: 0.94, corner: 1.09, air: 0.86, mass: 1.7, slip: 0.7, wake: 0.8 },
  { id: 'fan', name: 'Fan Club', note: 'Steers in mid-air. Sideways everywhere else', colour: 0xffc23d, number: 88, top: 0.97, accel: 1.06, corner: 0.98, air: 1.16, mass: 0.9, slip: 1.7, wake: 0.4, fan: true },
  { id: 'hot', name: 'Hot Water', note: 'Barely touches the stuff', colour: 0x3f7fd0, number: 51, top: 1.05, accel: 0.88, corner: 0.95, air: 1.24, mass: 1, slip: 1.1, wake: 0.55 },
]
/** What the boathouse has in stock. */
export const PAINTS: [name: string, colour: number][] = [
  ['Post box', 0xdf3b30], ['Marmalade', 0xf08a2c], ['Custard', 0xffc23d], ['Racing green', 0x2f7d55],
  ['Lagoon', 0x2fb5b0], ['Council blue', 0x3f7fd0], ['Plum', 0x8d5bd1], ['Flamingo', 0xf27fb2],
]

/**
 * An arcade speedboat. It has a speed, a way it is going and a way it is pointing: the hull pulls the first of those round to
 * the second, but only so hard, so going in too fast runs wide. Anything that rises under it fast enough throws it in the air.
 */
export class Boat implements Pose {
  readonly track: Track
  readonly land: Land
  readonly def: BoatDef
  readonly wake: Wake
  x = 0; z = 0
  /** Where the bow points, and which way the boat is going. They differ in a slide. */
  yaw = 0; way = 0
  v = 0
  /** On the course: how far round (m), how far right of the middle (m), and the angle from its direction. */
  s = 0; d = 0; angle = 0
  /** Height (m), bow up, and leaning to its left (rad). */
  y = 0; pitch = 0; roll = 0
  steer = 0; throttle = 0
  boosting = false
  /** The boost tank, 0 to 1. */
  charge = 0
  /** In the air, for how long so far (s), and how fast it is rising (m/s). */
  aloft = false; flight = 0; vy = 0
  /** Every second it has spent up there, and the longest jump. */
  airtime = 0; longest = 0
  /** How deep it is in another boat's wash, 0 to 1. The race works this out. */
  wash = 0
  /** How far the tail is out, 0 to 1. */
  slide = 0
  /** Outside the buoys. */
  stray = false
  /** Since the game last looked: the hardest knock (m/s), the last landing (s in the air, and m/s down), and buoys flattened. */
  hit = 0; landed: { flight: number; power: number } | null = null; felled: Post[] = []
  /** Share of the standard power: how rivals are made slower. */
  power = 1
  private under = 0; private rise = 0; private vp = 0; private vr = 0

  constructor(track: Track, land: Land, def: BoatDef) { this.track = track; this.land = land; this.def = def; this.wake = new Wake(def.wake, 1.3) }

  reset(s: number, d: number) {
    const p = this.track.beside(s, d)
    Object.assign(this, { x: p.x, z: p.z, yaw: p.yaw, way: p.yaw, v: 0, steer: 0, throttle: 0, slide: 0, hit: 0, wash: 0, boosting: false, aloft: false, flight: 0, vy: 0, y: 0, pitch: 0, roll: 0, under: 0, rise: 0, vp: 0, vr: 0, s: this.track.lap(s) })
    this.settle()
  }
  get top() { return BOAT.top * this.def.top * this.power }
  get grip() { return BOAT.corner * this.def.corner }
  /** How much of the boat reaches out sideways across the course (m). */
  private get reach() { return Math.abs(Math.cos(this.angle)) * BOAT.halfWidth + Math.abs(Math.sin(this.angle)) * BOAT.halfLength }

  step(dt: number, { steer, throttle, brake, boost }: Drive, sea: Sea) {
    const { def } = this, bite = this.aloft ? def.fan ? 0.8 : 0 : 1 // how much of the engine does anything
    this.steer = steer; this.throttle = throttle
    this.boosting = boost > 0 && this.charge > 0 && this.v > 2
    if (this.boosting) this.charge = Math.max(0, this.charge - dt / BOAT.boost.lasts)
    this.stray = Math.abs(this.d) > this.track.half + 2.5

    const top = this.top * (this.boosting ? BOAT.boost.top : 1) * (1 - BOAT.wash.speed * this.wash) * (this.stray ? 0.62 : 1)
    if (brake > 0) this.v = Math.max(-BOAT.reverse, this.v - BOAT.astern * (this.v > 0 ? 1 : 0.5) * brake * (this.aloft ? 0 : 1) * dt)
    else if (throttle > 0 || this.boosting) {
      const share = Math.max(0, this.v) / top
      this.v += (BOAT.accel * def.accel * (0.55 + 0.45 * this.power) * throttle * Math.max(0, 1 - share ** 2) * 1.3 + (this.boosting ? BOAT.boost.push * Math.max(0, 1 - share) * 2 : 0)) * bite * dt
    }
    if (!this.aloft) { if (!throttle && !this.boosting) this.v -= this.v * BOAT.coast * dt; if (this.v > top) this.v = Math.max(top, this.v - (this.stray ? 18 : 7) * dt) }

    // The rudder turns the bow. The hull then turns the boat, as hard as it can and no harder.
    const speed = Math.abs(this.v), held = this.grip * (1 - BOAT.wash.grip * this.wash) * (this.aloft ? def.fan ? 0.35 : 0 : 1)
    const slip = wrap(this.yaw - this.way), most = 0.42 * def.slip
    let turn = -steer * Math.sign(this.v || 1) * Math.min(BOAT.steer * clamp(speed / 5 + 0.12 * throttle, 0, 1), this.grip * 1.38 / Math.max(speed, 1)) * (this.aloft ? def.fan ? 0.75 : 0.22 : 1)
    if (turn * slip > 0) turn *= Math.max(0, 1 - Math.abs(slip) / most) // the further out the tail, the less it turns
    this.yaw = wrap(this.yaw + turn * dt)
    const pull = Math.min(held / Math.max(speed, 1), 6), off = wrap(this.yaw - this.way), fix = clamp(off, -pull * dt, pull * dt)
    this.way = wrap(this.way + fix)
    if (speed < 2.5) this.way = this.yaw
    if (!this.aloft) this.v -= this.v * Math.sin(off - fix) ** 2 * 1.1 * dt // going sideways slows it down
    this.slide = speed < 5 || this.aloft ? 0 : clamp((Math.abs(slip) - 0.12) * 3, 0, 1)

    this.x += Math.sin(this.way) * this.v * dt; this.z += Math.cos(this.way) * this.v * dt
    this.settle()
    this.ride(dt, sea)
    this.floats(dt); this.shore(); this.walls(); this.buoys()
    this.wake.update(sea.time, { ...ahead(this, -BOAT.halfLength * 0.8), yaw: this.yaw }, this.aloft ? 0 : this.v, BOAT.top)
  }
  /** How high a ramp holds it, and how steeply (m). */
  private ramp() {
    for (const [at, d] of this.track.def.ramps) {
      const u = this.track.gap(at * this.track.length, this.s)
      if (Math.abs(u) < RAMP.length / 2 && Math.abs(this.d - d) < RAMP.width / 2 + 0.4 && this.y > -0.5) return RAMP.height * (u / RAMP.length + 0.5)
    }
    return 0
  }
  /** Up and down: over the waves, or off the top of them. */
  private ride(dt: number, sea: Sea) {
    const { def } = this, l = BOAT.halfLength * 0.8, h = (f: number, left: number) => { const p = ahead(this, f, left); return sea.height(p.x, p.z, this.wake) }
    const bow = h(l, 0), stern = h(-l, 0), left = h(0, BOAT.halfWidth), right = h(0, -BOAT.halfWidth), ramp = this.ramp(), level = (bow + stern + left + right) / 4 + ramp, rate = clamp((level - this.under) / dt, -14, 14), quick = this.v / BOAT.top
    this.under = level
    let pitch: number, roll: number
    if (this.aloft) {
      this.vy -= BOAT.gravity * dt; this.y += this.vy * dt; this.flight += dt; this.airtime += dt
      this.charge = Math.min(1, this.charge + BOAT.boost.fill * dt)
      pitch = clamp(this.vy * 0.05, -0.3, 0.42); roll = -this.steer * (def.fan ? 0.35 : 0.2)
      if (this.y <= level) {
        this.landed = { flight: this.flight, power: Math.max(0, rate - this.vy) }; this.longest = Math.max(this.longest, this.flight)
        this.aloft = false; this.flight = 0; this.y = level; this.rise = 0
        if (Math.abs(wrap(this.yaw - this.way)) > 0.55) this.v *= 0.82 // landing sideways hurts
      }
    } else {
      this.rise += (rate - this.rise) * Math.min(1, dt * (rate > this.rise ? 26 : 9)); this.y += (level - this.y) * Math.min(1, dt * (ramp ? 60 : 16))
      pitch = Math.atan2(bow - stern, l * 2) * 0.7 + 0.1 * this.throttle * (1.2 - quick * 0.7) + 0.05 * quick + (ramp ? 0.18 : 0)
      roll = Math.atan2(right - left, BOAT.halfWidth * 2) * 0.6 - this.steer * 0.3 * quick // it leans in
      if (this.rise > LEAVE && rate < this.rise * 0.4 && this.v > 11) { this.aloft = true; this.flight = 0; this.vy = Math.min(9, this.rise * 1.42 * def.air); this.y = Math.max(this.y, level) }
    }
    this.vp += ((pitch - this.pitch) * 90 - this.vp * 13) * dt; this.pitch += this.vp * dt
    this.vr += ((roll - this.roll) * 80 - this.vr * 11) * dt; this.roll += this.vr * dt
  }
  /** Works out where on the course the boat is. */
  settle() { const at = this.track.locate(this.x, this.z, this.s); this.s = at.s; this.d = at.d; this.angle = wrap(this.yaw - at.frame.yaw) }
  /** The floats round the inside of a bend. Nothing gets over them that isn't flying. */
  private floats(dt: number) {
    const bend = this.y < 1.2 ? this.track.boom(this.s) : undefined
    if (!bend) return
    const over = this.d * bend.side + this.reach - this.track.half
    if (over <= 0 || over > 4) return
    const course = wrap(this.yaw - this.angle)
    this.bounce(Math.cos(course) * bend.side, -Math.sin(course) * bend.side, over, 0.25, 0.012)
    this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 5 * dt) // dragging along them
    this.yaw = wrap(this.yaw - this.angle * Math.min(1, (Math.cos(this.angle) < 0 ? 0 : 3) * dt))
    this.settle()
  }
  private shore() {
    for (const f of [-1, 0, 1]) {
      const p = ahead(this, f * (BOAT.halfLength - BOAT.halfWidth)), d = this.land.shore(p.x, p.z)
      if (d >= BOAT.halfWidth) continue
      const out = this.land.seaward(p.x, p.z)
      this.shove(out.x, out.z, BOAT.halfWidth - d)
    }
  }
  /** Marks, rocks, jetties and other people's boats. They're all too tall to jump over. */
  private walls() {
    for (const w of this.land.walls) {
      const near = w.r + BOAT.halfLength
      if (Math.min(w.x0, w.x1) - near > this.x || Math.max(w.x0, w.x1) + near < this.x || Math.min(w.z0, w.z1) - near > this.z || Math.max(w.z0, w.z1) + near < this.z) continue
      const end = BOAT.halfLength - BOAT.halfWidth, a = ahead(this, -end), b = ahead(this, end), [p, q] = closest(a.x, a.z, b.x, b.z, w.x0, w.z0, w.x1, w.z1), dx = p[0] - q[0], dz = p[1] - q[1], d = Math.hypot(dx, dz) || 1e-6, over = BOAT.halfWidth + w.r - d
      if (over > 0) this.shove(dx / d, dz / d, over)
    }
  }
  /** Off something that doesn't give. The bow swings away from it, further for a harder knock, and head on it's the rudder that says which way. */
  private shove(nx: number, nz: number, over: number) {
    const power = this.bounce(nx, nz, over, 0.3, 0.022), out = wrap(Math.atan2(nx, nz) - this.yaw)
    this.yaw = wrap(this.yaw + (Math.abs(out) > 2.5 && this.steer ? -this.steer : clamp(out, -1, 1)) * (0.02 + Math.min(0.2, power * 0.01)))
    this.settle()
  }
  /** Pushes it back out along (nx, nz), and says how hard it hit (m/s). A graze costs little, and head-on costs nearly everything. */
  private bounce(nx: number, nz: number, over: number, spring: number, cost: number) {
    this.x += nx * over; this.z += nz * over
    const [vx, vz] = this.velocity, into = -(vx * nx + vz * nz)
    if (into <= 0) return 0
    this.hit = Math.max(this.hit, into)
    this.head(vx + nx * into * (1 + spring), vz + nz * into * (1 + spring)); this.v *= 1 - Math.min(0.35, into * cost)
    return into
  }
  private buoys() {
    if (this.y > 1.6) return
    for (const o of this.land.posts) {
      if (o.down || Math.abs(o.x - this.x) > 6 || Math.abs(o.z - this.z) > 6) continue
      const dx = o.x - this.x, dz = o.z - this.z, f = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw), side = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)
      if (Math.abs(f) > BOAT.halfLength + o.r || Math.abs(side) > BOAT.halfWidth + o.r) continue
      o.down = true; o.dx = Math.sin(this.way); o.dz = Math.cos(this.way); this.felled.push(o); this.v *= 0.86
    }
  }
  /** Sets the speed and direction from a velocity, keeping astern as astern. */
  private head(vx: number, vz: number) {
    const back = vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw) < 0 ? -1 : 1
    this.v = Math.hypot(vx, vz) * back
    if (Math.abs(this.v) > 0.5) this.way = Math.atan2(vx * back, vz * back)
  }
  get velocity(): [number, number] { return [Math.sin(this.way) * this.v, Math.cos(this.way) * this.v] }
  /** A bump from another boat: moved apart by (px, pz), and its velocity changed by (dx, dz). */
  knock(px: number, pz: number, dx: number, dz: number) {
    const [vx, vz] = this.velocity
    this.x += px; this.z += pz
    this.hit = Math.max(this.hit, Math.hypot(dx, dz))
    this.head(vx + dx, vz + dz); this.settle()
  }
}
