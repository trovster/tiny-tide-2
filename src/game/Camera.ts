import { PerspectiveCamera, Vector3 } from 'three'
import { BOAT } from './Boat'
import type { Boat } from './Boat'
import { wrap } from './Track'

const TILT = 50 * Math.PI / 180, FOV = 40, LOW = 33, HIGH = 46
const VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre away
const NARROWEST = 28 // always show at least this many metres across, so portrait pulls back

/** Behind and above the boat, turning as it turns, and low enough to see it leave the water. */
export class Chase {
  readonly camera = new PerspectiveCamera(FOV, 1, 4, 420)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 40
  /** Share of the picture's width and height to move the boat right and down by, for the title screen. */
  aside = 0; lower = 0
  /** The way it looks. */
  yaw = 0
  /** How high it's looking: only part of the way into the air with the boat. */
  private high = 0
  private away = LOW
  private lead = 0
  private jolt = 0
  /** 1 on the grid, falling to 0 as the boat leaves it, once a race. */
  private grid = 0
  private aspect = 1
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { this.jolt = Math.min(1, Math.max(this.jolt, amount)) }
  update(b: Boat, dt: number, snap = false) {
    const pace = Math.min(1.15, Math.max(0, b.v) / BOAT.top), ease = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt)
    this.yaw = wrap(this.yaw + wrap(b.way + wrap(b.yaw - b.way) * 0.4 - this.yaw) * ease(3.6)) // mostly where it's going, so a slide doesn't swing the picture
    this.away += (Math.max(LOW + (HIGH - LOW) * pace, NARROWEST / (VIEW * this.aspect)) - this.away) * ease(1.6)
    this.lead += (4 + Math.max(0, b.v) * 0.2 - this.lead) * ease(2.2)
    this.high += (Math.max(0, b.y) * 0.45 - this.high) * ease(5)
    const deep = this.away * VIEW, wide = deep * this.aspect, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    this.reach = Math.hypot(deep * 1.5, wide * 1.2) / 2 + 9
    const lead = this.lead - deep * this.lower, side = wide * this.aside
    // A tall picture starts in the middle of the course, to fit all six boats in, and moves over to its own once they're off.
    const gone = b.track.gap(-8, b.s)
    this.grid = Math.min(snap ? 1 : this.grid, gone < 0 ? 0 : Math.max(0, 1 - Math.max(0, gone - 8) / 60))
    const over = this.aspect < 1 && !this.lower ? -b.d * 0.85 * this.grid : 0
    this.focus.set(b.x + sin * lead + cos * (side - over), this.high, b.z + cos * lead - sin * (side - over))
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5, back = Math.sin(TILT) * this.away
    this.camera.position.set(this.focus.x - sin * back + sx, this.high + Math.cos(TILT) * this.away, this.focus.z - cos * back + sz)
    this.camera.lookAt(this.focus.x + sx, this.high, this.focus.z + sz)
  }
}
