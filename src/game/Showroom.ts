import { CircleGeometry, Color, CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShadowMaterial, TorusGeometry } from 'three'
import type { WebGLRenderer } from 'three'
import { buoy } from '../sea/Effects'
import { Batch, flat, shade } from '../sea/Shapes'
import { BOATS } from './Boat'
import { boatMood, BoatModel } from './Models'

const RED = 0xdf3b30, CREAM = 0xf3ead6, INK = 0x0b2430, WOOD = 0xb48a5c, WALL = 0x1f5f74, TABLE = 4.1
const HALF = Math.tan(15 * Math.PI / 180) // half of the camera's 30 degrees
const LIFT = 0.72 // how high a boat stands on its chocks (m)

/** A turntable, planked, with a striped edge. Each piece meets the next exactly, so that nothing overlaps. */
export function turntable() {
  const b = new Batch(), n = 32, inner = TABLE - 0.4, slice = Math.PI * 2 / n
  for (let i = 0; i < n; i++) {
    const colour = i % 2 ? RED : 0xffffff, from = i * slice
    b.add(new CylinderGeometry(TABLE, TABLE, 0.2, 4, 1, true, from, slice), colour, { y: -0.1 }).add(new RingGeometry(inner, TABLE, 4, 1, from - Math.PI / 2, slice).rotateX(-Math.PI / 2), colour)
    b.add(new CircleGeometry(inner, 4, from - Math.PI / 2, slice).rotateX(-Math.PI / 2), shade(0x8d6b48, 0.9 + (i % 4) * 0.06))
  }
  for (const z of [-1.3, 1.3]) b.box(0x5f4630, 2, LIFT - 0.42, 0.4, { z }).box(0x5f4630, 0.34, LIFT - 0.1, 0.42, { x: 0.86, z, rz: 0.24 }).box(0x5f4630, 0.34, LIFT - 0.1, 0.42, { x: -0.86, z, rz: -0.24 })
  return b.mesh()
}
/** The boathouse behind the big turntable. */
export function boathouse() {
  const b = new Batch(), wall = -8.6
  b.box(0x17495a, 90, 0.1, 60, { y: -0.5 })
  for (let x = -40; x <= 40; x += 2.6) b.box(0x123c4b, 0.1, 0.02, 60, { x, y: -0.41 })
  b.box(WALL, 90.2, 40, 0.6, { y: -0.5, z: wall })
  for (let y = 0; y < 26; y++) b.box(shade(WALL, y % 2 ? 0.9 : 1.05), 89.8, 0.86, 0.1, { y: y * 0.9 - 0.4, z: wall + 0.34 })
  for (let i = 0; i < 88; i++) for (const row of [0, 1]) b.box((i + row) % 2 ? INK : CREAM, 0.7, 0.7, 0.1, { x: (i - 44) * 0.7, y: 6.2 + row * 0.7, z: wall + 0.48 }) // a chequered frieze
  const ring = (x: number, y: number) => { for (let i = 0; i < 8; i++) b.add(new TorusGeometry(0.95, 0.24, 10, i % 2 ? 7 : 3, Math.PI * (i % 2 ? 0.36 : 0.14)), i % 2 ? 0xe5772e : 0xffffff, { x, y, z: wall + 0.66, rz: Math.PI * (Math.floor(i / 2) * 0.5 + (i % 2 ? 0.14 : 0)) }) }
  ring(-6.4, 3.4); ring(6.4, 3.4)
  for (const s of [-1, 1]) { b.box(WOOD, 0.16, 6, 0.12, { x: s * 1.7, y: 0.6, z: wall + 0.62, rz: s * 0.62 }).box(RED, 0.46, 1.5, 0.12, { x: s * 1.7 - s * 3.7, y: 5, z: wall + 0.6, rz: s * 0.62 }) } // crossed oars
  for (const x of [-10.6, 10.6]) { // shelves of paint
    for (const y of [0.9, 2.5, 4.1]) { b.box(WOOD, 4, 0.14, 0.9, { x, y, z: wall + 0.8 }); for (let i = 0; i < 6; i++) b.cylinder([RED, 0xffbe3d, 0x4fb0c9, 0x2f7d55, 0x8d5bd1, 0xf27fb2][(i + Math.round(y)) % 6], 0.24, 0.5, { x: x - 1.6 + i * 0.64, y: y + 0.14, z: wall + 0.8 }, 10).cylinder(0xc9ced2, 0.25, 0.06, { x: x - 1.6 + i * 0.64, y: y + 0.64, z: wall + 0.8 }, 10) }
    b.box(WOOD, 0.16, 5, 0.9, { x: x - 2, y: -0.4, z: wall + 0.8 }).box(WOOD, 0.16, 5, 0.9, { x: x + 2, y: -0.4, z: wall + 0.8 })
  }
  const float = (x: number, z: number, top: number, ry: number) => { b.offset = { x, y: 0.1, z, ry }; buoy(b, top, top); b.offset = undefined }
  float(-7.6, wall + 2.6, 0x2f9d5b, 0.3); float(7.4, wall + 2.4, RED, 1); float(14, wall + 3, 0xffbe3d, 0)
  for (const [x, z] of [[4.6, wall + 1.5], [5.7, wall + 1.9], [-5, wall + 1.5]]) b.cylinder(0x3f7fc1, 0.52, 1.4, { x, y: -0.4, z }, 14).cylinder(0x2f6197, 0.54, 0.1, { x, y: 0.02, z }, 14).cylinder(0x2f6197, 0.54, 0.1, { x, y: 0.5, z }, 14)
  return b.mesh(flat())
}

