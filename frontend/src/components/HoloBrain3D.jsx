import { useEffect, useRef } from 'react'
import * as THREE from 'three'

/**
 * Interactive 3D holographic human brain rendered with Three.js:
 * - Two folded cerebral hemispheres with gyri/sulci wave modulation
 * - Cerebellum & brainstem point clouds
 * - Glowing neural connection filaments
 * - Ambient floating synaptic particles
 * - Pointer parallax + gentle continuous rotation
 */
export default function HoloBrain3D({ className = '', intensity = 1 }) {
  const containerRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let width = container.clientWidth || 640
    let height = container.clientHeight || 520

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100)
    camera.position.set(0, 0.15, 6.2)

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    const root = new THREE.Group()
    scene.add(root)

    // Helper: deterministic pseudo-random
    let seed = 42
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    const brainPositions = []
    const brainColors = []
    const cBlue = new THREE.Color('#0ea5e9')
    const cCyan = new THREE.Color('#22d3ee')
    const cDeep = new THREE.Color('#1d4ed8')
    const cIce = new THREE.Color('#bae6fd')

    const surfaceNodes = []

    // Build two sculpted cerebral hemispheres
    for (const side of [-1, 1]) {
      const count = 2100
      for (let i = 0; i < count; i++) {
        const u = rand() * Math.PI * 2
        const v = Math.acos(2 * rand() - 1)
        const sinV = Math.sin(v)
        const cosV = Math.cos(v)

        // Base ellipsoid with anatomical frontal/occipital elongation
        let x = Math.cos(u) * sinV * 0.92
        let y = cosV * 1.12
        let z = Math.sin(u) * sinV * 1.72

        // Flatten medial wall facing longitudinal fissure
        const inward = side * x < 0 ? 0.28 : 1.0
        x = x * inward + side * 0.56

        // Subtle temporal lobe bulge lower-lateral
        if (y < 0.05 && Math.abs(z) < 0.9) {
          x += side * 0.14 * Math.exp(-z * z * 2.5)
          y -= 0.12 * Math.exp(-z * z * 3.0)
        }
        // Taper base slightly
        if (y < -0.55) {
          z *= 0.86
          x *= 0.88
        }

        // Cortical gyri / sulci folding ripples
        const fold =
          0.075 * Math.sin(x * 7.5 + y * 5.2) * Math.cos(z * 6.8) +
          0.045 * Math.cos(y * 10.5 - z * 7.2) +
          0.025 * Math.sin(x * 13.0 + z * 11.0)
        const rScale = 1 + fold
        x *= rScale
        y *= rScale
        z *= rScale

        brainPositions.push(x, y, z)

        const mix = (y + 1.2) / 2.4
        const col = new THREE.Color().lerpColors(cDeep, cCyan, Math.min(1, Math.max(0, mix)))
        if (rand() > 0.86) col.lerp(cIce, 0.75)
        else if (rand() > 0.5) col.lerp(cBlue, 0.5)
        brainColors.push(col.r, col.g, col.b)

        if (i % 15 === 0) surfaceNodes.push(new THREE.Vector3(x, y, z))
      }
    }

    // Cerebellum (posterior inferior)
    for (let i = 0; i < 650; i++) {
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      let x = Math.cos(u) * Math.sin(v) * 0.86
      let y = Math.cos(v) * 0.42 - 0.98
      let z = Math.sin(u) * Math.sin(v) * 0.58 - 1.05
      const ridge = 1 + 0.05 * Math.sin(y * 32)
      brainPositions.push(x * ridge, y, z * ridge)
      const col = new THREE.Color().lerpColors(cBlue, cCyan, rand() * 0.7)
      brainColors.push(col.r, col.g, col.b)
    }

    // Brainstem
    for (let i = 0; i < 280; i++) {
      const t = rand()
      const angle = rand() * Math.PI * 2
      const radius = 0.22 * (1 - t * 0.35)
      const x = Math.cos(angle) * radius
      const y = -0.82 - t * 1.15
      const z = -0.35 - t * 0.18 + Math.sin(angle) * radius
      brainPositions.push(x, y, z)
      brainColors.push(cCyan.r * 0.85, cCyan.g, cIce.b)
    }

    const brainGeo = new THREE.BufferGeometry()
    brainGeo.setAttribute('position', new THREE.Float32BufferAttribute(brainPositions, 3))
    brainGeo.setAttribute('color', new THREE.Float32BufferAttribute(brainColors, 3))

    const brainMat = new THREE.PointsMaterial({
      size: 0.036 * intensity,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const brainPoints = new THREE.Points(brainGeo, brainMat)
    root.add(brainPoints)

    // Neural connection filaments across nearby nodes
    const linePos = []
    for (let i = 0; i < surfaceNodes.length; i++) {
      const a = surfaceNodes[i]
      let links = 0
      for (let j = i + 1; j < surfaceNodes.length && links < 3; j++) {
        const b = surfaceNodes[j]
        const dist = a.distanceTo(b)
        if (dist > 0.22 && dist < 0.68) {
          linePos.push(a.x, a.y, a.z, b.x, b.y, b.z)
          links++
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3))
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    root.add(new THREE.LineSegments(lineGeo, lineMat))

    // Subtle glowing synaptic ring around brain
    const ringGeo = new THREE.RingGeometry(2.15, 2.175, 128)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI * 0.44
    ring.rotation.y = 0.2
    root.add(ring)

    // Ambient floating dust particles
    const dustPos = []
    for (let i = 0; i < 420; i++) {
      dustPos.push((rand() - 0.5) * 9, (rand() - 0.5) * 6, (rand() - 0.5) * 5)
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3))
    const dustMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.02,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const dust = new THREE.Points(dustGeo, dustMat)
    scene.add(dust)

    // Pointer parallax & drag
    let targetX = 0.22
    let targetY = -0.68
    let autoSpin = true
    let dragging = false
    let lastX = 0
    let lastY = 0

    const onPointerDown = (e) => {
      dragging = true
      autoSpin = false
      lastX = e.clientX
      lastY = e.clientY
    }
    const onPointerMove = (e) => {
      if (dragging) {
        targetY += (e.clientX - lastX) * 0.008
        targetX = Math.max(-1.0, Math.min(1.0, targetX + (e.clientY - lastY) * 0.006))
        lastX = e.clientX
        lastY = e.clientY
      }
    }
    const onPointerUp = () => {
      dragging = false
      setTimeout(() => {
        autoSpin = true
      }, 2200)
    }

    const dom = renderer.domElement
    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      if (!container) return
      width = container.clientWidth || 640
      height = container.clientHeight || 520
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    }
    window.addEventListener('resize', onResize)

    let rafId = 0
    const clock = new THREE.Clock()
    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      if (autoSpin) {
        targetY += 0.0032
      }
      root.rotation.y += (targetY - root.rotation.y) * 0.06
      root.rotation.x += (targetX - root.rotation.x) * 0.06
      root.position.y = Math.sin(t * 0.8) * 0.08
      ring.rotation.z = t * 0.14
      dust.rotation.y = t * 0.015
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('pointerdown', onPointerDown)
      brainGeo.dispose()
      brainMat.dispose()
      lineGeo.dispose()
      lineMat.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      dustGeo.dispose()
      dustMat.dispose()
      renderer.dispose()
      if (container.contains(dom)) container.removeChild(dom)
    }
  }, [intensity])

  return <div ref={containerRef} className={`w-full h-full cursor-grab active:cursor-grabbing ${className}`} />
}
