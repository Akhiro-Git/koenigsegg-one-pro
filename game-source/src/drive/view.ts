/** The camera can be turned all the way round the car by dragging, and moved closer or further with the wheel or two fingers. */
export const view = { az: 0, el: 0, zoom: 1, held: false, idle: 9 }

export function watchView(el: HTMLElement) {
  const down = new Map<number, { x: number; y: number }>()
  let apart = 0
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  const zoom = (k: number) => { view.zoom = Math.max(0.6, Math.min(2.6, view.zoom * k)); view.idle = 0 }
  const press = (e: PointerEvent) => {
    if (e.button > 0) return
    down.set(e.pointerId, { x: e.clientX, y: e.clientY })
    el.setPointerCapture(e.pointerId)
    view.held = true
    el.style.cursor = 'grabbing'
    if (down.size === 2) apart = spread()
  }
  const move = (e: PointerEvent) => {
    const was = down.get(e.pointerId)
    if (!was) return
    const dx = e.clientX - was.x, dy = e.clientY - was.y
    was.x = e.clientX
    was.y = e.clientY
    if (down.size === 2) { const now = spread(); if (apart && now) zoom(apart / now); apart = now; return }
    view.az -= dx * 0.0065
    view.el = Math.max(-0.16, Math.min(1.35, view.el + dy * 0.005))
    view.idle = 0
  }
  const lift = (e: PointerEvent) => {
    down.delete(e.pointerId)
    view.held = down.size > 0
    if (!view.held) el.style.cursor = 'grab'
  }
  const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012)) }
  el.style.cursor = 'grab'
  el.style.touchAction = 'none'
  el.addEventListener('pointerdown', press)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', lift)
  el.addEventListener('pointercancel', lift)
  el.addEventListener('wheel', wheel, { passive: false })
  return () => {
    el.style.cursor = ''
    el.removeEventListener('pointerdown', press)
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', lift)
    el.removeEventListener('pointercancel', lift)
    el.removeEventListener('wheel', wheel)
    Object.assign(view, { az: 0, el: 0, zoom: 1, held: false, idle: 9 })
  }
}
/** Once the visitor has let go and is driving on, the camera swings back behind the car. */
export function settleView(pace: number, dt: number) {
  view.idle += dt
  if (view.held || view.idle < 2.5 || pace < 4) return
  view.az = Math.atan2(Math.sin(view.az), Math.cos(view.az))
  const k = Math.exp(-2.6 * dt)
  view.az *= k
  view.el *= k
}
