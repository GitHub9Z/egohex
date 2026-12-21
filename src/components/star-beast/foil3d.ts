import {
  CanvasTexture,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three'
import type { Motion, PackView, Prints } from './packArt'

// Specular highlights follow the actual sheet normals, including the bent edge.
// The card has a thinner iridescent film and independent prints on both faces.
const vertexShader = `
  varying vec2 st;
  varying vec3 n;
  varying vec3 eye;
  void main() {
    st = uv;
    n = normalMatrix * normal;
    vec4 v = modelViewMatrix * vec4(position,1.);
    eye = -v.xyz;
    gl_Position = projectionMatrix * v;
  }`
const fragmentShader = `
  varying vec2 st;
  varying vec3 n;
  varying vec3 eye;
  uniform sampler2D image;
  uniform float film;
  uniform float foilSweep;
  uniform float time;
  void main() {
    vec2 edge = min(st,1.-st);
    if(film>0. && length(max(vec2(.046)-edge*vec2(1.,1.38),0.))>.046) discard;
    vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
    vec3 R = reflect(-normalize(eye),N);
    vec3 rgb = texture2D(image,st).rgb;
    if(!gl_FrontFacing) rgb = vec3(.70,.69,.74);
    float stripe = R.x + R.y*.32 + .25*sin(time*1.85);
    float gloss = pow(max(0.,1.-abs(stripe-.16)),16.);
    float rim = pow(max(0.,1.-abs(stripe+.61)),7.);
    float rainbow = stripe*4.+st.y*9.+time;
    vec3 holo = .5+.5*cos(vec3(0.,2.,4.)+rainbow);
    float grain = fract(sin(dot(floor(st*vec2(760.,1120.)),vec2(12.9898,78.233)))*43758.5);
    float metal = 1.-film;
    float lambert = clamp(dot(N,normalize(vec3(-.52,.72,1.))),0.,1.);
    vec3 c = rgb * (.76+.32*lambert+film*.04);
    c += (gloss*.43+rim*.28)*(.62+.38*holo) * (1.-.45*film);
    c += metal * (.038*(grain-.5) + .24*pow(abs(R.x),8.));
    c += film * (.32*holo*gloss+.16*holo*smoothstep(.972,.999,grain));
    float line = abs(st.x - st.y*.35 - foilSweep);
    c += vec3(1.,.84,.36) * .65 * (1.-smoothstep(.01,.17,line));
    gl_FragColor = vec4(c,1.);
  }`

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const seam = 175 / 1200
const cols = 80

export function createFoilView(canvas: HTMLCanvasElement, art: Prints): PackView {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) throw new Error('No WebGL2')
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  const camera = new PerspectiveCamera((2 * Math.atan(2.5 / 9) * 180) / Math.PI, 0.72, 0.1, 30)
  camera.position.z = 9
  const scene = new Scene(),
    group = new Group(),
    card = new Group(),
    bag = new Group()
  scene.add(group)
  group.add(card, bag)
  const textures = [art.bag, art.front, art.back].map((print) => new CanvasTexture(print))
  const surfaces: Mesh<PlaneGeometry, ShaderMaterial>[] = []
  function surface(index: number, geometry: PlaneGeometry) {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: index ? FrontSide : DoubleSide,
      uniforms: {
        image: { value: textures[index] },
        film: { value: index ? 1 : 0 },
        time: { value: 0 },
        foilSweep: { value: -1 },
      },
    })
    const mesh = new Mesh(geometry, material)
    mesh.frustumCulled = false
    surfaces.push(mesh)
    return mesh
  }
  for (const face of [1, 2]) {
    const side = surface(face, new PlaneGeometry(1.95, 2.69))
    side.rotation.y = face === 2 ? Math.PI : 0
    side.position.z = face === 2 ? -0.011 : 0.011
    card.add(side)
  }
  // Two tessellated sheets share one jagged seam until the pointer passes
  // it. Flex the newly detached part around the moving tear front.
  function sheet(cap: boolean) {
    const rows = cap ? 12 : 48
    const geo = new PlaneGeometry(2.24, 3.5, cols, rows)
    const uv = geo.getAttribute('uv'),
      pos = geo.getAttribute('position')
    const mesh = surface(0, geo)
    bag.add(mesh)
    const points = Array.from({ length: pos.count }, (_, i) => {
      const u = uv.getX(i),
        t = 1 - uv.getY(i)
      const split = seam + 0.0028 * Math.sin(75 * u) + 0.0022 * Math.cos(136 * u)
      const v = cap ? t * split : split + t * (1 - split)
      uv.setXY(i, u, 1 - v)
      const x = (u - 0.5) * 2.24
      const end = Math.min(v, 1 - v)
      const fold = clamp((end - 0.07) / 0.088)
      const y = (0.5 - v) * 3.5 + (end < 0.00001 ? (i % 2) * 0.019 : 0)
      const pinch = 1 - Math.pow(2 * u - 1, 10)
      const wrinkle = 0.008 * Math.sin(36 * u + v * 4) + 0.004 * Math.cos(57 * u + v * 6)
      const crease = Math.cos(62 * u + v) * 0.017 * Math.exp(-Math.abs(end - 0.125) * 12)
      const z = 0.053 + pinch * (0.14 + wrinkle + crease) * fold
      return { u, x, y, z }
    })
    function bend(tear: number, direction: number) {
      for (let i = 0; i < points.length; i++) {
        const { u, x, y, z } = points[i]
        const dist = direction > 0 ? u : 1 - u
        const torn = Math.max(0, tear - dist)
        const angle = Math.min(1, torn * 3.8)
        const drift = cap ? Math.sin(torn * 4.1) * 0.14 + torn * 0.18 : 0
        const peel = cap ? Math.sin(angle * 1.4) * 0.32 : 0
        const curl = cap ? (y - 1.24) * angle : 0
        const sag = cap ? 0 : Math.exp(-Math.abs(y - 1.24) * 6) * angle
        pos.setXYZ(
          i,
          x + direction * (torn * torn * (cap ? 0.23 : 0) - curl * 0.23),
          y + drift + curl * (Math.cos(torn * 1.55) - 1) - sag * 0.11,
          z + peel + curl * Math.sin(torn * 1.65) + sag * 0.04,
        )
      }
      pos.needsUpdate = true
      geo.computeVertexNormals()
    }
    bend(0, 1)
    return { mesh, bend }
  }
  const upper = sheet(true),
    lower = sheet(false)
  let last = -1
  function resize() {
    const w = Math.max(1, Math.min(1024, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))))
    renderer.setSize(w, Math.round(w / 0.72), false)
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(canvas)
  resize()
  function render({ tear, direction, open, lift, flip, x, y, clock }: Motion) {
    for (const mesh of surfaces) mesh.material.uniforms.time.value = clock
    if (last !== tear * direction) {
      upper.bend(tear, direction)
      lower.bend(tear, direction)
      last = tear * direction
    }
    group.rotation.set(
      -0.06 - y * 0.3 + 0.045 * Math.cos(clock * 1.5),
      x * 0.48 + 0.145 * Math.sin(clock * 1.18),
      -0.035 + 0.044 * Math.sin(clock),
    )
    group.position.y = 0.035 * Math.cos(clock * 1.9)
    upper.mesh.position.set(direction * open * 2.35, open * 3.8, open * 0.8)
    upper.mesh.rotation.z = direction * open * 1.9
    upper.mesh.visible = open < 0.98
    lower.mesh.position.y = -0.72 * open - 2.88 * lift - flip * 3.8
    lower.mesh.rotation.z = -0.055 * open - 0.3 * lift
    lower.mesh.visible = flip < 0.65
    card.position.set(0, (0.48 * open + 0.32 * lift) * (1 - flip), -0.09 + flip * 0.72)
    card.rotation.set(-0.1 * Math.sin(Math.PI * flip), Math.PI * (1 - flip), 0.05 * open * (1 - flip))
    const punch = art.gold ? Math.sin(Math.PI * flip ** 4) : 0
    card.scale.setScalar(1 + 0.125 * flip + 0.14 * punch)
    if (art.gold && flip > 0.5) {
      surfaces[0].material.uniforms.foilSweep.value = flip < 1 ? (flip - 0.7) * 5 : 1.45 - (clock % 3) * 1.4
    }
    renderer.render(scene, camera)
  }
  function dispose() {
    watcher.disconnect()
    for (const mesh of surfaces) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    for (const texture of textures) texture.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return { render, dispose }
}
