import { CUES, engineSound } from './engineSound'
import { roadSound } from './roadSound'
import { repeat, sample } from './samples'

const AIR = 24 // how long one turn of the blown air lasts, in seconds

/** Everything the site can play. Sound is on from the start, but browsers keep a page silent until the visitor's first click or key press. */
class Sound {
  private ctx?: AudioContext
  private out?: GainNode
  private motor?: ReturnType<typeof engineSound>
  private scenery?: ReturnType<typeof roadSound>
  private on = false
  private began = 0
  private cue?: (typeof CUES)[number] // the moment of the story now playing
  private air?: GainNode
  // what the story last asked for, so that sound turned on halfway starts in the right place
  private now = { p: 0, idle: 0, gust: 0, road: [0, 0, 0] }

  private build() {
    const ctx = new AudioContext()
    const out = new GainNode(ctx, { gain: 0 })
    out.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4, attack: 0.002 })).connect(ctx.destination)
    // the wind tunnel: real air, softly blown over the car in slow puffs
    const air = new GainNode(ctx, { gain: 0 })
    air.connect(out)
    sample(ctx, 'air').then((b) => repeat(ctx, b, AIR, air), (e) => console.error(e))
    Object.assign(this, { ctx, out, air, motor: engineSound(ctx, out), scenery: roadSound(ctx, out, true) })
    const { idle, gust, road } = this.now
    Object.assign(this.now, { gust: 0, road: [0, 0, 0] })
    this.wind(gust)
    this.road(road[0], road[1], road[2])
    this.motor!.idle(idle)
    this.motor!.ready.then(() => { if (idle > 0) this.motor!.play('start') }, () => {}) // the answer to switching the sound on
  }

  /** Whether it has been heard yet. The click that lets the sound begin does not count. */
  get playing() { return this.ctx?.state === 'running' && performance.now() - this.began > 600 }

  async toggle(on: boolean) {
    this.on = on
    if (on && !this.ctx) this.build()
    if (!this.ctx || !this.out) return
    if (on) {
      const held = this.ctx.state !== 'running'
      await this.ctx.resume() // waits for that first click, where the browser asks for one
      if (!this.on) return
      if (held) {
        this.began = performance.now()
        this.motor!.idle(this.now.idle)
      }
    }
    this.out.gain.cancelScheduledValues(this.ctx.currentTime)
    this.out.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, on ? 0.5 : 0.15)
  }

  /** Falls silent while the visitor is in another tab. */
  rest(hidden: boolean) {
    if (hidden) this.ctx?.suspend()
    else if (this.on) this.ctx?.resume()
  }

  /** Follows the story: sets off the engine's moments on the way forward, and fades them when the visitor has moved on. */
  follow(p: number, idle: number) {
    const was = this.now.p
    this.now.p = p
    this.now.idle = idle
    const motor = this.motor
    if (!motor || this.ctx!.state !== 'running') return
    motor.idle(idle)
    // a longer jump, by the menu, does not set off everything on the way
    const cue = CUES.find((c) => p >= c.at && was < c.at && p < c.until && p - was < 1.5)
    if (cue) {
      this.cue = cue
      motor.play(cue.clip)
    } else if (this.cue && (p < this.cue.at - 0.12 || p > this.cue.until)) {
      this.cue = undefined
      motor.stop()
    }
  }

  /** Wind over the car: 0 is still air, 1 is the tunnel at full speed. */
  wind(v: number) {
    const was = this.now.gust
    if (v === was || (Math.abs(v - was) < 0.01 && v > 0)) return
    this.now.gust = v
    if (!this.ctx) return
    this.air!.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.6)
  }

  /** Out on the road: how much of the day and night there is, and how loud the tyres are, each from 0 to 1. */
  road(day: number, night: number, tyres: number) {
    const next = [day, night, tyres]
    if (next.every((v, i) => Math.abs(v - this.now.road[i]) < 0.005)) return
    this.now.road = next
    if (!this.ctx) return
    this.scenery!.set(day, night, tyres)
  }

  /** Revs the engine hard, crackles and all, and lets it settle back to idle. */
  pulse() {
    this.cue = undefined
    this.motor?.rev()
  }
}
export const sound = new Sound()
