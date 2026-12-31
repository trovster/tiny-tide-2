import type { Land } from '../sea/Land'
import { Sea } from '../sea/Sea'
import { BOAT, Boat, BOATS, COAST } from './Boat'
import type { BoatDef, Drive } from './Boat'
import type { Course } from './Coast'
import { Driver } from './Driver'
import { racingLine } from './Track'
import type { Track } from './Track'

export type Manners = 'polite' | 'pushy' | 'rude'
/** `power` is a rival's engine, and `pace` its speed in the corners, both as a share of what the player's boat can do. */
export const MANNERS: { id: Manners; name: string; power: number; pace: number; nerve: number; waits: number }[] = [
  { id: 'polite', name: 'Polite', power: 0.78, pace: 0.78, nerve: 0, waits: 0.2 },
  { id: 'pushy', name: 'Pushy', power: 0.905, pace: 0.905, nerve: 0.5, waits: 0.06 },
  { id: 'rude', name: 'Rude', power: 0.95, pace: 0.945, nerve: 1, waits: 0 },
]
/** The regulars, from the front of the grid to the back. */
export const RIVALS = [
  { name: 'Marjorie', boat: 3, colour: 0x8d5bd1, number: 21 }, { name: 'Tunde', boat: 0, colour: 0xf27fb2, number: 8 }, { name: 'Clive', boat: 1, colour: 0xf2ead8, number: 42 },
  { name: 'Priya', boat: 2, colour: 0xf08a2c, number: 13 }, { name: 'Baz', boat: 0, colour: 0x9fd13f, number: 99 },
]
/** What a rival has instead when the player has picked the same. */
const SPARE = { colour: 0x5d6b7d, number: 1 }
const COUNTDOWN = 3.1

export class Racer {
  readonly name: string
  readonly colour: number
  readonly number: number
  readonly boat: Boat
  readonly driver: Driver
  /** Distance raced past the start line (m): negative on the grid. */
  distance = 0
  laps: number[] = []
  /** When it finished (s), or 0. */
  finish = 0
  /** For getting unstuck: the furthest it has been, and for how long it has got no further. */
  best = -Infinity; stalled = 0
  constructor(name: string, colour: number, number: number, boat: Boat, driver: Driver) { this.name = name; this.colour = colour; this.number = number; this.boat = boat; this.driver = driver }
}
export interface Options { manners: number; boat?: BoatDef; colour?: number; number?: number; /** The computer drives the player's boat as well: the title screen and the tests. */ auto?: boolean; laps?: number }

export class Race {
  readonly track: Track
  readonly land: Land
  readonly sea: Sea
  readonly racers: Racer[]
  readonly manners: number
  readonly laps: number
  readonly auto: boolean
  countdown = COUNTDOWN
  time = 0

  constructor({ track, land }: Course, { manners, boat = BOATS[0], colour: paint = boat.colour, number: own = boat.number, auto = false, laps }: Options) {
    this.track = track; this.land = land; this.manners = manners; this.auto = auto; this.laps = laps ?? track.def.laps
    // Calmer near the shore, but not by much: there's always something to jump off.
    this.sea = new Sea(track.def.chop, (x, z) => 0.45 + 0.55 * Math.min(1, Math.max(0, land.shore(x, z) / 14)))
    const line = racingLine(track)
    const { power, pace, nerve } = MANNERS[manners]
    this.racers = [{ name: 'You', colour: paint, number: own, def: boat }, ...RIVALS.map(r => ({ name: r.name, colour: r.colour === paint ? SPARE.colour : r.colour, number: r.number === own ? SPARE.number : r.number, def: BOATS[r.boat] }))].map(({ name, colour, number, def }, i) => {
      const b = new Boat(track, land, def), driver = new Driver(b, line), racer = new Racer(name, colour, number, b, driver)
      if (i) { // the front of the grid is a little quicker than the back, which spreads them out
        const skill = 1.012 - 0.012 * (i - 1)
        b.power = power * skill; driver.pace = pace * skill; driver.nerve = nerve
      }
      driver.keen = i % 2 === 0; this.sea.wakes.push(b.wake)
      const at = grid(i ? i - 1 : RIVALS.length)
      b.reset(at.s, at.d); racer.distance = at.s
      return racer
    })
  }
  get player() { return this.racers[0] }
  /** Which lap the player is on, from 1. */
  get lap() { return Math.min(this.laps, this.player.laps.length + 1) }
  get lapTime() { return this.time - this.player.laps.reduce((a, b) => a + b, 0) }
  get bestLap() { return this.player.laps.length ? Math.min(...this.player.laps) : 0 }
  /** Everyone in race order. */
  get order() { return [...this.racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.distance - a.distance) }
  get place() { return this.order.indexOf(this.player) + 1 }

