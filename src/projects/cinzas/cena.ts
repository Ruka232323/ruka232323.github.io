import * as T from 'three'
import { RAIO_ARENA, type Jogo, type Tipo } from './regras'

const COR = { chao: 0x2c3a56, fundo: 0x18233b, brasa: 0xff8a4c, bruto: 0xc93a5e, cuspidor: 0xe9c46a, heroi: 0xe8f3f7, tiro: 0xbdf0ff, tiroIni: 0xffd166 }
const MAX = 80

/** Desenha um Jogo com three.js. Não altera as regras. */
export class Cena {
  private r: T.WebGLRenderer
  private cena = new T.Scene()
  private cam = new T.PerspectiveCamera(46, 1, 0.1, 120)
  private heroi = new T.Group()
  private corpo: T.MeshStandardMaterial
  private malhas: Record<Tipo, T.InstancedMesh>
  private tiros: T.InstancedMesh
  private faiscas: T.InstancedMesh
  private o = new T.Object3D()
  private cor = new T.Color()
  private luz = new T.PointLight(0x9fdcf5, 60, 16)
  private raio = new T.Raycaster()
  private plano = new T.Plane(new T.Vector3(0, 1, 0), 0)

  constructor(canvas: HTMLCanvasElement, private calmo: boolean) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    this.cena.background = new T.Color(COR.fundo)
    this.cena.fog = new T.Fog(COR.fundo, 30, 58)
    this.cena.add(new T.HemisphereLight(0xbcd3ff, 0x5a3548, 1.7))
    const sol = new T.DirectionalLight(0xffc79a, 2.2)
    sol.position.set(-8, 14, 6)
    this.cena.add(sol)

