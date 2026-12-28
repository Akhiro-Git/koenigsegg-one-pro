/** Photo mode: the world stands still, the camera goes anywhere around the car, and the picture can be kept. */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three/webgpu'
import { PHONE } from './level'
import { ground } from './world'

export const LOOKS = { natural: { label: 'Natural', css: 'none' }, warm: { label: 'Warm', css: 'sepia(0.28) saturate(1.25) contrast(1.05)' }, cold: { label: 'Cool', css: 'saturate(0.85) hue-rotate(-8deg) contrast(1.08) brightness(1.02)' }, film: { label: 'Film', css: 'contrast(1.18) saturate(0.82) sepia(0.12)' }, mono: { label: 'Black and white', css: 'grayscale(1) contrast(1.18)' } } as const
type Filter = keyof typeof LOOKS

/** Where the camera is: around a point near the car, how far, how much it leans and how long the lens is. */
export const shot = { on: false, az: 0, el: 0.16, far: 6.4, lens: 40, lean: 0, x: 0, y: 0, z: 0, held: new Set<string>() }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), UP = new THREE.Vector3(0, 1, 0), REACH = 26
/** Begins where the driving camera was, so that nothing jumps. */
export function openShot(cam: THREE.PerspectiveCamera, car: THREE.Object3D) {
  const at = car.position, dx = cam.position.x - at.x, dy = cam.position.y - at.y - 0.6, dz = cam.position.z - at.z, d = Math.hypot(dx, dy, dz)
  const outside = d > 3
  Object.assign(shot, { on: true, x: at.x, y: at.y + 0.6, z: at.z, az: outside ? Math.atan2(dx, dz) : car.rotation.setFromQuaternion(car.quaternion, 'YXZ').y + 0.7, el: outside ? Math.asin(clamp(dy / d, -0.2, 0.9)) : 0.14, far: outside ? clamp(d, 3, 30) : 6.4, lens: outside ? clamp(cam.fov, 20, 75) : 42, lean: 0 })
  shot.held.clear()
}
const push = (right: number, up: number, on = 0) => { const s = Math.sin(shot.az), c = Math.cos(shot.az); shot.x += right * c - on * s; shot.z += -right * s - on * c; shot.y += up }
export function aimShot(cam: THREE.PerspectiveCamera, car: THREE.Object3D, dt: number) {
  const h = shot.held, go = 2.6 * dt * Math.max(0.6, shot.far / 6), has = (...k: string[]) => (k.some((c) => h.has(c)) ? 1 : 0)
  push((has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft')) * go, (has('KeyE') - has('KeyQ')) * go, (has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown')) * go)
  // never far from the car, and never under the ground
  const dx = shot.x - car.position.x, dz = shot.z - car.position.z, d = Math.hypot(dx, dz); if (d > REACH) { shot.x = car.position.x + (dx / d) * REACH; shot.z = car.position.z + (dz / d) * REACH }
  shot.y = clamp(shot.y, ground.height(shot.x, shot.z) + 0.05, car.position.y + 14)
  const c = Math.cos(shot.el), x = shot.x + Math.sin(shot.az) * c * shot.far, z = shot.z + Math.cos(shot.az) * c * shot.far
  cam.position.set(x, Math.max(shot.y + Math.sin(shot.el) * shot.far, ground.height(x, z) + 0.16), z)
  cam.up.copy(UP); cam.lookAt(shot.x, shot.y, shot.z); cam.rotateZ(shot.lean); cam.fov = shot.lens; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}

