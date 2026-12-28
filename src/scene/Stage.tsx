import { useProgress } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { HalfFloatType, WebGLRenderTarget } from 'three'
import { Model } from '../car/Model'
import type { Spec } from '../car/options'
import { Director } from '../story/Director'
import { Lamps } from '../story/Lamps'
import { Engine } from '../story/Engine'
import { Streaks } from '../story/Streaks'
import { Smoke } from '../story/Smoke'
import { Studio } from './Studio'

const StandIn = lazy(() => import('../car/Car').then((m) => ({ default: m.Car })))

/** If the car file is missing or does not load, fall back to the car modelled in code. */
class CarOr extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Loaded({ onProgress }: { onProgress: (n: number) => void }) {
  const { progress } = useProgress()
  useEffect(() => onProgress(progress), [progress, onProgress])
  return null
}
/** Lets the graphics card prepare every material in the background, so the page does not freeze on the first picture. */
function Ready({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), camera = useThree((s) => s.camera)
  useEffect(() => {
    let on = true
    const like = new WebGLRenderTarget(1, 1, { type: HalfFloatType }) // the effects draw into one of these, which changes the shaders
    const done = () => { if (on) onReady() }
    gl.setRenderTarget(like)
    const compiled = gl.compileAsync(scene, camera)
    gl.setRenderTarget(null)
    compiled.then(done, done).finally(() => like.dispose())
    return () => { on = false }
  }, [gl, scene, camera, onReady])
  return null
}

export function Stage({ spec, calm, onProgress, onReady }: { spec: Spec; calm: boolean; onProgress: (n: number) => void; onReady: () => void }) {
  const mobile = matchMedia('(max-width: 767px), (pointer: coarse)').matches
  const [warm, setWarm] = useState(false), [drawn, setDrawn] = useState(false)
  const start = useCallback(() => { setWarm(true); onReady() }, [onReady])
  useEffect(() => {
    if (!warm) return
    let timer = 0
    // two frames on, the first picture is there: fade it in over the still, then let the still go
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      setDrawn(true)
      timer = window.setTimeout(() => document.getElementById('poster')?.remove(), 500)
    }))
    return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [warm])
  return (
    <>
      <Loaded onProgress={onProgress} />
      <Canvas frameloop={warm ? 'demand' : 'never'} style={{ opacity: drawn ? 1 : 0, transition: 'opacity 0.35s' }} flat dpr={[1, 1.5]} camera={{ fov: 20, near: 0.1, far: 90 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <Suspense fallback={null}>
          <CarOr fallback={<StandIn spec={spec} />}>
            <Model />
            <Engine />
            <Lamps />
            <Smoke calm={calm} mobile={mobile} />
          </CarOr>
          <Studio mobile={mobile} />
          <Streaks calm={calm} />
          <Director calm={calm} spec={spec} />
          <Ready onReady={start} />
        </Suspense>
        <EffectComposer multisampling={mobile ? 2 : 4}>
          <Bloom mipmapBlur intensity={0.6} luminanceThreshold={1.7} luminanceSmoothing={0.3} radius={0.62} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      </Canvas>
    </>
  )
}
