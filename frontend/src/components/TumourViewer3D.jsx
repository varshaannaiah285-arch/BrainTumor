import { useEffect, useRef } from 'react'
import * as THREE from 'three'

/**
 * Real 3D geometry renderer built in Three.js from actual segmented voxel/mask
 * coordinates returned by GET /api/scans/{scan_id}/geometry3d.
 */
export default function TumourViewer3D({ geometry }) {
  const containerRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || !geometry) return

    const width = container.clientWidth || 500
    const height = container.clientHeight || 360

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x020612, 1)
    container.appendChild(renderer.domElement)

    const group = new THREE.Group()
    scene.add(group)

    const tumourPts = geometry.tumour_points || []
    const brainPts = geometry.brain_points || []

    // Brain translucent shell cloud
    const brainGeo = new THREE.BufferGeometry()
    const bArr = new Float32Array(brainPts.length * 3)
    brainPts.forEach((p, i) => {
      bArr[i * 3] = p[0]
      bArr[i * 3 + 1] = p[1]
      bArr[i * 3 + 2] = p[2]
    })
    brainGeo.setAttribute('position', new THREE.BufferAttribute(bArr, 3))
    const brainMat = new THREE.PointsMaterial({
      color: 0x0ea5e9,
      size: 1.5,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    group.add(new THREE.Points(brainGeo, brainMat))

    // Segmented tumour candidate voxel cloud
    const tumourGeo = new THREE.BufferGeometry()
    const tArr = new Float32Array(tumourPts.length * 3)
    const box = new THREE.Box3()
    tumourPts.forEach((p, i) => {
      tArr[i * 3] = p[0]
      tArr[i * 3 + 1] = p[1]
      tArr[i * 3 + 2] = p[2]
      box.expandByPoint(new THREE.Vector3(p[0], p[1], p[2]))
    })
    tumourGeo.setAttribute('position', new THREE.BufferAttribute(tArr, 3))
    const tumourMat = new THREE.PointsMaterial({
      color: 0x22d3ee,
      size: geometry.is_3d_volume ? 2.6 : 2.2,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    group.add(new THREE.Points(tumourGeo, tumourMat))

    if (tumourPts.length > 0 && !box.isEmpty()) {
      const helper = new THREE.Box3Helper(box, 0xf43f5e)
      group.add(helper)
    }

    // Auto-fit camera based on brain or tumour bounds
    const fitBox = new THREE.Box3()
    if (brainPts.length > 0) {
      brainPts.forEach((p) => fitBox.expandByPoint(new THREE.Vector3(p[0], p[1], p[2])))
    } else if (!box.isEmpty()) {
      fitBox.copy(box)
    }
    const size = new THREE.Vector3()
    fitBox.getSize(size)
    const maxDim = Math.max(size.x, size.y, size.z, 20)
    camera.position.set(0, maxDim * 0.45, maxDim * 1.45)
    camera.lookAt(0, 0, 0)

    const grid = new THREE.GridHelper(maxDim * 1.6, 16, 0x0ea5e9, 0x0f2544)
    grid.position.y = -Math.max(size.y * 0.6, 10)
    scene.add(grid)

    let rotY = 0.5
    let rotX = geometry.is_3d_volume ? 0.15 : 0.72
    let dragging = false
    let lastX = 0
    let lastY = 0

    const dom = renderer.domElement
    const onDown = (e) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
    }
    const onMove = (e) => {
      if (!dragging) return
      rotY += (e.clientX - lastX) * 0.01
      rotX = Math.max(-1.4, Math.min(1.4, rotX + (e.clientY - lastY) * 0.01))
      lastX = e.clientX
      lastY = e.clientY
    }
    const onUp = () => {
      dragging = false
    }
    dom.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    let rafId = 0
    const animate = () => {
      rafId = requestAnimationFrame(animate)
      if (!dragging) rotY += 0.004
      group.rotation.y = rotY
      group.rotation.x = rotX
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(rafId)
      dom.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      brainGeo.dispose()
      brainMat.dispose()
      tumourGeo.dispose()
      tumourMat.dispose()
      renderer.dispose()
      if (container.contains(dom)) container.removeChild(dom)
    }
  }, [geometry])

  return (
    <div className="relative rounded-2xl overflow-hidden border border-cyan-500/20 bg-[#020612]">
      <div ref={containerRef} className="w-full h-[360px] cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2 text-[11px] font-mono">
        <span className="rounded-md bg-slate-950/80 border border-cyan-500/30 px-2 py-0.5 text-cyan-300">
          {geometry?.is_3d_volume ? '3D NIFTI VOXEL CLOUD' : '2D SLICE MASK PROJECTION'}
        </span>
        <span className="rounded-md bg-slate-950/80 border border-rose-500/30 px-2 py-0.5 text-rose-300">
          {(geometry?.tumour_points?.length || 0).toLocaleString()} pts
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 text-[10px] font-mono text-slate-400">
        Drag to orbit
      </div>
    </div>
  )
}
