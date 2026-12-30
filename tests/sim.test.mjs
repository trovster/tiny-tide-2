import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ COURSES }, { chart }, { Boat, BOAT, BOATS, RAMP }, { Sea, far }] } = await modules(['game/Courses', 'game/Coast', 'game/Boat', 'sea/Sea'])
after(() => server.close())
const DT = 1 / 120, AHEAD = { steer: 0, throttle: 1, brake: 0, boost: 0 }, NOTHING = { ...AHEAD, throttle: 0 }
/** A boat on Regatta Bay's long straight, on flat water. */
const setup = ({ s = -60, d = 0, v = 0, def = BOATS[0], chop = 0 } = {}) => { const { track, land } = chart(COURSES[0]), sea = new Sea(chop), boat = new Boat(track, land, def); boat.reset(s, d); boat.v = v; return { track, land, sea, boat, run: (time, drive = AHEAD) => { for (let t = 0; t < time; t += DT) { sea.time += DT; boat.step(DT, drive, sea) } } } }

for (const def of COURSES) test(`${def.name} is clear from one side to the other`, () => {
  const { track, land } = chart(def)
  for (let s = 0; s < track.length; s += 3) for (const d of [-1, -0.5, 0, 0.5, 1]) { const p = track.beside(s, d * track.half); assert(land.shore(p.x, p.z) > 2.5, `land ${land.shore(p.x, p.z).toFixed(1)} m away at ${s} m`) }
  for (const o of land.posts) assert(Math.min(...track.points.map(p => far(p, o))) > track.half, 'a buoy is in the way')
  for (const [at, d] of def.ramps) {
    assert(Math.abs(d) + RAMP.width / 2 < track.half, 'a ramp sticks out')
    assert(track.bends.every(b => { const u = track.lap(at * track.length - b.from); return u > b.to - b.from }), 'a ramp is in a bend')
  }
})
test('a ramp throws a boat into the air, and that fills the boost', () => {
  const { track } = setup(), [at, d] = COURSES[0].ramps[0], { boat, run } = setup({ s: at * track.length - 40, d, v: 29 })
  run(3)
  assert(boat.longest > 0.5 && boat.longest < 1.6, `${boat.longest.toFixed(2)} s`); assert(boat.charge > 0.3); assert(!boat.aloft && boat.landed)
})
test('flat water doesn’t, and choppy water does', () => {
  const calm = setup({ s: 60, v: 30 }); calm.run(2.5); assert.equal(calm.boat.airtime, 0)
  const rough = setup({ s: 60, v: 30, chop: 0.75 }); rough.run(4); assert(rough.boat.airtime > 0.2)
})
test('another boat’s wake is something to jump off', () => {
  const { track, land, sea, boat, run } = setup({ s: -40, d: -9, v: 30 }), other = new Boat(track, land, BOATS[1])
  other.reset(-60, 0); other.v = 30; sea.wakes.push(other.wake)
  for (let t = 0; t < 3; t += DT) { sea.time += DT; other.step(DT, AHEAD, sea) }
  run(0); boat.reset(-20, -9); boat.v = 29; boat.yaw = boat.way = boat.yaw - 0.5 // across it
  let most = 0; for (let t = 0; t < 1.2; t += DT) { sea.time += DT; boat.step(DT, AHEAD, sea); most = Math.max(most, boat.airtime) }
  assert(most > 0.1, `${most.toFixed(2)} s in the air`)
})
test('there are no brakes', () => {
  const a = setup({ v: 28 }), from = a.boat.s; a.run(3, NOTHING); assert(a.boat.v > 15, 'it stopped by itself')
  const b = setup({ v: 28 }); let m = 0; while (b.boat.v > 0) { const was = b.boat.s; b.run(DT, { ...NOTHING, brake: 1 }); m += b.track.gap(was, b.boat.s) }
  assert(m > 20 && m < 45, `${m.toFixed(0)} m to stop astern`); assert(b.track.gap(from, a.boat.s) > m)
})
test('boost is quicker, runs out, and the churned water behind a boat is slow', () => {
  const plain = setup({ s: 0, v: 29 }), quick = setup({ s: 0, v: 29 }), behind = setup({ s: 0, v: 29 })
  quick.boat.charge = 1; quick.run(1.5, { ...AHEAD, boost: 1 }); plain.run(1.5); behind.boat.wash = 1; behind.run(1.5)
  assert(quick.boat.v > plain.boat.v + 3); assert(quick.boat.charge < 0.4); assert(behind.boat.v < plain.boat.v - 1)
})
test('nothing gets through the floats or onto the land', () => {
  const { track, land, sea, boat } = setup(), bend = track.bends[0]
  for (const out of [0.35, 0.9, -1.2]) {
    boat.reset(bend.from + 6, 0); boat.v = 28; boat.yaw = boat.way = boat.yaw - bend.side * out
    let least = Infinity
    for (let t = 0; t < 5; t += DT) { sea.time += DT; boat.step(DT, AHEAD, sea); least = Math.min(least, land.shore(boat.x, boat.z)); assert(boat.y > 1 || !track.boom(boat.s) || boat.d * bend.side < track.half + 0.2, 'through the floats') }
    assert(least > BOAT.halfWidth - 0.4, `${least.toFixed(1)} m from the shore`)
  }
})
test('a buoy goes over once, and is back up for the next race', () => {
  const { track, land, sea, boat } = setup(), side = track.beside(50, track.half + 1.1), o = land.posts.reduce((a, b) => far(b, side) < far(a, side) ? b : a), s = track.points.reduce((k, p, i, all) => far(p, o) < far(all[k], o) ? i : k, 0) * track.step
  boat.reset(s - 9, track.half + 1.1); boat.v = 20
  for (let t = 0; t < 0.4; t += DT) boat.step(DT, AHEAD, sea)
  assert(o.down); assert.equal(boat.felled.length, 1); assert(boat.v < 21) // or 25
  chart(COURSES[0]); assert(!o.down)
})