export function Photo({ canvas, sharp, leave }: { canvas: () => HTMLCanvasElement | null; /** Calls back right after the next picture is drawn. */ sharp: (then: () => void) => void; leave: () => void }) {
  const [look, setLook] = useState<Filter>('natural'), [said, setSaid] = useState(PHONE ? 'Drag to go around the car' : ''), [lens, setLens] = useState(Math.round(shot.lens)), [lean, setLean] = useState(0), [bare, setBare] = useState(false), [more, setMore] = useState(!PHONE), flash = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), apart = useRef(0)
  useEffect(() => { const c = canvas(); if (c) c.style.filter = LOOKS[look].css; return () => { if (c) c.style.filter = '' } }, [look, canvas])
  const save = () => sharp(() => {
    const from = canvas()
    if (!from) return
    const to = document.createElement('canvas'), g = to.getContext('2d')!
    to.width = from.width; to.height = from.height; g.filter = LOOKS[look].css; g.drawImage(from, 0, 0)
    // where a browser can't filter here, black and white is worked out by hand and the rest stays natural
    if (look === 'mono' && !('filter' in g)) { const d = (g as CanvasRenderingContext2D).getImageData(0, 0, to.width, to.height); for (let i = 0; i < d.data.length; i += 4) { const v = clamp((d.data[i] * 0.21 + d.data[i + 1] * 0.72 + d.data[i + 2] * 0.07 - 128) * 1.18 + 128, 0, 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v } (g as CanvasRenderingContext2D).putImageData(d, 0, 0) }
    flash.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' })
    to.toBlob((b) => {
      if (!b) { setSaid('The picture could not be saved.'); return }
      const n = new Date(), two = (v: number) => String(v).padStart(2, '0'), a = document.createElement('a'), url = URL.createObjectURL(b)
      a.href = url; a.download = `koenigsegg-one-pro-${n.getFullYear()}-${two(n.getMonth() + 1)}-${two(n.getDate())}-${two(n.getHours())}${two(n.getMinutes())}${two(n.getSeconds())}.jpg`
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000); setSaid('Saved to your downloads')
    }, 'image/jpeg', 0.95)
  })
  const doing = useRef({ save, leave }); doing.current = { save, leave }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches?.('input')) return
      if (/^(Key[WASDQE]|Arrow)/.test(e.code)) { shot.held.add(e.code); e.preventDefault() }
      if (e.repeat) return
      if (e.code === 'Enter' && !(e.target as HTMLElement).closest?.('button')) doing.current.save()
      if (e.code === 'KeyX') setBare((v) => !v)
      if (e.code === 'Escape' || e.code === 'KeyP') { e.stopImmediatePropagation(); doing.current.leave() }
    }, up = (e: KeyboardEvent) => shot.held.delete(e.code), clear = () => shot.held.clear()
    addEventListener('keydown', down, true); addEventListener('keyup', up, true); addEventListener('blur', clear)
    return () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); removeEventListener('blur', clear); clear() }
  }, [])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 3200); return () => clearTimeout(t) }, [said])
  const range = 'h-11 w-full cursor-pointer accent-[#111214]'
  return <div className="absolute inset-0 z-20">
    <div className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()]; apart.current = Math.hypot(a.x - b.x, a.y - b.y) } }}
      onPointerMove={(e) => {
        const f = fingers.current, was = f.get(e.pointerId); if (!was) return
        const dx = e.clientX - was.x, dy = e.clientY - was.y, k = shot.far * 0.0016 * (shot.lens / 45); was.x = e.clientX; was.y = e.clientY
        if (f.size === 2) { const [a, b] = [...f.values()], now = Math.hypot(a.x - b.x, a.y - b.y); if (apart.current && now) shot.far = clamp((shot.far * apart.current) / now, 1.6, 40); apart.current = now; push(-dx * k * 0.5, dy * k * 0.5) }
        else if (e.buttons & 6 || e.shiftKey) push(-dx * k, dy * k)
        else { shot.az -= dx * 0.0052; shot.el = clamp(shot.el + dy * 0.0042, -0.35, 1.45) }
      }}
      onPointerUp={(e) => { fingers.current.delete(e.pointerId); apart.current = 0 }} onPointerCancel={(e) => { fingers.current.delete(e.pointerId); apart.current = 0 }}
      onWheel={(e) => { shot.far = clamp(shot.far * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 1.6, 40) }} />
    <div ref={flash} className="pointer-events-none absolute inset-0 bg-white opacity-0" />
    {!bare && <div className={`absolute rounded-lg bg-white ${PHONE ? 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-w-[28rem] px-4 pt-2 pb-4 landscape:right-3 landscape:left-auto landscape:mx-0 landscape:w-[19rem]' : 'right-8 bottom-8 w-[23rem] p-7'}`}>
      <div className="flex items-baseline justify-between"><h2 className={`title ${PHONE ? 'text-2xl' : 'text-4xl'}`}>Photo mode</h2><button type="button" onClick={leave} className="min-h-11 cursor-pointer text-[15px] font-medium underline underline-offset-4">Back to driving</button></div>
      {more && <><p className={`mt-1 text-[15px] text-muted ${PHONE ? 'landscape:hidden' : ''}`}>{PHONE ? 'Drag to go around the car, two fingers to move and zoom.' : 'Drag to go around, scroll to zoom, right-drag or W A S D to move, Q and E for down and up.'}</p>
      <label className="mt-2 flex items-center gap-4 text-[15px]"><span className="w-10 font-medium">Lens</span><input type="range" min={12} max={80} value={92 - lens} onPointerUp={(e) => e.currentTarget.blur()} onChange={(e) => { const v = 92 - Number(e.target.value); shot.far = clamp((shot.far * Math.tan((shot.lens * Math.PI) / 360)) / Math.tan((v * Math.PI) / 360), 1.6, 40); shot.lens = v; setLens(v) }} className={range} /></label>
      <label className="flex items-center gap-4 text-[15px]"><span className="w-10 font-medium">Tilt</span><input type="range" min={-30} max={30} value={lean} onPointerUp={(e) => e.currentTarget.blur()} onChange={(e) => { const v = Number(e.target.value), n = Math.abs(v) < 2 ? 0 : v; shot.lean = (n * Math.PI) / 180; setLean(n) }} className={range} /></label>
      <div className="mt-1 flex flex-wrap gap-2">{(Object.keys(LOOKS) as Filter[]).map((k) => <button key={k} type="button" aria-pressed={k === look} onClick={() => setLook(k)} className="min-h-11 cursor-pointer rounded-md px-3 text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.22)] aria-pressed:bg-ink aria-pressed:text-white">{LOOKS[k].label}</button>)}</div></>}
      <div className={`flex gap-2 ${more ? 'mt-4' : 'mt-1'}`}>{PHONE && <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="min-h-[52px] flex-1 cursor-pointer rounded text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.22)]">{more ? 'Less' : 'Lens and look'}</button>}<button type="button" onClick={save} className="btn flex-1 px-2!">Save photo</button></div>
      <p role="status" className={PHONE ? (said ? 'mt-2 text-center text-[15px] text-muted' : 'sr-only') : 'mt-2 min-h-6 text-center text-[15px] text-muted'}>{said || (PHONE ? '' : 'Enter saves too. X hides this panel.')}</p>
    </div>}
  </div>
}
