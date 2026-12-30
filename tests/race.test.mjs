import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ COURSES }, { chart }, { Race, RIVALS, starsFor }] } = await modules(['game/Courses', 'game/Coast', 'game/Race'])
after(() => server.close())
const run = (def, options) => { const race = new Race(chart(def), { auto: true, ...options }); let stuck = 0; const recover = race.recover.bind(race); race.recover = r => { stuck++; recover(r) }; while (!race.racers.every(r => r.finish) && race.time < 200) race.step(1 / 120); return { race, stuck } }

for (const def of COURSES) test(`everybody finishes ${def.name}, and polite rivals can be beaten`, () => {
  const { race, stuck } = run(def, { manners: 0 })
  assert(race.racers.every(r => r.finish), 'somebody is lost'); assert(race.place <= 3, `came ${race.place}`); assert(stuck <= 2, `${stuck} got stuck`)
  assert.equal(race.player.laps.length, def.laps); assert(race.player.boat.longest > 0.4, 'nobody jumped')
})
test('ruder rivals are quicker', () => {
  const [polite, pushy, rude] = [0, 1, 2].map(manners => { const { race } = run(COURSES[2], { manners }); return Math.min(...race.racers.slice(1).map(r => r.finish)) })
  assert(rude < pushy - 1 && pushy < polite - 1, `${rude.toFixed(1)}, ${pushy.toFixed(1)}, ${polite.toFixed(1)}`)
})
test('nobody moves before the lights go out, and the grid has room for six', () => {
  const race = new Race(chart(COURSES[0]), { manners: 1 })
  for (let t = 0; t < 3; t += 1 / 120) race.step(1 / 120, { steer: 0, throttle: 1, brake: 0, boost: 0 })
  assert(race.racers.every(r => Math.abs(r.boat.v) < 0.01)); assert.equal(race.place, RIVALS.length + 1)
})
test('a win counts for the easier rivals too', () => { assert.deepEqual(starsFor(1, 1), [true, true, false]); assert.deepEqual(starsFor(2, 2), [false, false, false]) })
