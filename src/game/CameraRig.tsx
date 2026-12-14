import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { CLAW, RENDER, TIMING } from '../config/gameConfig'
import { useGameStore } from '../store/gameStore'
import { refs } from '../store/refs'
import { prefersReducedMotion } from '../utils/capabilities'
import { toyRegistry } from './Toys'

const HALF_PI = Math.PI / 2

function normalizeAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

/** Small camera shake when the toy slips (380ms decay) */
function applyShake(cam: THREE.Camera) {
  if (refs.shakeAt <= 0 || prefersReducedMotion()) return
  const e = performance.now() - refs.shakeAt
  if (e >= 380) return
  const a = 0.05 * (1 - e / 380)
  cam.position.x += Math.sin(e * 0.11) * a
  cam.position.y += Math.sin(e * 0.147 + 1.7) * a * 0.7
}

type CineMode = 'none' | 'carry'

/**
 * Orbit camera: limited rotate/zoom + four-way snap (FR-301~303),
 * Zoom into the playfield while aiming, then follow the prize.
 */
export function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const { gl, camera } = useThree()
  const tap = useRef(false)
  useEffect(() => {
    const el = gl.domElement
    let start: PointerEvent | undefined
    const down = (e: PointerEvent) => {
      tap.current = false
      start = e.isPrimary && e.button === 0 ? e : undefined
    }
    const up = (e: PointerEvent) => {
      const st = useGameStore.getState()
      if (!start || start.pointerId !== e.pointerId || st.photoMode || st.overlay !== 'none' ||
          (st.status !== 'READY' && st.status !== 'MOVING') || !st.settings.aimAssist ||
          Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>7) return
      const box = el.getBoundingClientRect()
      let best = Math.max(24, box.height*.052)
      for (const toy of st.toys) {
        if (toy.status !== 'inBox') continue
        const p = toyRegistry.get(toy.id)?.translation()
        if (!p) continue
        const screen = new THREE.Vector3(p.x,p.y+.045,p.z).project(camera)
        const d = Math.hypot(box.left+(screen.x+1)*box.width/2-e.clientX,
          box.top+(1-screen.y)*box.height/2-e.clientY)
        if (d >= best) continue
        best = d
        tap.current = true
        refs.dropOnArrival = false
        refs.destination = {
          x: THREE.MathUtils.clamp(p.x,...CLAW.boundsX),
          z: THREE.MathUtils.clamp(p.z,...CLAW.boundsZ),
        }
      }
    }
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('pointerup', up, true)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('pointerup', up, true)
    }
  }, [gl, camera])
  const { width, height } = useThree(s => s.size)
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const distance = width < 761 && height > width ? 10 : 7.55
    c.object.position.sub(c.target).setLength(distance).add(c.target)
    c.update()
  }, [width, height])
  const snap = useRef<{ active: boolean; from: number; to: number; start: number } | null>(null)
  const viewAnim = useRef<{ active: boolean; from: THREE.Vector3; to: THREE.Vector3; start: number } | null>(null)
  const cine = useRef<{
    mode: CineMode
    saved: { pos: THREE.Vector3; target: THREE.Vector3 } | null
    returning: boolean
  }>({ mode: 'none', saved: null, returning: false })
  const tmpPos = useRef(new THREE.Vector3())
  const tmpTgt = useRef(new THREE.Vector3())

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const onEnd = () => {
      if (tap.current) {
        tap.current = false
        return
      }
      if (snap.current?.active) return // Ignore during snap animation (FR-303)
      if (cine.current.mode !== 'none' || cine.current.returning) return
      const az = c.getAzimuthalAngle()
      const target = Math.round(az / HALF_PI) * HALF_PI
      const dur = prefersReducedMotion() ? 0 : TIMING.cameraSnapDuration
      snap.current = { active: true, from: az, to: target, start: performance.now() + (dur === 0 ? -1 : 0) }
      const st = useGameStore.getState()
      if (st.status === 'READY' || st.status === 'MOVING') st.setStatus('CAMERA_SNAP')
    }
    c.addEventListener('end', onEnd)
    return () => c.removeEventListener('end', onEnd)
  }, [])

  useFrame((state, delta) => {
    const c = controls.current
    if (!c) return
    refs.cameraAzimuth = c.getAzimuthalAngle()
    const cam = state.camera

    // — Cinematic director —
    const store = useGameStore.getState()
    let want: CineMode = 'none'
    const auto = !prefersReducedMotion() && store.settings.autoCamera && !store.photoMode
    if (auto) {
      if (
        store.status === 'GRABBING' &&
        (refs.grabPhase === 'toExit' || refs.grabPhase === 'release' || refs.grabPhase === 'settle')
      ) {
        want = 'carry'
      }
    }
    const k = 1 - Math.exp(-6 * delta)
    const aiming = ['COIN','READY','MOVING','CAMERA_SNAP','PAUSED'].includes(store.status) ||
      (store.status === 'GRABBING' && refs.grabPhase !== 'return')
    const zoom = auto && aiming && want === 'none' ? Math.min(1.72,width/height*3.05) : 1
    if (Math.abs(cam.zoom-zoom) > .001) {
      cam.zoom = auto ? THREE.MathUtils.lerp(cam.zoom,zoom,k) : 1
      cam.updateProjectionMatrix()
    }

    if (want !== 'none') {
      if (cine.current.mode === 'none' && !cine.current.returning) {
        cine.current.saved = { pos: cam.position.clone(), target: c.target.clone() }
        c.enabled = false
      }
      cine.current.mode = want
      cine.current.returning = false
      // Keep the prize chute in view throughout the carry.
      tmpTgt.current.set(refs.clawPos.x*.52, .48, refs.clawPos.z*.52)
      const az = refs.snappedAzimuth
      const radius = width < height ? 4.6 : 3.35
      tmpPos.current.set(
        tmpTgt.current.x + Math.sin(az) * radius,
        tmpTgt.current.y + 1.1,
        tmpTgt.current.z + Math.cos(az) * radius,
      )
      cam.position.lerp(tmpPos.current, k)
      c.target.lerp(tmpTgt.current, k)
      cam.lookAt(c.target)
      applyShake(cam)
      return
    }

    if (cine.current.mode !== 'none') {
      cine.current.mode = 'none'
      cine.current.returning = true
    }
    if (cine.current.returning) {
      const saved = cine.current.saved
      if (!saved) {
        cine.current.returning = false
        c.enabled = true
      } else {
        cam.position.lerp(saved.pos, k)
        c.target.lerp(saved.target, k)
        cam.lookAt(c.target)
        if (cam.position.distanceTo(saved.pos) < 0.04) {
          cam.position.copy(saved.pos)
          c.target.copy(saved.target)
          cine.current.saved = null
          cine.current.returning = false
          c.enabled = true
          c.update()
        }
      }
      return
    }

    // — View preset request: front / side / top —
    if (refs.viewRequest >= 0 && cine.current.mode === 'none' && !cine.current.returning) {
      const req = refs.viewRequest
      refs.viewRequest = -1
      const target = c.target
      const dist = cam.position.distanceTo(target)
      if (req === 0) tmpPos.current.set(target.x, target.y + 0.6, target.z + dist)
      else if (req === 1) tmpPos.current.set(target.x + dist, target.y + 0.6, target.z)
      else tmpPos.current.set(target.x + 0.001, target.y + dist, target.z + 0.001)
      viewAnim.current = { active: true, from: cam.position.clone(), to: tmpPos.current.clone(), start: performance.now() }
    }
    if (viewAnim.current?.active) {
      const va = viewAnim.current
      const k = Math.min(1, (performance.now() - va.start) / 450)
      cam.position.lerpVectors(va.from, va.to, 1 - (1 - k) ** 3)
      cam.lookAt(c.target)
      c.update()
      if (k >= 1) {
        va.active = false
        refs.snappedAzimuth = normalizeAngle(c.getAzimuthalAngle())
      }
      return
    }

    // — Four-way snap —
    const s = snap.current
    if (s?.active) {
      const dur = prefersReducedMotion() ? 1 : TIMING.cameraSnapDuration
      const t = Math.min(1, (performance.now() - s.start) / dur)
      const diff = normalizeAngle(s.to - s.from)
      const az = s.from + diff * (1 - (1 - t) ** 3)
      c.minAzimuthAngle = az
      c.maxAzimuthAngle = az
      c.update()
      if (t >= 1) {
        c.minAzimuthAngle = -Infinity
        c.maxAzimuthAngle = Infinity
        s.active = false
        refs.snappedAzimuth = normalizeAngle(s.to)
        // Direction index: 0 front(+z) 1 right(+x) 2 back(-z) 3 left(-x)
        const idx = ((Math.round(s.to / HALF_PI) % 4) + 4) % 4
        const dir = ([0, 1, 2, 3] as const)[idx]
        const st = useGameStore.getState()
        st.setCameraDirection(dir)
        if (st.status === 'CAMERA_SNAP') st.setStatus('READY')
      }
    }
    applyShake(cam)
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={RENDER.cameraTarget}
      enablePan={false}
      minDistance={RENDER.cameraMinDistance}
      maxDistance={RENDER.cameraMaxDistance}
      minPolarAngle={RENDER.cameraPolar[0]}
      maxPolarAngle={RENDER.cameraPolar[1]}
      enableDamping
      dampingFactor={0.12}
    />
  )
}
