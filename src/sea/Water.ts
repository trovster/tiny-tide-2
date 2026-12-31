import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, DynamicDrawUsage, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RedFormat, ShaderMaterial, ShadowMaterial, Vector3, Vector4 } from 'three'
import type { Material } from 'three'
import { MARGIN } from './Land'
import type { Land } from './Land'
import type { Mood } from './Light'
import { LIFE, Wake, WAVES } from './Sea'
import type { Sea } from './Sea'

const OUT = 260 // metres of sea drawn past the edge of the map
const NEAR = 4, SPAN = 36 // the distances to the shore that the shader knows run from -NEAR to SPAN - NEAR
const PATCH = 210, CELL = 1.75 // the sea has a real swell in this much of it, round the camera, drawn in squares this big (m)
const f = (n: number) => n.toFixed(5)

/** Where the sea is and what it's doing. There's only ever one, so everything that floats shares this. */
const SEA = { shore: { value: null as DataTexture | null }, area: { value: new Vector4() }, time: { value: 0 }, chop: { value: 0.25 } }
/** The swell from Sea.ts, for the graphics card. `open` has to match what Race.ts gives the sea. */
const RIDE = `uniform sampler2D shore; uniform vec4 area; uniform float time, chop;
  float offshore(vec2 p) { vec2 uv = (p - area.xy) / area.zw; return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? ${f(SPAN - NEAR)} : texture2D(shore, uv).r * ${f(SPAN)} - ${f(NEAR)}; }
  float open(float d) { return 0.45 + 0.55 * clamp(d / 14.0, 0.0, 1.0); }
  float swell(vec2 p) { return chop * open(offshore(p)) * (${WAVES.map(w => `${f(w.share)} * sin(dot(p, vec2(${f(w.x)}, ${f(w.z)})) - ${f(w.rate)} * time)`).join(' + ')}); }`
const NOISE = 'float wave(vec2 q, float t) { return sin(q.x + sin(q.y * 0.7 + t) * 1.3) * sin(q.y * 1.1 - t * 0.8 + sin(q.x * 0.6 - t * 0.6) * 1.4); }'
/** Foam, 0 to 1: solid where there's a lot of it, with round holes that open up as it goes, until there's only a net. */
const LACE = `vec2 spot(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
  float holes(vec2 p) { vec2 c = floor(p), o = p - c; float most = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 k = vec2(float(x), float(y)), e = k + 0.5 + 0.4 * sin(time * 0.7 + 6.28 * spot(c + k)) - o; most = min(most, dot(e, e)); } return sqrt(most); }
  float lace(vec2 p, float much) { if (much < 0.02) return 0.0; float edge = 0.98 - much * 1.12; return smoothstep(edge, edge + 0.12, holes(p * 0.95 + vec2(sin(p.y * 0.5), sin(p.x * 0.45)) * 0.5) * 0.75 + holes(p * 2.3) * 0.25) * min(1.0, 0.25 + much * 2.0); }`

