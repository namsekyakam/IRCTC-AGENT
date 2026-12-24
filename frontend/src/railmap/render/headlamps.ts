import * as T from 'three'
import type { Vec } from './solid'

// A soft, directional pool on the actual rail and ground geometry. Keep
// the calculation in world metres so the light stays on the leading cab
// as the consist rounds bends and the camera changes.
export function headlights() {
  const origin = new T.Vector3(),
    axis = new T.Vector3()
  const touched = new WeakSet<T.Material>()
  function illuminate(root: T.Object3D) {
    root.traverse((part) => {
      if (!(part instanceof T.Mesh) || part instanceof T.InstancedMesh) return
      const mat = part.material
      if (!(mat instanceof T.MeshBasicMaterial) || !mat.vertexColors || touched.has(mat)) return
      touched.add(mat)
      const setup = mat.onBeforeCompile
      const key = mat.customProgramCacheKey()
      mat.customProgramCacheKey = () => key + ':night-headlamps'
      mat.onBeforeCompile = (shader, renderer) => {
        setup.call(mat, shader, renderer)
        shader.uniforms.cabOrigin = { value: origin }
        shader.uniforms.cabAxis = { value: axis }
        shader.vertexShader =
          'varying vec3 lampPoint;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n lampPoint=(modelMatrix*vec4(transformed,1.)).xyz;',
          )
        shader.fragmentShader =
          'uniform vec3 cabOrigin; uniform vec3 cabAxis; varying vec3 lampPoint;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          vec3 rel=lampPoint-cabOrigin;
          float rangeAhead=dot(rel,cabAxis);
          if (rangeAhead>0. && rangeAhead<89.) {
            float across=dot(rel.xy,vec2(cabAxis.y,-cabAxis.x));
            float halfBeam=1.49+.182*rangeAhead;
            float height=rel.z-rangeAhead*cabAxis.z+.12*rangeAhead-2.15;
            float falloff=(across*across+height*height)/(halfBeam*halfBeam);
            float amount=exp(-2.4*falloff)*smoothstep(0.,5.,rangeAhead)*(1.-smoothstep(12.,89.,rangeAhead));
            outgoingLight+=amount*(vec3(.105,.077,.028)+diffuseColor.rgb*vec3(1.18,.79,.36));
          }
          #include <opaque_fragment>`,
          )
      }
    })
  }
  function follow(at: Vec, direction: Vec, offset: number) {
    axis.set(...direction)
    origin.set(...at).addScaledVector(axis, offset)
  }
  return { illuminate, follow }
}

// Soft halos are visible only from in front. The cab itself hides them
// at oblique angles, as it does the small emissive bulbs in the mesh.
export function lampGlow(car: T.Mesh, lights: [x: number, y: number, z: number, size: number][]) {
  const circle = document.createElement('canvas')
  circle.width = circle.height = 96
  const ctx = circle.getContext('2d')
  if (!ctx) return
  const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  glow.addColorStop(0, '#fffcec')
  glow.addColorStop(0.09, '#fff6cded')
  glow.addColorStop(0.22, '#ffc47663')
  glow.addColorStop(0.58, '#ffb03519')
  glow.addColorStop(1, '#ff992000')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 96, 96)
  const map = new T.CanvasTexture(circle)
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const plane = new T.PlaneGeometry(1, 1)
  for (const [x, y, z, size] of lights) {
    const flare = new T.Mesh(plane, material)
    flare.position.set(x, y, z)
    flare.rotation.x = -Math.PI / 2
    flare.scale.setScalar(size)
    car.add(flare)
  }
}
