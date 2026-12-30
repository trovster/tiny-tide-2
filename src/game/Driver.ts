import { clamp } from '../sea/Sea'
import { BOAT, RAMP } from './Boat'
import type { Boat, Drive } from './Boat'
import { wrap } from './Track'
import type { RacingLine } from './Track'

const WIDE = BOAT.halfWidth * 2, LONG = BOAT.halfLength * 2
/** How the rivals drive: how far ahead they aim (m, and s), how sharply they steer, and how much of the grip and brakes they plan on. */
const STYLE = { reach: 4.5, look: 0.2, gain: 3.4, grip: 0.93, brakes: 0.7 }

/** The fastest round a curve of 1 / radius with this much grip. */
export const fastest = (grip: number, curve: number) => curve > 1e-4 ? Math.min(90, Math.sqrt(grip / curve)) : 90

/** Drives one boat round the racing line: slows for corners, pulls out to pass, takes the ramps, and boosts down the straights. */
export class Driver {
  readonly boat: Boat
  private line: RacingLine
  /** The fastest it should go at each point, so that there's always room to brake. */
  private limits: Float32Array
  /** 0 keeps out of the way, 1 doesn't move over for anyone. */
  nerve = 0.5
  /** Multiplies its speed in the corners. */
  pace = 1
  /** Likes a ramp. */
  keen = false
  private aside = 0

  constructor(boat: Boat, line: RacingLine) {
    this.boat = boat; this.line = line
    const n = line.curve.length, { step } = line.track
    this.limits = line.curve.map(k => Math.min(90, fastest(boat.grip * STYLE.grip, k)))
    for (let i = 2 * n - 1; i >= 0; i--) this.limits[i % n] = Math.min(this.limits[i % n], Math.sqrt(this.limits[(i + 1) % n] ** 2 + 2 * BOAT.astern * STYLE.brakes * step))
  }
  /** The slowest it will have to be going within `ahead` metres. */
  private slowest(ahead: number) { let v = 90; for (let d = 0; d < ahead; d += 4) v = Math.min(v, this.limits[this.line.track.index(this.boat.s + d)]); return v }

  drive(dt: number, others: readonly Boat[]): Drive {
    const { boat, line } = this, { track } = line, aim = boat.s + STYLE.reach + Math.max(0, boat.v) * STYLE.look, half = track.half - 1.6, room = half - BOAT.halfWidth
    let want = line.offset[track.index(aim)]
    // Every other one goes for the ramps, when there's boost to be had.
    if (this.keen && boat.charge < 0.8) for (const r of track.def.ramps) { const gap = track.gap(boat.s, r[0] * track.length); if (gap > -RAMP.length && gap < 55) want = r[1] }
    let limit = this.limits[track.index(boat.s)] * this.pace, shift = 0
    // Pull out to pass a slower boat ahead, or sit behind it if there's no room.
    for (const o of others) {
      if (o === boat) continue
      const gap = track.gap(boat.s, o.s)
      if (gap <= 0 || gap > 11 + Math.max(0, boat.v - o.v) * 1.4 || o.v > boat.v + 2) continue
      if (Math.abs(o.d - (want + shift)) < WIDE + 0.35) {
        const side = o.d > 1 ? -1 : o.d < -1 ? 1 : boat.d >= o.d ? 1 : -1
        shift = clamp(o.d + side * (WIDE + 0.6), -room, room) - want
      }
      if (gap < LONG + 1.6 && Math.abs(o.d - boat.d) < WIDE - 0.3) limit = Math.min(limit, Math.max(4, o.v * (0.96 + this.nerve * 0.05)))
    }
    this.aside += clamp(shift - this.aside, -8 * dt, 8 * dt)
    let target = clamp(want + this.aside, -half, half)
    // Leave room for a boat alongside: a polite driver a lot, and a rude one a coat of varnish.
    const space = WIDE + 0.55 - this.nerve * 0.5
    for (const o of others) if (o !== boat && Math.abs(track.gap(boat.s, o.s)) < LONG + 0.4) target = o.d > boat.d ? Math.min(target, o.d - space) : Math.max(target, o.d + space)
    target = clamp(target, -half, half)

    const p = track.beside(aim, target), slip = wrap(boat.yaw - boat.way)
    const turn = wrap(Math.atan2(p.x - boat.x, p.z - boat.z) - boat.yaw + slip * 0.5) // steer for where the boat is going, as well as where it points
    const over = boat.v - limit, clear = this.slowest(18 + boat.v * 0.9) > boat.v + 4
    const boost = clear && over < -2 && Math.abs(turn) < 0.12 && boat.v > 14 && (boat.boosting ? boat.charge > 0 : boat.charge > 0.75 - this.nerve * 0.45) ? 1 : 0
    return { steer: clamp(-turn * STYLE.gain, -1, 1), throttle: over < 0 ? clamp(0.35 - over * 0.5, 0, 1) : 0, brake: over > 1.2 ? clamp(over * 0.22, 0.15, 1) : 0, boost }
  }
}