  /** Puts a boat back in the middle of the course, pointing the right way. */
  recover(racer = this.player) {
    const { boat } = racer, busy = (d: number) => this.racers.some(r => r !== racer && Math.abs(this.track.gap(boat.s, r.boat.s)) < 9 && Math.abs(r.boat.d - d) < 3.4)
    boat.reset(boat.s, [0, -4, 4].find(d => !busy(d)) ?? 0)
    racer.stalled = 0
  }

  step(dt: number, input: Drive = COAST) {
    this.sea.time += dt
    if (this.countdown > 0) { this.countdown = Math.max(0, this.countdown - dt); for (const r of this.racers) r.boat.step(dt, COAST, this.sea); return }
    this.time += dt
    const boats = this.racers.map(r => r.boat), { power, waits } = MANNERS[this.manners]
    this.racers.forEach((r, i) => {
      if (i && waits && !this.auto) { // a kind rival a long way ahead eases off
        const ahead = Math.max(0, Math.min(1, (r.distance - this.player.distance - 20) / 80))
        r.boat.power = power * (1.012 - 0.012 * (i - 1)) * (1 - waits * ahead)
      }
      const auto = i > 0 || this.auto || r.finish > 0, drive = auto ? r.driver.drive(dt, boats) : input
      if (r.finish) { drive.throttle *= 0.5; drive.boost = 0 }
      this.churn(r.boat, boats, dt)
      const before = r.boat.s
      r.boat.step(dt, drive, this.sea)
      this.count(r, before)
      if (Math.abs(r.boat.d) > this.track.half + 24) this.recover(r) // over the horizon
      if (!auto) return
      if (r.distance > r.best + 1) { r.best = r.distance; r.stalled = 0 } else if ((r.stalled += dt) > 2.5) this.recover(r)
    })
    this.bump()
  }
  private count(r: Racer, before: number) {
    r.distance += this.track.gap(before, r.boat.s)
    if (r.finish || r.distance < (r.laps.length + 1) * this.track.length) return
    r.laps.push(this.time - r.laps.reduce((a, b) => a + b, 0))
    if (r.laps.length >= this.laps) r.finish = this.time
  }
  /** The water right behind another boat is churned up, and slow. */
  private churn(boat: Boat, boats: Boat[], dt: number) {
    let wash = 0
    for (const o of boats) {
      const gap = o === boat ? 0 : this.track.gap(boat.s, o.s), reach = Math.max(6, o.v * BOAT.wash.lasts)
      if (gap > BOAT.halfLength && gap < reach && o.v > 10 && !boat.aloft) wash = Math.max(wash, Math.min(1, (1 - gap / reach) * 1.8) * Math.max(0, 1 - Math.max(0, Math.abs(o.d - boat.d) - 1) / 1.6))
    }
    boat.wash += (wash - boat.wash) * Math.min(1, dt * 5)
  }
  /** Each boat is two circles, bow and stern. */
  private bump() {
    const end = BOAT.halfLength - BOAT.halfWidth, r = BOAT.halfWidth
    for (let i = 1; i < this.racers.length; i++) for (let j = 0; j < i; j++) {
      const a = this.racers[i].boat, b = this.racers[j].boat
      if (Math.abs(a.x - b.x) > 7.2 || Math.abs(a.z - b.z) > 7.2 || Math.abs(a.y - b.y) > 1.3) continue
      let deep = 0, nx = 0, nz = 0
      for (const p of [-end, end]) for (const q of [-end, end]) {
        const dx = a.x + Math.sin(a.yaw) * p - b.x - Math.sin(b.yaw) * q, dz = a.z + Math.cos(a.yaw) * p - b.z - Math.cos(b.yaw) * q, gap = Math.hypot(dx, dz) || 1e-6
        if (2 * r - gap > deep) { deep = 2 * r - gap; nx = dx / gap; nz = dz / gap }
      }
      if (!deep) continue
      const before = [a.s, b.s], [ax, az] = a.velocity, [bx, bz] = b.velocity, closing = Math.max(0, (bx - ax) * nx + (bz - az) * nz) * 1.24, share = b.def.mass / (a.def.mass + b.def.mass), k = closing * share, l = closing * (1 - share)
      a.knock(nx * deep * share, nz * deep * share, nx * k, nz * k); b.knock(-nx * deep * (1 - share), -nz * deep * (1 - share), -nx * l, -nz * l)
      this.count(this.racers[i], before[0]); this.count(this.racers[j], before[1])
    }
  }
}
/** Pairs, staggered, behind the line. Slot 0 is the front. */
export const grid = (slot: number) => ({ s: -6 - slot * 5.6, d: slot % 2 ? 4 : -4 })

/** Winning earns the star for that difficulty and every easier one. */
export const starsFor = (place: number, manners: number) => MANNERS.map((_, i) => place === 1 && i <= manners)
export const ordinal = (n: number) => n + (['', 'st', 'nd', 'rd'][n] ?? 'th')
