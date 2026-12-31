import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

// The scenery is built for real, except that nothing is painted on its canvases.
const blank = new Proxy(() => blank, { get: () => blank, set: () => true })
globalThis.document ??= { fonts: { load: () => new Promise(() => {}) }, createElement: () => ({ getContext: () => blank }) }
const { server, result: [{ COURSES }, { chart }, { Boat, BOAT, BOATS }, { Race }, { World }, { closest }, { ahead, Sea }] } = await modules(['game/Courses', 'game/Coast', 'game/Boat', 'game/Race', 'game/World', 'sea/Hull', 'sea/Sea'])
after(() => server.close())
const DT = 1 / 120, END = BOAT.halfLength - BOAT.halfWidth
/** How far a boat is inside a wall (m). */
const inside = (boat, w) => { const a = ahead(boat, -END), b = ahead(boat, END), [p, q] = closest(a.x, a.z, b.x, b.z, w.x0, w.z0, w.x1, w.z1); return BOAT.halfWidth + w.r - Math.hypot(p[0] - q[0], p[1] - q[1]) }

for (const def of COURSES) {
  const { track, land } = chart(def)
  new World({ track, land })
  test(`nothing beside ${def.name} can be driven through`, () => {
    assert(land.walls.length > 60, `${land.walls.length} things`); let tried = 0
    for (const w of land.walls) {
      const m = { x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2 }
      for (const yaw of [0, 1.6, 3.1, 4.7]) {
        const from = ahead({ ...m, yaw }, -14), boat = new Boat(track, land, BOATS[1]), sea = new Sea(0)
        if (land.shore(from.x, from.z) < 4 || track.distance(from.x, from.z) > track.half + 20) continue
        Object.assign(boat, { ...from, yaw, way: yaw, v: 25 }); boat.settle()
        const near = land.walls.filter(o => inside(boat, o) > -60) // as far as it can get
        if (near.some(o => inside(boat, o) > -0.5)) continue // no room to start from here
        tried++
        for (let t = 0; t < 1.5; t += DT) { boat.step(DT, { steer: 0, throttle: 1, brake: 0, boost: 0 }, sea); const deep = Math.max(...near.map(o => inside(boat, o))); assert(deep < 0.45, `${deep.toFixed(2)} m into something at ${m.x.toFixed()}, ${m.z.toFixed()}`) }
      }
    }
    assert(tried > 40, `only ${tried} tries`)
  })
  test(`the course is clear in ${def.name}, and everybody still finishes`, () => {
    for (const p of track.points) for (const w of land.walls) assert(-inside({ ...p }, w) > track.half - 1.2, 'something is in the way')
    const race = new Race(chart(def), { auto: true, manners: 2 }), recover = race.recover.bind(race); let stuck = 0 // the rude ones push the hardest
    race.recover = r => { stuck++; recover(r) }
    while (!race.racers.every(r => r.finish) && race.time < 200) race.step(DT)
    assert(race.racers.every(r => r.finish), 'somebody is lost'); assert(stuck <= 2, `${stuck} got stuck`)
  })
}
test('a flag goes over when it’s hit, and is back up for the next race', () => {
  const { track, land } = chart(COURSES[0]), flags = land.posts.filter(o => o.yaw !== undefined); assert(flags.length > 20)
  const o = flags[0], boat = new Boat(track, land, BOATS[0]); Object.assign(boat, ahead({ ...o, yaw: 0 }, -5), { yaw: 0, way: 0, v: 20 }); boat.settle()
  for (let t = 0; t < 0.5; t += DT) boat.step(DT, { steer: 0, throttle: 1, brake: 0, boost: 0 }, new Sea(0))
  assert(o.down && boat.v > 10); chart(COURSES[0]); assert(!o.down)
})
