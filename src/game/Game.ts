import { Mesh, Scene, WebGLRenderer } from 'three'
import { Haptics } from '../Haptics'
import { Puffs, searchlight } from '../sea/Effects'
import { paintMood } from '../sea/Fleet'
import { Input } from '../sea/Input'
import { Light } from '../sea/Light'
import { Sound } from '../sea/Sound'
import type { Engine } from '../sea/Sound'
import { Foam } from '../sea/Water'
import { open, UI } from '../ui/UI'
import { BOAT, BOATS } from './Boat'
import type { Boat, Drive, Model } from './Boat'
import { Chase } from './Camera'
import { chart } from './Coast'
import { COURSES } from './Courses'
import { boatMood, BoatModel } from './Models'
import { Race, starsFor } from './Race'
import { loadBest, loadMuted, PODIUM, saveMuted, saveRace } from './Save'
import { Showroom } from './Showroom'
import { World } from './World'

const STEP = 1 / 120, FOAM = 0xeaf7fa, WHITE = 0xffffff
const ENGINES: Record<Model, Engine> = { nipper: { idle: 58, range: 112, rough: 0.2 }, duchess: { idle: 38, range: 62, rough: 0.34 }, fan: { idle: 44, range: 96, rough: 0.4 }, hot: { idle: 72, range: 168, rough: 0.14 } }
/** Vibration, in milliseconds on, off, on… */
const FEEL = { boost: [30, 12], wash: [14, 46], land: [70], knock: [60], crash: [160, 40, 90], go: [70] }
type Mode = 'title' | 'boathouse' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  readonly view = new Chase()
  race!: Race
  mode: Mode = 'title'
  private scene = new Scene()
  private light: Light
  private world?: World
  private foam?: Foam
  private showroom?: Showroom
  private boats: BoatModel[] = []
  private lamps: Mesh[]
  private puffs = new Puffs()
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private home = 0
  private lit = -1
  private lap = 1
  private full = false
  private boosting = false
  private wrong = 0
  private planned = 0
  private told = new Set<string>()
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    const lamp = searchlight(30); this.lamps = Array.from({ length: 6 }, () => { const m = new Mesh(lamp.geometry, lamp.material); m.renderOrder = 4; return m })
    this.scene.add(...this.lamps, this.puffs.mesh)
    this.ui = new UI(parent, this.input, {
      start: () => this.start(), next: () => { this.ui.advance(); this.start() }, resume: () => this.pause(), restart: () => this.start(), menu: () => this.title(),
      pause: () => this.pause(), mute: () => this.mute(), garage: () => this.boathouse(), turn: by => { this.showroom!.angle += by },
      choose: what => {
        this.sound?.play('tap')
        if (what === 'course') { clearTimeout(this.planned); this.planned = window.setTimeout(() => { if (this.mode === 'title') this.demo() }, 60) } // the button first, then the islands
        else if (this.mode === 'boathouse') this.dress()
      },
    })
    this.ui.muted(this.muted)
    this.haptics = new Haptics(...this.ui.thumbs)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Sound needs a tap or key press first, which ?course= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title(); this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.look(0, true)
    if (this.mode === 'boathouse') this.show(0); else this.draw()
  }
  /** On the title screen the boats go where the menu isn't. */
  private look(dt: number, snap = false) {
    const { boat } = this.race.player, title = this.mode === 'title', wide = this.canvas.clientWidth > this.canvas.clientHeight
    this.view.aside = title && wide ? 0.22 : 0; this.view.lower = title && !wide ? 0.15 : 0
    this.view.update(boat, dt, snap)
  }
  private wake() { try { this.sound ??= new Sound(this.muted, [330, 415]); this.sound.engine = ENGINES[BOATS[this.ui.choice.boat].id]; this.sound.setActive(true) } catch { /* sound is optional */ } }

  private load(race: Race) {
    this.race = race
    const { track, land } = race
    if (this.world?.course.track !== track) {
      this.world?.dispose(); this.world = new World({ track, land }); this.scene.add(this.world.root)
      this.world.mood(this.light.set(track.def.light))
    }
    const { glow, foam } = this.light.current
    paintMood(glow); boatMood(glow); this.lamps.forEach(m => { m.visible = glow > 0.9 })
    if (this.foam) { this.foam.mesh.removeFromParent(); this.foam.mesh.geometry.dispose() }
    this.foam = new Foam(race.sea.wakes); this.foam.mood(foam)
    this.boats.forEach(b => { b.root.removeFromParent(); b.dispose() })
    this.boats = race.racers.map(r => new BoatModel(r.boat.def, r.colour, r.number))
    this.scene.add(this.foam.mesh, ...this.boats.map(b => b.root)); this.ui.load(race)
    this.accumulator = 0; this.ending = 0; this.lit = -1; this.lap = 1; this.full = this.boosting = false; this.wrong = 0; this.last = performance.now()
    this.input.clear()
  }
  private get mine() { const { boat } = this.ui.choice; return { boat: BOATS[boat], colour: this.ui.colours[boat], number: this.ui.numbers[boat] } }
  /** The computer races itself behind the title. */
  private demo() {
    this.load(new Race(chart(COURSES[this.ui.choice.course]), { ...this.mine, manners: 1, auto: true, laps: 999 }))
    for (let t = 0; t < 8; t += STEP) this.race.step(STEP) // start in the thick of it
    this.look(0, true)
  }
  title() { this.mode = 'title'; this.haptics.stop(); this.sound?.setActive(false); this.ui.lights(-1); this.ui.title(); this.demo() }
  boathouse() { this.mode = 'boathouse'; this.wake(); this.sound?.setActive(false); this.sound?.play('tap'); this.showroom ??= new Showroom(); this.dress(); this.ui.garage(); this.last = performance.now() }
  /** Makes the boathouse while the title is up. */
  private prepare() { this.showroom = new Showroom(); this.dress(); boatMood(this.light.current.glow); void this.showroom.warm(this.renderer) }
  private dress() { this.showroom!.dress(this.ui.colours, this.ui.numbers) }
  private show(dt: number) { this.showroom!.render(this.renderer, this.canvas, this.ui.stage, this.ui.windows, this.ui.choice.boat, this.ui.spinning ? dt : 0) }
  start() {
    const { course, manners } = this.ui.choice
    this.mode = 'playing'; this.wake(); this.sound?.play('tap')
    this.load(new Race(chart(COURSES[course]), { ...this.mine, manners }))
    this.ui.toast(''); this.ui.play(); this.ui.update(this.race); this.look(0, true)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says something once, the first time it matters. */
  private tip(id: string, text: string) { if (this.told.has(id)) return; this.told.add(id); this.ui.toast(text) }

  private finish() {
    const { race } = this, { place, player, manners } = race, { id } = race.track.def, before = (loadBest(id)?.place ?? 9) <= PODIUM || open(this.ui.choice.course + 1)
    const { best, record } = saveRace(id, starsFor(place, manners), place, player.finish, race.bestLap)
    this.mode = 'results'; this.haptics.stop(); this.sound?.setActive(false); this.input.clear()
    this.ui.results(race, best.stars, record, !before && place <= PODIUM && this.ui.choice.course < COURSES.length - 1, i => this.sound?.play('star', i))
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause')) { if (this.mode === 'boathouse') this.title(); else if (this.mode === 'playing' || this.mode === 'paused') this.pause() }
    if (this.mode === 'paused' || document.hidden) return
    if (this.mode === 'boathouse') { this.show(dt); return }
    if (!this.showroom && this.mode === 'title' && this.time > 0.6) this.prepare()
    const { race } = this, { player, sea } = race, { boat } = player
    if (this.input.consume('reset') && this.mode === 'playing' && !race.countdown && !player.finish) { race.recover(); this.look(0, true) }
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.input.update(STEP, boat.yaw - this.view.yaw + Math.PI) // a thumbstick pushes across the picture, not the map
      const { steer, throttle, brake } = this.input, drive: Drive = { steer, throttle, brake, boost: this.input.isHeld('action') ? 1 : 0 }
      race.step(STEP, drive); this.accumulator -= STEP
    }
    race.racers.forEach(({ boat: b }, i) => { this.boats[i].update(b, dt); this.knocks(b, !i && this.mode === 'playing'); this.spray(b, dt); if (this.lamps[i].visible) { this.lamps[i].position.set(b.x, 0, b.z); this.lamps[i].rotation.y = b.yaw } })
    this.look(dt)
    this.puffs.update(dt); this.foam!.update(sea.time); this.world!.update(dt, sea, this.view.focus)
    if (this.mode === 'playing') {
      this.announce(dt)
      const near = Math.max(0, ...race.racers.slice(1).map(r => 1 - Math.hypot(r.boat.x - boat.x, r.boat.z - boat.z) / 45))
      this.sound?.update({ speed: Math.min(1.25, Math.abs(boat.v) / BOAT.top) + (boat.aloft ? 0.16 : 0), throttle: boat.throttle, horn: this.input.isHeld('horn'), bow: boat.aloft ? 0 : boat.slide * 0.8 + boat.wash * 0.4, shore: Math.max(0, 1 - race.land.shore(boat.x, boat.z) / 25), others: near })
      this.ui.update(race)
      this.haptics.loop(boat.boosting ? FEEL.boost : boat.wash > 0.5 && !boat.aloft ? FEEL.wash : undefined)
      if (player.finish && (this.ending += dt) > 2.2) this.finish()
    }
    if (this.mode === 'results' && this.home !== (this.home = race.racers.filter(r => r.finish).length)) this.ui.order(race)
    this.draw(); this.adapt(raw)
  }
  /** The start lights, laps, the finish, and a word of advice. */
  private announce(dt: number) {
    const { race } = this, { player } = race, { boat } = player
    const lit = race.countdown > 0 ? Math.max(0, Math.min(3, Math.ceil(3 - race.countdown / 0.9))) : -1 // a light every 0.9 s, and go on the next beat
    if (lit !== this.lit) {
      if (lit > 0) this.sound?.play('ready')
      if (lit < 0) { this.sound?.play('go'); this.haptics.play(FEEL.go); this.ui.toast('Go!') }
      this.lit = lit; this.ui.lights(lit)
    }
    if (race.countdown) return
    if (player.laps.length + 1 > this.lap) {
      this.lap = player.laps.length + 1
      if (player.finish) { this.ui.toast(['Nobody saw that coming', 'You won!', 'Second. Hmm', 'Third! Podium!'][race.place] ?? 'Over the line'); this.sound?.play('done'); this.puffs.burst(boat.x, boat.y + 2, boat.z, [0xffbe3d, 0xfff6e4, 0x4fcfcf, 0xdf3b30], 60, 0.17, 12) }
      else { this.sound?.play('lap'); this.ui.toast(this.lap === race.laps ? 'Last lap!' : `Lap ${this.lap}`) }
    }
    if (race.time > 3.5) this.tip('air', 'Time in the air fills your boost. Aim for ramps, waves and wakes')
    if (boat.wash > 0.75) this.tip('wash', 'It’s slow right behind another boat. Jump its wake instead')
    if (boat.charge >= 1 && !this.full) { this.sound?.play('full'); this.tip('boost', document.body.classList.contains('touch') ? 'The boost is full. Use it!' : 'The boost is full. Hold B') }
    this.full = boat.charge >= 1
    if (boat.boosting && !this.boosting) this.sound?.play('whoosh')
    this.boosting = boat.boosting
    // Facing the wrong way, and getting further.
    this.wrong = Math.abs(boat.angle) > 2 && boat.v > 3 ? this.wrong + dt : 0
    if (this.wrong > 0.8) { this.wrong = -3; this.ui.toast('Other way!', true) }
    if (boat.stray) this.tip('stray', 'It’s slow out here. Get back between the buoys')
  }
  /** Bumps, splashes and flattened buoys, since the last frame. */
  private knocks(b: Boat, mine: boolean) {
    const { landed, hit, felled } = b
    if (landed) {
      b.landed = null
      const big = Math.min(1.1, 0.25 + landed.power * 0.075) * Math.min(1, landed.flight * 2.4)
      if (landed.flight > 0.22) { this.puffs.splash(b.x, b.z, big * (mine ? 0.8 : 0.5)); this.foam!.ring(b.x, b.z, big, this.race.sea.time) }
      if (mine && landed.flight > 0.22) { this.sound?.play('splash', big * 0.7); this.haptics.play(FEEL.land); this.view.shake(big * 0.6); if (landed.flight > 1) this.ui.toast(`${landed.flight.toFixed(1)} seconds of air!`) }
    }
    for (const o of felled) { this.puffs.splash(o.x, o.z, 0.5); if (mine) { this.sound?.play('clang'); this.view.shake(0.5); this.haptics.play(FEEL.knock) } }
    b.felled = []; b.hit = 0
    if (hit < 1.5) return
    if (hit > 3) this.puffs.burst(b.x, b.y + 0.8, b.z, [FOAM, WHITE, 0xf07a22], Math.min(12, hit), 0.24, 6)
    if (!mine) return
    this.sound?.play('bump', hit); this.haptics.play(hit > 9 ? FEEL.crash : FEEL.knock)
    if (hit > 3) this.view.shake(hit * 0.055)
    if (hit > 6) this.tip('brakes', `Boats have no brakes. Ease off early, or ${document.body.classList.contains('touch') ? 'go astern' : 'hold Space'}`)
  }
  private spray(b: Boat, dt: number) {
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), some = (n: number) => Math.random() < dt * n, r = () => Math.random() - 0.5, v = Math.max(0, b.v) / BOAT.top
    if (b.boosting && some(46)) this.puffs.add(b.x - fx * 3.6, b.y + 0.7, b.z - fz * 3.6, Math.random() < 0.5 ? 0xffbe3d : 0xf07a22, 0.16, 0.3, -fx * 6, 0.4, -fz * 6)
    if (b.aloft || v < 0.12) return
    // Drops thrown off the sheets of spray that are part of each boat.
    if (some(30 * v)) for (const s of [-1, 1]) { const out = 1.6 + Math.random() * 0.9; this.puffs.add(b.x + fx * r() * 2 + fz * s * out, b.y + 0.7, b.z + fz * r() * 2 - fx * s * out, FOAM, 0.07 + Math.random() * 0.1, 0.5, fx * b.v * 0.5 + fz * s * (2 + v * 3), 2 + v * 2.5, fz * b.v * 0.5 - fx * s * (2 + v * 3), 11) }
    if (some(b.def.id === 'hot' ? 44 * v : 24 * v)) { const tall = b.def.id === 'hot' ? 8 : 3.6; this.puffs.add(b.x - fx * 3.9 + r(), b.y + 0.2, b.z - fz * 3.9 + r(), FOAM, 0.08 + Math.random() * 0.14, 0.6, fx * b.v * 0.3 + r() * 3, tall * v, fz * b.v * 0.3 + r() * 3, 10) }
    if (b.slide > 0.2 && some(44 * b.slide)) { const s = Math.sign(Math.sin(b.way - b.yaw)) || 1; this.puffs.add(b.x - fx * 2 + fz * s * 1.5, 0.3, b.z - fz * 2 - fx * s * 1.5, FOAM, 0.1 + Math.random() * 0.18, 0.5, fz * s * 7, 3.4, -fx * s * 7, 9) }
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
