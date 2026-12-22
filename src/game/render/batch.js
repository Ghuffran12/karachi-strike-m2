import * as THREE from 'three'

/** Fixed-capacity InstancedMesh with per-instance colour; push() appends, flush() uploads. */
export class Batch {
  constructor(geo, max, mat, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = shadow
    this.mesh.count = 0
    this.n = 0; this.max = max
  }
  reset() { this.n = 0 }
  push(m, hex) {
    if (this.n >= this.max) return
    this.mesh.setMatrixAt(this.n, m)
    const a = this.mesh.instanceColor.array, o = this.n * 3
    a[o] = ((hex >> 16) & 255) / 255; a[o + 1] = ((hex >> 8) & 255) / 255; a[o + 2] = (hex & 255) / 255
    this.n++
  }
  flush() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true }
}
