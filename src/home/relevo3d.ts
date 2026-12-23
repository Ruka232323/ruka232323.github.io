import { BufferAttribute, BufferGeometry, Camera, DoubleSide, Mesh, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three'
import { altitude, DISTANCIA, EXAGERO, FAIXAS, INCLINACAO, PIVO, rota, type Vista } from './terreno'

const NX = 400, NY = 320
/** Grade mais densa no centro, onde o mapa é visto de perto. */
const distorcer = (s: number, centro: number, perto: number, longe: number) => centro + s * (perto + (longe - perto) * s * s)

const vertice = /* glsl */ `
  attribute vec3 relevo;
  uniform float ex, exagero;
  varying vec3 vR; varying vec2 vMapa;
  void main() {
    vR = relevo; vMapa = position.xz;
    vec3 p = vec3((position.x - ${PIVO[0]}) * ex, max(relevo.x, 0.0) * exagero, position.z - ${PIVO[1]});
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`

const N = FAIXAS.length
const fragmento = /* glsl */ `
  uniform float ex, exagero, avanco, densidade;
  uniform vec3 cor[${N}]; uniform float corte[${N}];
  uniform vec2 pt[${rota.length}];
  varying vec3 vR; varying vec2 vMapa;
  float traco(float v, float larg) {
    float d = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-5);
    return 1.0 - smoothstep(larg * 0.5, larg * 0.5 + 1.0, d);
  }
  void main() {
    float h = vR.x;
    float aa = max(fwidth(h), 1e-5);
    vec3 c = vec3(0.910, 0.937, 0.949);
    for (int i = 0; i < ${N}; i++) c = mix(c, cor[i], smoothstep(corte[i] - aa, corte[i] + aa, h));
    vec3 tinta = vec3(0.078, 0.137, 0.247);
    float terra = smoothstep(-aa, aa, h);
    vec3 n = normalize(vec3(-vR.y * exagero / ex, 0.55, -vR.z * exagero));
    float luz = dot(n, normalize(vec3(-0.6, 0.75, -0.55)));
    c *= mix(1.0, clamp(0.77 + luz * 0.34, 0.68, 1.08), terra);
    float fino = traco(h / 0.04, densidade * 0.6);
    float mestre = traco(h / 0.2, densidade * 1.3);
    float junto = 1.0 - smoothstep(0.25, 0.6, fwidth(h / 0.04));
    c = mix(c, mix(vec3(0.25, 0.50, 0.63), tinta, terra), max(fino * mix(0.3, 0.3, terra) * junto, mestre * mix(0.35, 0.55, terra)));
    float costa = 1.0 - smoothstep(densidade * 0.6, densidade * 0.6 + 1.0, abs(h) / aa);
    c = mix(c, tinta, costa * 0.85);
    vec2 g = vMapa * vec2(5.0, 5.0);
    c = mix(c, tinta, max(traco(g.x, densidade * 0.4), traco(g.y, densidade * 0.4)) * 0.13);
    float r = 0.0;
    vec2 ddx = dFdx(vMapa) * vec2(ex, 1.0), ddy = dFdy(vMapa) * vec2(ex, 1.0);
    for (int i = 0; i < ${rota.length - 1}; i++) {
      vec2 a = pt[i], ab = (pt[i + 1] - a) * vec2(ex, 1.0), ap = (vMapa - a) * vec2(ex, 1.0);
      float trecho = clamp(avanco - float(i), 0.0, 1.0);
      if (trecho <= 0.0) continue;
      float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, trecho);
      vec2 fora = ap - ab * t;
      float d = max(length(fora), 1e-6);
      vec2 dir = fora / d;
      float px = max(length(vec2(dot(dir, ddx), dot(dir, ddy))), 1e-5);
      r = max(r, 1.0 - smoothstep(densidade * 1.6, densidade * 1.6 + 1.0, d / px));
    }
    c = mix(c, vec3(0.659, 0.110, 0.384), r);
    gl_FragColor = vec4(c, 1.0);
  }`

const rgb = (hex: string) => new Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number])

