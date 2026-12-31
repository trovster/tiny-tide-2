import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fights } from './faces.mjs'
import { modules } from './harness.mjs'

const { server, result: [f, m, s, side, coast, { COURSES }, land, { Batch, Grid }] } = await modules(['sea/Fleet', 'game/Models', 'game/Showroom', 'game/Seaside', 'game/Coast', 'game/Courses', 'sea/Scenery', 'sea/Shapes'])
after(() => server.close())
const clean = (name, g) => g && test(`nothing flickers on the ${name}`, () => assert.deepEqual(fights(g).sort((a, b) => b.area - a.area).slice(0, 12), []))

// A boat's parts are drawn separately, by what they're made of, so they're put back together here.
const together = lots => { const position = [], color = []; for (const g of lots) if (g) { const flat = g.index ? g.toNonIndexed() : g; for (const v of flat.attributes.position.array) position.push(v); for (const v of flat.attributes.color.array) color.push(v) } const of = (a, n) => ({ count: a.length / n, getX: i => a[i * n], getY: i => a[i * n + 1], getZ: i => a[i * n + 2] }); return { attributes: { position: of(position, 3), color: of(color, 3) } } }
for (const id of ['nipper', 'duchess', 'fan', 'hot']) { const { body, crew, motor, prop } = m.shapes(id); for (const [name, part] of Object.entries({ body, crew, motor: motor?.lot, prop: prop?.lot })) if (part) clean(`${id}'s ${name}`, together(Object.values(part))) }
for (const [i, name] of ['rowing boat', 'day boat', 'moored yacht'].entries()) clean(name, f.moored(i, 0x3f7fc1).geometry())
{ const b = new Batch(); side.feather(b, 0xdf3b30); clean('feather flag', b.geometry()) }
clean('turntable', s.turntable().geometry); clean('boathouse', s.boathouse().geometry)

for (const def of [COURSES[0], COURSES[1], COURSES[5]]) {
  const course = coast.chart(def), { track } = course, kit = new land.Kit(7), site = { kit, course, ground: new land.Ground(course.land, []), afloat: new Grid(48), taken: [], people: [], walls: [], flags: [], off: (x, z) => track.distance(x, z) }
  side.afloat(site); side.shores(site)
  test(`nothing flickers beside ${def.name}`, () => { for (const g of [kit.solid, kit.clean, site.afloat]) for (const m of g.meshes()) assert.deepEqual(fights(m.geometry, 0.01).slice(0, 4), []) })
  test(`nothing stands in the way in ${def.name}`, () => { assert.ok(site.taken.length > 100); for (const [x, z, r] of site.taken) assert.ok(track.distance(x, z) - track.half > Math.min(r, 2.2) - 0.1, `${x}, ${z}`) })
}