/** The boathouse: the chosen boat on a big turntable, and all four from the side in the little windows of their cards. One canvas draws the lot. */
export class Showroom {
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.5, 160)
  private side = new PerspectiveCamera(9, 1, 5, 140)
  private table = turntable()
  private set = boathouse()
  private floor = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.3 }))
  private boats: BoatModel[] = []
  private looks: string[] = []
  private back = new Color(WALL)
  private plain = new Color(0x2f6f86)
  /** Which way the turntable is facing. */
  angle = 0.7
  constructor() {
    const sun = new DirectionalLight(0xfff0d8, 3.1)
    sun.position.set(-5, 10, 7); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.normalBias = 0.02
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 11, bottom: -11, near: 1, far: 44 })
    const rim = new DirectionalLight(0xffd0a8, 1.1); rim.position.set(7, 4, -6)
    this.floor.receiveShadow = true
    this.scene.add(sun, rim, new HemisphereLight(0xe4eef0, 0x3f6a7c, 1.7), this.table, this.set, this.floor)
  }
  /** Gets the graphics card ready, so that it opens at once. */
  async warm(renderer: WebGLRenderer) { await renderer.compileAsync(this.scene, this.camera) }
  /** Colours and numbers are one for each boat. Only what has changed is made again. */
  dress(colours: number[], numbers: number[]) {
    boatMood(0)
    BOATS.forEach((def, i) => {
      const look = `${colours[i]} ${numbers[i]}`
      if (this.looks[i] === look) return
      this.boats[i]?.root.removeFromParent(); this.boats[i]?.dispose()
      this.looks[i] = look; this.boats[i] = new BoatModel(def, colours[i], numbers[i]); this.boats[i].root.position.y = LIFT; this.scene.add(this.boats[i].root)
    })
  }
  /** Fits the turntable into a box on the page, given in CSS pixels from the top left of the canvas. */
  private aim(w: number, h: number, box: { x: number; y: number; w: number; h: number }, tilt: number) {
    const c = this.camera, scale = Math.min(box.w / (TABLE * 2 + 0.3), box.h / (TABLE * 2 * Math.sin(tilt) + 3.7)), far = h / (2 * HALF * scale)
    c.aspect = w / h; c.position.set(0, Math.sin(tilt) * far + 1.35, Math.cos(tilt) * far); c.lookAt(0, 1.35, 0)
    c.setViewOffset(w, h, w / 2 - box.x - box.w / 2, h / 2 - box.y - box.h / 2, w, h)
  }
  /** Side on, facing right, with room for the name underneath. */
  private profile(w: number, h: number) {
    const c = this.side, wide = Math.max(8.6, 5.6 * w / h), tall = wide * h / w, far = tall / (2 * Math.tan(4.5 * Math.PI / 180)), mid = LIFT + tall / 2 - (tall - 3.4) * 0.72
    c.aspect = w / h; c.position.set(0, mid + far * 0.05, far); c.lookAt(0, mid, 0); c.updateProjectionMatrix()
  }
  render(renderer: WebGLRenderer, canvas: HTMLCanvasElement, stage: Element, windows: Element[], chosen: number, dt: number) {
    const o = canvas.getBoundingClientRect(), w = o.width, h = o.height, place = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height } }
    this.angle += dt * 0.55
    const show = (i: number, big: boolean) => { this.boats.forEach((c, k) => { c.root.visible = k === i; c.root.rotation.y = big ? this.angle : Math.PI / 2; c.turn(dt / this.boats.length, 9) }); this.table.rotation.y = this.angle; this.set.visible = this.table.visible = big; this.floor.visible = !big; this.scene.background = big ? this.back : this.plain }
    show(chosen, true); this.aim(w, h, place(stage), 0.3)
    renderer.render(this.scene, this.camera)
    renderer.setScissorTest(true)
    windows.forEach((el, i) => {
      const r = place(el)
      if (r.w < 2 || r.h < 2) return
      show(i, false); this.profile(r.w, r.h)
      renderer.setViewport(r.x, h - r.y - r.h, r.w, r.h); renderer.setScissor(r.x, h - r.y - r.h, r.w, r.h)
      renderer.render(this.scene, this.side)
    })
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h)
  }
}