function malha() {
  const pos = new Float32Array((NX + 1) * (NY + 1) * 3), rel = new Float32Array(pos.length)
  const xs = Array.from({ length: NX + 1 }, (_, i) => distorcer((2 * i) / NX - 1, 0.55, 0.6, 1.9))
  const ys = Array.from({ length: NY + 1 }, (_, j) => distorcer((2 * j) / NY - 1, 0.5, 0.65, 1.5))
  const at = (i: number, j: number) => j * (NX + 1) + i
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const k = at(i, j) * 3
    pos[k] = xs[i]!; pos[k + 2] = ys[j]!; rel[k] = altitude(xs[i]!, ys[j]!)
  }
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const k = at(i, j) * 3
    const e = Math.max(0, i - 1), d = Math.min(NX, i + 1), n = Math.max(0, j - 1), s = Math.min(NY, j + 1)
    rel[k + 1] = (rel[at(d, j) * 3]! - rel[at(e, j) * 3]!) / (xs[d]! - xs[e]!)
    rel[k + 2] = (rel[at(i, s) * 3]! - rel[at(i, n) * 3]!) / (ys[s]! - ys[n]!)
  }
  const idx = new Uint32Array(NX * NY * 6)
  let q = 0
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = at(i, j), b = a + 1, c = at(i, j + 1), d = c + 1
    idx.set([a, c, b, b, c, d], q); q += 6
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('relevo', new BufferAttribute(rel, 3))
  g.setIndex(new BufferAttribute(idx, 1))
  return g
}

export interface Relevo3D {
  ajustar(w: number, h: number, v: Vista): void
  desenhar(giro: number, avanco: number): void
  liberar(): void
}

/** Lança erro quando não há WebGL; quem chama mostra o mapa estático. */
export function criarRelevo(alvo: HTMLElement, aoPerder: () => void): Relevo3D {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
  const tela = renderer.domElement
  const perdeu = (e: Event) => { e.preventDefault(); aoPerder() }
  tela.addEventListener('webglcontextlost', perdeu)
  tela.setAttribute('aria-hidden', 'true')
  const densidade = Math.min(2, window.devicePixelRatio || 1)
  renderer.setPixelRatio(densidade)
  const geo = malha()
  const mat = new ShaderMaterial({
    vertexShader: vertice, fragmentShader: fragmento, side: DoubleSide,
    uniforms: {
      ex: { value: 1 }, exagero: { value: EXAGERO }, avanco: { value: 0 }, densidade: { value: densidade },
      cor: { value: FAIXAS.map((f) => rgb(f[1])) }, corte: { value: FAIXAS.map((f) => f[0]) },
      pt: { value: rota.map((p) => new Vector2(...p.mapa)) },
    },
  })
  const chao = new Mesh(geo, mat)
  chao.frustumCulled = false
  const cena = new Scene()
  cena.add(chao)
  const cam = new Camera()
  cam.position.set(0, DISTANCIA * Math.sin(INCLINACAO), DISTANCIA * Math.cos(INCLINACAO))
  cam.rotation.x = -INCLINACAO
  alvo.append(tela)
  return {
    ajustar(w, h, v) {
      renderer.setSize(w, h)
      const n = 0.1 / v.f
      cam.projectionMatrix.makePerspective(-v.cx * n, (w - v.cx) * n, v.cy * n, -(h - v.cy) * n, 0.1, 12)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      mat.uniforms.ex!.value = v.ex
    },
    desenhar(giro, avanco) {
      chao.rotation.y = giro
      mat.uniforms.avanco!.value = avanco
      renderer.render(cena, cam)
    },
    liberar() {
      tela.removeEventListener('webglcontextlost', perdeu)
      geo.dispose(); mat.dispose(); renderer.dispose(); renderer.forceContextLoss()
      tela.remove()
    },
  }
}
