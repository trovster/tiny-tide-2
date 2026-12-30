// Lets the computer race and prints how it got on: node tests/play.mjs [course number]
import { modules } from './harness.mjs'
const only = Number(process.argv[2]) || 0
const { server, result: [{ COURSES }, { chart }, { Race, MANNERS, ordinal }, { BOATS }] } = await modules(['game/Courses', 'game/Coast', 'game/Race', 'game/Boat'])
for (const def of COURSES.filter((_, i) => !only || i === only - 1)) {
  const course = chart(def)
  console.log(`\n${def.name}: ${course.track.length.toFixed(0)} m, ${course.track.bends.length} corners, ${course.land.posts.length} buoys`)
  for (const boat of BOATS) { // an empty course: what the boat can do
    const race = new Race(chart(def), { manners: 2, boat, auto: true }); race.racers.length = 1; race.sea.wakes.length = 1
    while (!race.player.finish && race.time < 300) race.step(1 / 120)
    const b = race.player.boat
    console.log(`  Alone   ${boat.name.padEnd(9)}      ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, in the air ${b.airtime.toFixed(1)}s, longest ${b.longest.toFixed(2)}s`)
  }
  for (const [m, { name }] of MANNERS.entries()) for (const boat of m === 2 ? BOATS : [BOATS[0]]) {
    const race = new Race(chart(def), { manners: m, boat, auto: true })
    let hits = 0, recovered = 0, top = 0, felled = 0
    const recover = race.recover.bind(race); race.recover = r => { recovered++; recover(r) }
    while (!race.racers.every(r => r.finish) && race.time < 300) {
      race.step(1 / 120)
      for (const { boat: b } of race.racers) { if (b.hit > 5) hits++; b.hit = 0; felled += b.felled.length; b.felled = [] }
      top = Math.max(top, race.player.boat.v)
    }
    console.log(`  ${name.padEnd(7)} ${boat.name.padEnd(9)} ${ordinal(race.place)}  you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, top ${top.toFixed(0)} m/s, air ${race.player.boat.airtime.toFixed(1)}s | rivals ${race.racers.slice(1).map(r => r.finish.toFixed(1)).join(' ')} | hard hits ${hits}, buoys ${felled}, stuck ${recovered}`)
  }
}
await server.close()