/** Lets something lie on the swell, or ride it. `foam` turns the strength of its colour into lace. */
export function afloat<M extends Material>(m: M, foam = false) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, SEA)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIDE} varying vec2 vAt;`).replace('#include <begin_vertex>', '#include <begin_vertex>\n\n#ifdef USE_INSTANCING\nvAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz; transformed.y += swell(vAt) / max(0.01, instanceMatrix[1][1]);\n#else\nvAt = (modelMatrix * vec4(transformed, 1.0)).xz; transformed.y += swell(vAt);\n#endif')
    if (foam) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec2 vAt; ${NOISE} ${LACE}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = lace(vAt, diffuseColor.a) * 0.92;')
  }
  m.customProgramCacheKey = () => `afloat${foam}`
  // Brought forward by about a hand's breadth, so that no wave comes up through it.
  m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -2600
  return m
}

/** For a sheet of spray: lace that streams along its uv, in metres. Its strength is the material's opacity. */
export function sheet() {
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide })
  m.onBeforeCompile = s => {
    s.uniforms.time = SEA.time
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec2 vAt; ${LACE}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = min(0.95, diffuseColor.a * 0.45 + lace(vec2(vAt.x * 1.5, vAt.y * 0.8 + time * 12.0), min(1.0, diffuseColor.a * 1.5)) * 0.9);')
  }
  m.customProgramCacheKey = () => 'sheet'
  return m
}

/** The sea: a real swell, lit by the sun. It's deep, then turquoise by the shore, with weed on the bottom and foam where it breaks. */
export class Water {
  readonly root = new Group()
  private material: ShaderMaterial
  private shade = new ShadowMaterial({ opacity: 0.26, color: 0x06202c })
  private near = new Group()
  constructor(land: Land) {
    const bytes = new Uint8Array(land.cols * land.rows)
    land.field.forEach((d, i) => { bytes[i] = Math.round(Math.min(1, Math.max(0, (d + NEAR) / SPAN)) * 255) })
    const shore = new DataTexture(bytes, land.cols, land.rows, RedFormat)
    shore.minFilter = shore.magFilter = LinearFilter; shore.wrapS = shore.wrapT = ClampToEdgeWrapping; shore.unpackAlignment = 1; shore.needsUpdate = true
    SEA.shore.value?.dispose(); SEA.shore.value = shore; SEA.area.value.set(-MARGIN - land.cell / 2, -MARGIN - land.cell / 2, land.cols * land.cell, land.rows * land.cell)
    const lift = `${RIDE} vec3 lift(vec3 v) { vec3 w = (modelMatrix * vec4(v.x, 0.0, v.z, 1.0)).xyz; w.y += swell(w.xz) * v.y; return w; }` // a corner's own height is how much of the swell it feels
    const colour = () => ({ value: new Color() })
    this.material = new ShaderMaterial({
      uniforms: { ...SEA, deep: colour(), shallow: colour(), glint: colour(), foam: colour(), sky: colour(), sun: { value: new Vector3(0, 1, 0) } },
      vertexShader: `${lift} varying vec3 w; void main() { w = lift(position); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `${RIDE} uniform vec3 deep, shallow, glint, foam, sky, sun; varying vec3 w; ${NOISE} ${LACE}
        void main() {
          vec2 p = w.xz; float d = offshore(p), h = 0.0, a; vec2 g = vec2(0.0);
          ${WAVES.map(w => `a = dot(p, vec2(${f(w.x)}, ${f(w.z)})) - ${f(w.rate)} * time; h += ${f(w.share)} * sin(a); g += ${f(w.share)} * cos(a) * vec2(${f(w.x)}, ${f(w.z)});`).join('\n          ')}
          float calm = smoothstep(1.0, 24.0, d), rough = chop * open(d);
          float roll = wave(p * 0.09 + 3.0, time * 0.22) * 0.5 + wave(p * 0.23, time * 0.4) * 0.35;
          vec2 r = vec2(wave(p * 0.42 + 4.0, time * 0.8), wave(p * 0.4 + 19.0, time * 0.7)) * 0.085 + vec2(wave(p * 1.3, time * 1.3), wave(p * 1.2 + 8.0, -time * 1.2)) * 0.05;
          vec3 n = normalize(vec3(-g.x * rough * 1.5 - r.x, 1.0, -g.y * rough * 1.5 - r.y)), v = normalize(cameraPosition - w);
          // The bottom, where it's shallow enough to see: sand, with weed growing on it.
          float bed = smoothstep(0.1, 0.42, wave(p * 0.21 + 31.0, 0.0) + wave(p * 0.6, 1.0) * 0.45) * smoothstep(2.0, 5.0, d) * smoothstep(19.0, 9.0, d);
          vec3 c = mix(shallow, deep, smoothstep(0.0, 17.0, d + roll * 2.5));
          c = mix(c, mix(shallow, deep, 0.8) * vec3(0.72, 0.9, 0.78), bed * 0.5);
          c = mix(c, shallow * 1.18, (1.0 - smoothstep(0.0, 4.5, d + roll)) * 0.55);
          c *= 1.0 + roll * 0.06 + h * rough * 0.34 + (dot(n, sun) - sun.y) * 1.8;
          // Ripples, drawn fine, and the light that catches them.
          vec2 q = p * 0.8 + vec2(roll * 1.6, time * 0.16);
          float line = smoothstep(0.075, 0.0, abs(wave(q, time * 0.75) - wave(q * 1.7 + 9.0, -time * 0.6) * 0.5 - 0.34)) * smoothstep(-0.25, 0.5, wave(p * 0.13 + 20.0, time * 0.3));
          c += glint * line * 0.12 * (0.45 + 0.55 * calm);
          c = mix(c, sky, pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.55);
          vec2 k = vec2(wave(p * 1.9 + 3.0, time * 1.6), wave(p * 1.7 + 11.0, -time * 1.5)) * 0.2 + vec2(wave(p * 3.7, time * 2.1), wave(p * 3.4 + 7.0, time * 1.9)) * 0.12;
          float shine = pow(max(dot(normalize(vec3(n.x + k.x, n.y, n.z + k.y)), normalize(v + sun)), 0.0), 60.0);
          c += glint * smoothstep(0.74, 0.88, shine) * 0.42 * smoothstep(0.0, 0.5, wave(p * 0.11 + 40.0, time * 0.25) + 0.25);
          float lap = 0.75 + 0.55 * sin(time * 0.9 + wave(p * 0.12, 0.0) * 3.0), edge = smoothstep(lap + 0.5, lap, d + wave(p * 0.7, time * 0.5) * 0.35);
          float run = fract(d * 0.16 + time * 0.1 + wave(p * 0.07, 1.0) * 0.4), band = smoothstep(0.16, 0.0, abs(run - 0.5)) * smoothstep(8.5, 2.0, d) * smoothstep(-0.35, 0.25, wave(p * 0.35 + 5.0, time * 0.25));
          float crest = smoothstep(0.45, 0.95, h + wave(p * 0.4, time * 0.6) * 0.3) * smoothstep(0.22, 0.75, chop) * calm; // white horses, in a real blow
          c = mix(c, foam, clamp(max(edge * 0.9, lace(p, max(band * 0.62, crest * 0.7))), 0.0, 0.94));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    this.shade.onBeforeCompile = s => { Object.assign(s.uniforms, SEA); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${lift}`).replace('#include <begin_vertex>', 'vec3 transformed = lift(position) - vec3(modelMatrix[3].xyz);') }
    this.shade.polygonOffset = true; this.shade.polygonOffsetUnits = -300
    const n = Math.round(PATCH / CELL), patch = new PlaneGeometry(n * CELL, n * CELL, n, n).rotateX(-Math.PI / 2), at = patch.attributes.position
    for (let i = 0; i < at.count; i++) at.setY(i, Math.min(1, (n * CELL / 2 - Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i)))) / 12)) // calm at its edges, to meet the flat sea beyond
    const far = new Mesh(new PlaneGeometry(land.width + OUT * 2, land.depth + OUT * 2).rotateX(-Math.PI / 2).translate(land.width / 2, 0, land.depth / 2), this.material), sea = new Mesh(patch, this.material), shadows = new Mesh(patch, this.shade)
    far.position.y = -1; shadows.receiveShadow = true; shadows.renderOrder = 1; sea.frustumCulled = shadows.frustumCulled = false
    this.near.add(sea, shadows); this.root.add(far, this.near)
  }
  mood(m: Mood) {
    const u = this.material.uniforms
    u.deep.value.set(m.deep); u.shallow.value.set(m.shallow); u.glint.value.set(m.glint); u.foam.value.set(m.foam); u.sky.value.set(m.sky); u.sun.value.set(...m.from).normalize(); this.shade.opacity = m.shade
  }
  /** at: what the camera is looking at. The part with waves in it goes along with that, a whole square at a time. */
  update({ time, chop }: Sea, at: { x: number; z: number }) { SEA.time.value = time; SEA.chop.value = chop; this.near.position.set(Math.round(at.x / CELL) * CELL, 0, Math.round(at.z / CELL) * CELL) }
}

