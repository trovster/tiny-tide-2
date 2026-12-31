import type { Post } from '../sea/Hull'
import { Land, loop } from '../sea/Land'
import { far } from '../sea/Sea'
import { DEPTH, WIDTH } from './Courses'
import type { CourseDef, Place } from './Courses'
import { Track } from './Track'

const ROOM = 4.5 // metres of water between the buoys and the shore, at the least
const HUG = 34 // shores that are nearer than this are drawn in, so that there's something to go past

/** Fits an island to the edge of the course: cut back where it's in the way, and drawn out where it's close. */
function carve(shape: [number, number][], track: Track): [number, number][] {
  const room = track.half + ROOM
  return loop(shape, 9).map(p => {
    let near = track.points[0], d = Infinity
    for (const q of track.points) { const e = far(p, q); if (e < d) { d = e; near = q } }
    const gap = d - room, to = room + (gap < 0 ? 0 : gap < HUG ? gap ** 2 / HUG : gap)
    return [near.x + (p.x - near.x) / d * to, near.z + (p.z - near.z) / d * to]
  })
}
/** Buoys down both sides: green to starboard and red to port, as you go round. The floats do that job on the inside of a bend. */
function buoys(track: Track, land: Land): Post[] {
  const out: Post[] = [], gap = 34, n = Math.round(track.length / gap)
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const s = i * track.length / n, p = track.beside(s, side * (track.half + 1.1)), bend = track.boom(s)
    if (bend?.side === side || Math.abs(track.gap(0, s)) < 12 || land.shore(p.x, p.z) < 1.4 || out.some(o => far(o, p) < 12)) continue
    out.push({ x: p.x, z: p.z, r: 0.9, kind: side > 0 ? 'green' : 'red', gives: 0, down: false, dx: 0, dz: 0, wobble: 0 })
  }
  return out
}
const plans = new Map<string, { track: Track; isles: Place[] }>()
/** The course and the shapes of its islands: enough for a map. */
export function plan(def: CourseDef) {
  let p = plans.get(def.id)
  if (!p) { const track = new Track(def); plans.set(def.id, p = { track, isles: def.isles.map(i => ({ ...i, shape: carve(i.shape, track) })) }) }
  return p
}
export interface Course { track: Track; land: Land }
const known = new Map<string, Course>()
/** A course and its islands. The buoys are put back up every time. */
export function chart(def: CourseDef): Course {
  let c = known.get(def.id)
  if (!c) {
    const { track, isles } = plan(def), land = new Land(isles, WIDTH, DEPTH)
    land.posts = buoys(track, land); known.set(def.id, c = { track, land })
  }
  for (const o of c.land.posts) { o.down = false; o.dx = o.dz = o.wobble = 0 }
  return c
}
