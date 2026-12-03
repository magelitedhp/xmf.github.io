import * as THREE from 'three'
import { BUILDINGS, CRATES, EXITS, GENERATOR, OBSTACLES } from './map'
import type { Raid, KitId } from './model'

export class PortScene {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(76, 1, 0.06, 260)
  readonly renderer: THREE.WebGLRenderer
  readonly walls: THREE.Object3D[] = []
  readonly targets: THREE.Object3D[] = []
  readonly guards = new Map<number, THREE.Group>()
  readonly crates = new Map<string, THREE.Group>()
  private drops = new Map<number, THREE.Group>()
  readonly weapon = new THREE.Group()
  readonly ray = new THREE.Raycaster()
  private materials = new Map<string, THREE.MeshStandardMaterial>()
  private textures: THREE.Texture[] = []
  private observer: ResizeObserver
  private muzzle: THREE.Mesh
  private traces: { mesh: THREE.Line; life: number }[] = []
  private windmills: THREE.Group[] = []
  private exitLights: THREE.Mesh[] = []

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
    this.scene.background = new THREE.Color(0xb7c8c6)
    this.scene.fog = new THREE.FogExp2(0xb7c8c6, 0.009)
    this.scene.add(new THREE.HemisphereLight(0xe1f3f2, 0x3e4942, 2.3))
    const sun = new THREE.DirectionalLight(0xffe1ad, 3.1)
    sun.position.set(-45, 65, 38)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = sun.shadow.camera.bottom = -65
    sun.shadow.camera.right = sun.shadow.camera.top = 65
    sun.shadow.camera.far = 180
    sun.shadow.bias = -0.001
    sun.shadow.normalBias = 0.08
    this.scene.add(sun)
    this.scene.add(this.camera)
    this.camera.rotation.order = 'YXZ'
    this.buildWorld()
    this.camera.add(this.weapon)
    this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffcf72 }))
    this.muzzle.position.set(0, 0.04, -0.73)
    this.muzzle.visible = false
    this.weapon.add(this.muzzle)
    this.setWeapon('scout')
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
    this.camera.position.set(45, 31, 57)
    this.camera.lookAt(-4, 0, -3)
  }

  private material(color: number, roughness = 0.85) {
    const key = `${color}-${roughness}`
    if (!this.materials.has(key)) this.materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness: roughness < 0.5 ? 0.55 : 0.08 }))
    return this.materials.get(key)!
  }

  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, parent: THREE.Object3D = this.scene) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.material(color))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  private cylinder(x: number, y: number, z: number, radius: number, h: number, color: number, parent: THREE.Object3D = this.scene) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 12), this.material(color, 0.45))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  private sign(text: string, x: number, y: number, z: number, width = 5, color = '#d9e9d3') {
    const canvas = document.createElement('canvas')
    canvas.width = 512; canvas.height = 128
    const context = canvas.getContext('2d')!
    context.fillStyle = '#1b302c'; context.fillRect(0, 0, 512, 128)
    context.fillStyle = color; context.font = 'bold 54px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 256, 68)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(texture)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }))
    mesh.position.set(x, y, z)
    this.scene.add(mesh)
    return mesh
  }

  private buildWorld() {
    const groundCanvas = document.createElement('canvas')
    groundCanvas.width = groundCanvas.height = 128
    const ctx = groundCanvas.getContext('2d')!
    ctx.fillStyle = '#777c70'; ctx.fillRect(0, 0, 128, 128)
    let seed = 134
    for (let i = 0; i < 2000; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      ctx.fillStyle = i % 2 ? '#858878' : '#656d63'
      ctx.fillRect(seed % 128, (seed >>> 10) % 128, 1, 1)
    }
    const groundTexture = new THREE.CanvasTexture(groundCanvas)
    groundTexture.wrapS = groundTexture.wrapT = THREE.RepeatWrapping
    groundTexture.repeat.set(24, 24); groundTexture.colorSpace = THREE.SRGBColorSpace
    this.textures.push(groundTexture)
    const ground = this.box(0, -0.22, 0, 96, 0.4, 96, 0xffffff)
    ground.material = new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 1 })
    const water = this.box(0, -1.4, 0, 400, 0.3, 400, 0x427b7c)
    water.material = new THREE.MeshStandardMaterial({ color: 0x427b7c, metalness: 0.6, roughness: 0.28 })
    this.box(0, -1, 0, 98, 1.7, 98, 0x626d66)
    this.box(0, 0.008, 0, 10, 0.015, 94, 0x505e59)
    this.box(0, 0.01, 25, 94, 0.02, 7, 0x505e59)
    for (let z = -40; z <= 40; z += 8) this.box(0, 0.026, z, 0.13, 0.018, 3, 0xc4b984)
    for (const o of OBSTACLES) {
      const mesh = this.box(o.x, o.h / 2, o.z, o.w, o.h, o.d, o.color)
      this.walls.push(mesh)
      if (o.type === 'container') {
        for (let z = o.z - o.d / 2 + 0.3; z < o.z + o.d / 2; z += 0.7) {
          this.box(o.x + o.w / 2 + 0.03, o.h / 2, z, 0.06, o.h - 0.15, 0.14, o.color)
          this.box(o.x - o.w / 2 - 0.03, o.h / 2, z, 0.06, o.h - 0.15, 0.14, o.color)
        }
        this.sign('PORT / CARGO', o.x, 1.7, o.z + o.d / 2 + 0.04, 3)
      }
    }
    for (const b of BUILDINGS) {
      const roof = this.box(b.x, b.h + 0.12, b.z, b.w + 0.6, 0.28, b.d + 0.6, 0x384e4b)
      this.walls.push(roof)
      this.box(b.x, 0.025, b.z, b.w, 0.04, b.d, 0x94988a)
      for (const side of [-1, 1]) {
        const lintel = this.box(b.x, b.h - 0.7, b.z + side * b.d / 2, 4.4, 1.4, 0.7, b.color)
        this.walls.push(lintel)
      }
      this.sign(b.name, b.x, b.h - 0.65, b.z + b.d / 2 + 0.38, 5.6)
      this.box(b.x, b.h - 0.3, b.z, 4, 0.12, 0.3, 0xbde2d7)
      const lamp = new THREE.PointLight(0xb6d8cd, 20, 15, 2)
      lamp.position.set(b.x, b.h - 1, b.z); this.scene.add(lamp)
    }
    for (let z = -44; z <= 44; z += 8) {
      for (const x of [-47.3, 47.3]) {
        this.cylinder(x, 1.15, z, 0.07, 2.3, 0x344b46)
        this.box(x, 0.85, z, 0.06, 0.06, 8, 0x344b46)
        this.box(x, 1.8, z, 0.06, 0.06, 8, 0x344b46)
      }
    }
    for (const z of [-47.3, 47.3]) this.box(0, 0.6, z, 95, 1.2, 0.4, 0x707d70)
    for (const [x, z] of [[-14, 26], [15, -12], [-22, -39], [40, 29]]) {
      this.cylinder(x!, 4.7, z!, 0.12, 9.4, 0x3c5048)
      this.box(x! + 0.6, 9.25, z!, 1.4, 0.18, 0.5, 0xf4df9f)
    }
    // A distant breakwater, turbine towers and silhouettes frame the original harbor.
    this.box(0, 6, -62, 150, 12, 8, 0x7b8a80)
    for (let x = -65; x < 80; x += 15) this.box(x, 3, -56, 7, 6, 5, 0x5e756e)
    for (const [x, z] of [[-80, -45], [70, -85], [-40, -95]]) {
      this.cylinder(x!, 20, z!, 0.8, 40, 0xc3c9bb)
      const rotor = new THREE.Group(); rotor.position.set(x!, 40, z!); this.scene.add(rotor)
      this.cylinder(0, 0, 0, 1, 1.2, 0xd3d7c8, rotor).rotation.x = Math.PI / 2
      for (let a = 0; a < 3; a++) {
        const blade = this.box(0, 7, 0, 0.8, 14, 0.3, 0xd3d7c8, rotor)
        const pivot = new THREE.Group(); rotor.add(pivot); pivot.add(blade); pivot.rotation.z = a * Math.PI * 2 / 3
      }
      this.windmills.push(rotor)
    }
    for (const crate of CRATES) {
      const group = new THREE.Group(); group.position.set(crate.x, 0, crate.z); this.scene.add(group)
      this.box(0, 0.43, 0, 1.25, 0.86, 0.85, crate.tier >= 2 ? 0x53656a : 0x827455, group)
      this.box(0, 0.89, 0, 1.3, 0.12, 0.9, 0x303d36, group)
      this.box(0, 0.92, 0.46, 0.6, 0.09, 0.03, crate.tier >= 2 ? 0xd8b46d : 0xb8d2a0, group)
      this.crates.set(crate.id, group)
    }
    this.box(GENERATOR.x, 0.9, GENERATOR.z, 1.5, 1.8, 1.2, 0x304e48)
    this.box(GENERATOR.x, 1.3, GENERATOR.z + 0.62, 0.8, 0.45, 0.03, 0xd4a857)
    this.sign('启动供电', GENERATOR.x, 2.4, GENERATOR.z + 0.64, 2.4)
    for (const exit of EXITS) {
      const pad = this.box(exit.x, 0.04, exit.z, 4.6, 0.07, 4.6, 0x42665e)
      const ring = new THREE.Mesh(new THREE.RingGeometry(2, 2.2, 32), new THREE.MeshBasicMaterial({ color: 0x9adcb7, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }))
      ring.rotation.x = -Math.PI / 2; ring.position.copy(pad.position); ring.position.y = 0.09; this.scene.add(ring)
      this.exitLights.push(ring)
      this.sign(exit.name, exit.x, 2.6, exit.z - 2.2, 3.8)
      this.cylinder(exit.x - 2.2, 1.5, exit.z - 2.2, 0.08, 3, 0x354d43)
      this.cylinder(exit.x + 2.2, 1.5, exit.z - 2.2, 0.08, 3, 0x354d43)
    }
  }

  setWeapon(id: KitId) {
    for (const child of [...this.weapon.children]) if (child !== this.muzzle) {
      this.weapon.remove(child)
      if (child instanceof THREE.Mesh) child.geometry.dispose()
    }
    const long = id !== 'scout'
    this.box(0, 0, -0.26, 0.14, 0.13, long ? 0.55 : 0.25, 0x273633, this.weapon)
    this.box(0, -0.12, -0.1, 0.11, 0.24, 0.1, 0x455047, this.weapon).rotation.x = -0.2
    this.box(0, 0.055, -0.48, 0.055, 0.055, long ? 0.47 : 0.17, 0x1c2726, this.weapon)
    this.box(0, 0.13, -0.28, 0.055, 0.07, 0.08, 0x1a2220, this.weapon)
    this.box(0, 0.15, -0.3, 0.024, 0.02, 0.03, 0x8fd8b6, this.weapon)
    if (long) this.box(0, -0.12, -0.33, 0.09, 0.22, 0.14, 0x36403a, this.weapon)
    this.box(0.09, -0.13, 0.02, 0.12, 0.13, 0.32, 0x596f64, this.weapon)
    this.box(-0.07, -0.12, -0.35, 0.11, 0.12, 0.2, 0x596f64, this.weapon)
  }

  loadRaid(raid: Raid) {
    for (const group of [...this.guards.values(), ...this.drops.values()]) {
      group.traverse(child => { if (child instanceof THREE.Mesh) child.geometry.dispose() })
      this.scene.remove(group)
    }
    this.guards.clear(); this.drops.clear(); this.targets.length = 0
    for (const enemy of raid.enemies) {
      const group = new THREE.Group(); group.position.set(enemy.x, 0, enemy.z)
      const color = enemy.id === 5 ? 0x67616a : 0x596153
      this.box(0, 1.07, 0, 0.63, 0.75, 0.36, color, group)
      this.box(0, 1.13, 0.22, 0.5, 0.48, 0.13, 0x2c3831, group)
      this.box(-0.17, 0.36, 0, 0.23, 0.72, 0.25, 0x3d4639, group)
      this.box(0.17, 0.36, 0, 0.23, 0.72, 0.25, 0x3d4639, group)
      const head = this.box(0, 1.62, 0, 0.36, 0.36, 0.34, 0xa4997c, group)
      head.userData.head = true
      this.box(0, 1.8, -0.02, 0.43, 0.16, 0.4, color, group).userData.head = true
      this.box(0, 1.65, 0.18, 0.31, 0.09, 0.03, 0x222e2b, group).userData.head = true
      this.box(0.2, 1.15, 0.4, 0.12, 0.13, 0.75, 0x202a26, group)
      group.traverse(child => { if (child instanceof THREE.Mesh) { child.userData.enemyId = enemy.id; this.targets.push(child) } })
      group.visible = enemy.hp > 0
      this.guards.set(enemy.id, group); this.scene.add(group)
      const drop = new THREE.Group()
      this.box(0, 0.2, 0, 0.75, 0.4, 0.5, 0x767853, drop)
      this.box(0, 0.42, 0, 0.16, 0.04, 0.52, 0xd6e7a4, drop)
      this.box(0, 0.5, 0, 0.25, 0.12, 0.06, 0x303e30, drop)
      this.drops.set(enemy.id, drop); this.scene.add(drop)
    }
    this.setWeapon(raid.kit)
    this.weapon.visible = true
    this.updateRaid(raid, 0, false, 0, 0)
  }

  updateRaid(raid: Raid, bob: number, aiming: boolean, recoil: number, reload: number, jumpHeight = 0) {
    this.camera.position.set(raid.x, 1.7 + jumpHeight + Math.sin(bob * 2) * 0.025, raid.z)
    this.camera.rotation.set(raid.pitch + recoil, raid.yaw, 0, 'YXZ')
    this.camera.fov += ((aiming ? 47 : 76) - this.camera.fov) * 0.2
    this.camera.updateProjectionMatrix()
    this.weapon.position.set(aiming ? 0 : 0.24 + Math.cos(bob) * 0.009, aiming ? -0.19 : -0.24 + Math.sin(bob * 2) * 0.008, -0.14 + recoil * 2)
    this.weapon.rotation.set(reload > 0 ? -0.65 : 0, reload > 0 ? -0.25 : 0, reload > 0 ? 0.4 : 0)
    this.muzzle.visible = recoil > 0.012 && reload <= 0
    for (const enemy of raid.enemies) {
      const group = this.guards.get(enemy.id)!
      group.visible = enemy.hp > 0
      group.position.set(enemy.x, 0, enemy.z)
      group.rotation.y = enemy.yaw
      const drop = this.drops.get(enemy.id)!
      drop.position.set(enemy.x, 0, enemy.z)
      drop.visible = enemy.hp <= 0 && !!raid.crates[`guard-${enemy.id}`]?.length
    }
    for (const [id, group] of this.crates) group.children[1]!.rotation.x = raid.searched.includes(id) ? -0.35 : 0
  }

  trace(from: THREE.Vector3, to: THREE.Vector3, enemy = false) {
    const geometry = new THREE.BufferGeometry().setFromPoints([from, to])
    const mesh = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: enemy ? 0xff986b : 0xffe2a7, transparent: true, opacity: 0.8 }))
    this.scene.add(mesh); this.traces.push({ mesh, life: 0.08 })
  }

  render(dt: number, time: number) {
    for (const rotor of this.windmills) rotor.rotation.z += dt * 0.18
    for (const ring of this.exitLights) ring.scale.setScalar(1 + Math.sin(time * 2) * 0.04)
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const trace = this.traces[i]!
      trace.life -= dt
      if (trace.life <= 0) {
        this.scene.remove(trace.mesh); trace.mesh.geometry.dispose(); (trace.mesh.material as THREE.Material).dispose(); this.traces.splice(i, 1)
      }
    }
    this.renderer.render(this.scene, this.camera)
  }

  preview(time: number) {
    this.weapon.visible = false
    this.camera.fov = 58; this.camera.updateProjectionMatrix()
    this.camera.position.set(50 + Math.sin(time * 0.04) * 4, 30, 55)
    this.camera.lookAt(-3, 0, -3)
  }

  resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix()
  }

  dispose() {
    this.observer.disconnect()
    const materials = new Set<THREE.Material>()
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose()
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
      }
    })
    for (const material of materials) material.dispose()
    for (const texture of this.textures) texture.dispose()
    this.renderer.dispose(); this.renderer.forceContextLoss()
  }
}