const MOST = 150 // marks drawn for each wake
const RINGS = 12, ROUND = 20 // splashes, and the sides of each
/** The foam behind every boat: a churned middle, and two waves that part, as high as the ones in Sea.ts that throw you in the air. */
export class Foam {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private at: Float32Array; private tint: Float32Array
  private colour = new Color(0xffffff)
  private wakes: Wake[]
  private rings: { x: number; z: number; big: number; born: number }[] = []
  constructor(wakes: Wake[]) {
    this.wakes = wakes
    const quads = wakes.length * 6 * MOST + RINGS * ROUND, index: number[] = []
    this.at = new Float32Array(quads * 12); this.tint = new Float32Array(quads * 16)
    for (let i = 0; i < quads; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    const g = new BufferGeometry()
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(this.at, 3).setUsage(DynamicDrawUsage)); g.setAttribute('color', new BufferAttribute(this.tint, 4).setUsage(DynamicDrawUsage))
    this.mesh = new Mesh(g, afloat(new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }), true))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2
  }
  mood(foam: number) { this.colour.set(foam) }
  /** Where something has come down hard: a ring of foam that spreads. */
  ring(x: number, z: number, big: number, time: number) { this.rings.push({ x, z, big, born: time }); if (this.rings.length > RINGS) this.rings.shift() }
  update(time: number) {
    const { r: r0, g, b } = this.colour, { at, tint } = this
    let n = 0
    for (const w of this.wakes) {
      const list = w.marks.length > MOST ? w.marks.slice(-MOST) : w.marks
      // Across each mark: the churned middle, thickest in the middle, and up and over each arm. [how far out, how high, how much foam]
      const across = (m: typeof list[number]) => {
        const age = time - m.born, k = Math.min(1, m.power / w.size) * Math.max(0, 1 - age / LIFE), churn = w.beam * (0.85 + age * 0.2), arm = Wake.arm(w.beam, age), wide = 0.55 + age * 0.14, high = m.power * (1 - age / LIFE) * 0.8, white = Math.min(1, k ** 1.2 * 1.05)
        const over = (s: number) => [[s * (arm - wide * s), 0.03, s > 0 ? white * 0.35 : 0], [s * arm, high, white], [s * (arm + wide * s), 0.03, s > 0 ? 0 : white * 0.35]]
        return [[[-churn, 0.04, 0], [0, 0.06, k ** 2 * 1.1], [churn, 0.04, 0]], over(1), over(-1)]
      }
      let last = list.length ? across(list[0]) : []
      for (let i = 1; i < list.length; i++) {
        const p = list[i - 1], m = list[i], next = across(m)
        if (p.power && m.power) for (let part = 0; part < 3; part++) for (let k = 0; k < 2; k++) {
          const four = [[p, last[part][k]], [p, last[part][k + 1]], [m, next[part][k + 1]], [m, next[part][k]]] as const
          four.forEach(([o, [out, high, white]], c) => { at.set([o.x + o.nx * out, high, o.z + o.nz * out], n * 12 + c * 3); tint.set([r0, g, b, white], n * 16 + c * 4) })
          n++
        }
        last = next
      }
    }
    for (const { x, z, big, born } of this.rings) {
      const t = (time - born) / 1.5
      if (t >= 1) continue
      const r = big * (1.4 + 4.6 * Math.sqrt(t)), inner = r * Math.min(0.85, t * 1.3), white = (1 - t) ** 1.4
      for (let i = 0; i < ROUND; i++, n++) [[i, r, 0], [i + 1, r, 0], [i + 1, inner, white], [i, inner, white]].forEach(([k, out, a], c) => { const w = k / ROUND * Math.PI * 2; at.set([x + Math.cos(w) * out, 0.07, z + Math.sin(w) * out], n * 12 + c * 3); tint.set([r0, g, b, a], n * 16 + c * 4) })
    }
    this.mesh.geometry.setDrawRange(0, n * 6)
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.color.needsUpdate = true
  }
}