    const chao = new T.Mesh(new T.CylinderGeometry(RAIO_ARENA + 0.6, RAIO_ARENA + 1.6, 1.2, 64), new T.MeshStandardMaterial({ color: COR.chao, roughness: 0.95 }))
    chao.position.y = -0.6
    this.cena.add(chao)
    for (let k = 1; k <= 4; k++) {
      const anel = new T.Mesh(new T.RingGeometry(k * 4.1, k * 4.1 + 0.045, 96), new T.MeshBasicMaterial({ color: 0x4a5d80 }))
      anel.rotation.x = -Math.PI / 2
      anel.position.y = 0.01
      this.cena.add(anel)
    }
    const borda = new T.Mesh(new T.TorusGeometry(RAIO_ARENA + 0.5, 0.09, 8, 128), new T.MeshBasicMaterial({ color: 0xff8a4c }))
    borda.rotation.x = Math.PI / 2
    this.cena.add(borda)
    const pedras = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0x3a4867, roughness: 1, flatShading: true }), 46)
    for (let k = 0; k < 46; k++) {
      const a = k * 2.399
      const d = RAIO_ARENA + 4 + ((k * 7.3) % 13)
      this.o.position.set(Math.sin(a) * d, -1.5 + ((k * 3.7) % 2), Math.cos(a) * d)
      this.o.rotation.set(k, k * 2, 0)
      this.o.scale.set(1 + (k % 3), 1.5 + ((k * 1.7) % 4), 1 + (k % 2))
      this.o.updateMatrix()
      pedras.setMatrixAt(k, this.o.matrix)
    }
    this.cena.add(pedras)

    this.corpo = new T.MeshStandardMaterial({ color: COR.heroi, emissive: 0x5fb6d6, emissiveIntensity: 0.35, flatShading: true })
    const tronco = new T.Mesh(new T.ConeGeometry(0.55, 1.3, 6), this.corpo)
    tronco.position.y = 0.65
    const cabeca = new T.Mesh(new T.IcosahedronGeometry(0.3, 0), this.corpo)
    cabeca.position.y = 1.45
    const cano = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.9), new T.MeshStandardMaterial({ color: 0xa81c62 }))
    cano.position.set(0.3, 0.75, 0.5)
    this.heroi.add(tronco, cabeca, cano)
    this.luz.position.y = 3
    this.heroi.add(this.luz)
    this.cena.add(this.heroi)

    const inst = (g: T.BufferGeometry, n: number, mat: T.Material) => {
      const m = new T.InstancedMesh(g, mat, n)
      m.frustumCulled = false
      m.setColorAt(0, new T.Color(0xffffff))
      this.cena.add(m)
      return m
    }
    const fosco = () => new T.MeshStandardMaterial({ flatShading: true, roughness: 0.6 })
    this.malhas = { brasa: inst(new T.TetrahedronGeometry(0.62), MAX, fosco()), bruto: inst(new T.DodecahedronGeometry(1), MAX, fosco()), cuspidor: inst(new T.OctahedronGeometry(0.68), MAX, fosco()) }
    this.tiros = inst(new T.SphereGeometry(0.15, 8, 6), 300, new T.MeshBasicMaterial())
    this.faiscas = inst(new T.TetrahedronGeometry(0.16), 400, new T.MeshBasicMaterial())
  }

  redimensionar(w: number, h: number) {
    this.r.setSize(w, h, false)
    this.cam.aspect = w / h
    // Em telas em pé, afasta a câmera para a arena continuar legível.
    this.cam.fov = w < h ? 60 : 46
    this.cam.updateProjectionMatrix()
  }

  /** Converte um ponto da tela (-1 a 1) em um ponto do chão. */
  noChao(nx: number, ny: number): [number, number] | undefined {
    this.raio.setFromCamera(new T.Vector2(nx, ny), this.cam)
    const v = this.raio.ray.intersectPlane(this.plano, new T.Vector3())
    return v ? [v.x, v.z] : undefined
  }

  desenhar(j: Jogo) {
    const { o, cor } = this
    this.heroi.position.set(j.x, 0, j.z)
    this.heroi.rotation.y = j.angulo
    const ferido = j.invencivel > 0 && j.impulso <= 0
    this.corpo.emissive.setHex(ferido ? 0xff3355 : 0x5fb6d6)
    this.corpo.emissiveIntensity = ferido ? 0.9 : j.impulso > 0 ? 1.2 : 0.35

    const n: Record<Tipo, number> = { brasa: 0, bruto: 0, cuspidor: 0 }
    for (const i of j.inimigos) {
      const k = n[i.tipo]++
      if (k >= MAX) continue
      const giro = this.calmo ? i.id : j.tempo * (i.tipo === 'bruto' ? 0.8 : 3) + i.id
      o.position.set(i.x, i.raio + 0.15 + (this.calmo ? 0 : Math.sin(j.tempo * 6 + i.id) * 0.08), i.z)
      o.rotation.set(i.tipo === 'cuspidor' ? 0 : giro * 0.6, giro, 0)
      o.scale.setScalar(i.atingido > 0 ? 1.15 : 1)
      o.updateMatrix()
      this.malhas[i.tipo].setMatrixAt(k, o.matrix)
      this.malhas[i.tipo].setColorAt(k, cor.setHex(i.atingido > 0 ? 0xffffff : COR[i.tipo]))
    }
    for (const t of Object.keys(n) as Tipo[]) this.fechar(this.malhas[t], Math.min(MAX, n[t]))

    o.rotation.set(0, 0, 0)
    let k = 0
    for (const p of j.projeteis.slice(0, 300)) {
      o.position.set(p.x, 0.8, p.z)
      o.scale.setScalar(p.inimigo ? 1.7 : 1)
      o.updateMatrix()
      this.tiros.setMatrixAt(k, o.matrix)
      this.tiros.setColorAt(k++, cor.setHex(p.inimigo ? COR.tiroIni : COR.tiro))
    }
    this.fechar(this.tiros, k)
    k = 0
    for (const f of j.faiscas) {
      for (let q = 0; q < 8 && k < 400; q++) {
        const a = q * 0.785 + f.x
        const d = (0.45 - f.t) * 6
        o.position.set(f.x + Math.sin(a) * d, 0.6 + f.t * 2, f.z + Math.cos(a) * d)
        o.scale.setScalar(Math.max(0.05, f.t * 3))
        o.updateMatrix()
        this.faiscas.setMatrixAt(k, o.matrix)
        this.faiscas.setColorAt(k++, cor.setHex(f.cor === 'dano' ? 0xff3355 : COR.brasa))
      }
    }
    this.fechar(this.faiscas, k)

    const segue = this.cam.aspect < 1 ? 0.95 : 0.7
    this.cam.position.set(j.x * segue, 20, j.z * segue + 12)
    this.cam.lookAt(j.x * segue, 0, j.z * segue + 0.5)
    this.r.render(this.cena, this.cam)
  }

  private fechar(m: T.InstancedMesh, n: number) {
    m.count = n
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }

  fim() {
    this.cena.traverse((x) => {
      if (x instanceof T.Mesh) {
        x.geometry.dispose()
        ;(x.material as T.Material).dispose()
        if (x instanceof T.InstancedMesh) x.dispose()
      }
    })
    this.r.dispose()
  }
}
