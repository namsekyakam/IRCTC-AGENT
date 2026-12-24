import * as T from 'three'
import { library, type Asset } from './props'
import { Solid, type Vec } from './solid'

type Placement = { p: Vec; yaw: number; size: number; shade: number }
export class Props {
  entries = new Map<Asset, Placement[]>()
  readonly night: boolean
  constructor(night: boolean) {
    this.night = night
  }
  add(id: Asset, p: Vec, yaw = 0, size = 1, shade = 1) {
    let points = this.entries.get(id)
    if (!points) this.entries.set(id, (points = []))
    points.push({ p, yaw, size, shade })
  }
  // Individual moving objects can use copies of the same geometry.
  single(id: Asset) {
    const s = new Solid(this.night)
    library[id](s)
    return s.mesh()
  }
  build() {
    const group = new T.Group(),
      transform = new T.Object3D(),
      color = new T.Color()
    for (const [id, copies] of this.entries) {
      const mesh = this.single(id)
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, copies.length)
      batch.name = id
      if (id === 'shelter' || id === 'footway') batch.userData.cutaway = true
      for (let i = 0; i < copies.length; i++) {
        const { p, yaw, size, shade } = copies[i]
        transform.position.set(...p)
        transform.rotation.z = yaw
        transform.scale.setScalar(size)
        transform.updateMatrix()
        batch.setMatrixAt(i, transform.matrix)
        batch.setColorAt(i, color.setRGB(shade, shade, shade))
      }
      batch.computeBoundingSphere()
      // Small details do not need to be rendered a second time in the sea.
      if (id !== 'lighthouse' && id !== 'tank') batch.layers.set(1)
      group.add(batch)
    }
    return group
  }
}
