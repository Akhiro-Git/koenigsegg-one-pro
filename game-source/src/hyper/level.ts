/** Which picture this machine gets: chosen by hand, or found out on the first start by asking the graphics card how fast it is. */
const q = new URLSearchParams(location.search)
/** `?phone` and `?computer` choose one by hand. */
export const PHONE = q.has('phone') || (!q.has('computer') && matchMedia('(pointer: coarse)').matches)
const FAILED = 'simulator-webgl', failed = () => { try { return sessionStorage.getItem(FAILED) === '1' } catch { return false } }, gpu = async () => { try { return (await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })) ?? null } catch { return null } }
/** Many phones have a new browser and still no WebGPU, because the browser doesn't trust the driver of their graphics chip. They, and older computers, get the simpler shapes drawn with WebGL 2. `?webgl` tries that out. */
export const GL = q.has('webgl') || failed() || !(await gpu())
/** WebGPU was offered but did not start: from now on this tab uses WebGL. */
export const giveUpGpu = () => { try { sessionStorage.setItem(FAILED, '1') } catch { return false } location.reload(); return true }
export type Level = 'high' | 'medium' | 'low'
const KEY = PHONE ? 'phone-graphics' : 'hyper-graphics', known = (v: string | null | undefined): v is Level => v === 'high' || v === 'medium' || v === 'low'
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
export const keepLevel = (l: Level, hand: boolean) => { try { localStorage.setItem(KEY, hand ? `${l} hand` : l) } catch { /* then it is found out again next time */ } }

/** Billions of sums a second, tried out for about a tenth of a second. */
async function power(adapter: GPUAdapter) {
  const device = await adapter.requestDevice()
  try {
    const buffer = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE })
    const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: `
      @group(0) @binding(0) var<storage, read_write> o: vec4f;
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) i: vec3u) {
        var a = vec4f(vec3f(i), 1.0) * 0.001; var b = a.yzwx + 0.1; var c = a.zwxy + 0.2; var d = a.wxyz + 0.3;
        for (var k = 0u; k < 128u; k++) { a = fma(a, b, c); b = fma(b, c, d); c = fma(c, d, a); d = fma(d, a, b); a = fract(a); c = fract(c); }
        if (dot(a + b + c + d, vec4f(1.0)) == 0.12345) { o = a; }
      }` }), entryPoint: 'main' } })
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }), begun = performance.now()
    let best = 0
    // the card wakes up while it works, so the fastest of a few tries counts
    for (let rows = 4, tries = 0; tries < 14 && performance.now() - begun < 220; tries++) {
      const code = device.createCommandEncoder(), pass = code.beginComputePass()
      pass.setPipeline(pipeline); pass.setBindGroup(0, group); pass.dispatchWorkgroups(256, rows); pass.end()
      const t = performance.now()
      device.queue.submit([code.finish()]); await device.queue.onSubmittedWorkDone()
      const ms = performance.now() - t
      if (ms > 4) best = Math.max(best, (256 * rows * 64 * 128 * 40) / ms / 1e6)
      if (ms < 14) rows = Math.min(8192, rows * (ms < 5 ? 4 : 2))
    }
    return best
  } finally { device.destroy() }
}
async function tryOut(): Promise<Level> {
  try {
    const adapter = GL ? null : await gpu()
    if (!adapter) return 'low'
    const { vendor, architecture } = adapter.info, plain = (adapter.info as { isFallbackAdapter?: boolean }).isFallbackAdapter || architecture === 'swiftshader'
    // what is built into Intel's processors has little memory speed, whatever its sums say
    if (plain || (vendor === 'intel' && !architecture.endsWith('hpg'))) return 'low'
    const speed = await power(adapter), points = (screen.width * screen.height * Math.min(1.5, devicePixelRatio) ** 2) / 1e6, share = speed / points
    Object.assign(window, { power: { speed, points, share, vendor, architecture } })
    return share > 1500 ? 'high' : share > (vendor === 'apple' ? 550 : 700) ? 'medium' : 'low'
  } catch { return 'medium' }
}

const had = read(KEY)?.split(' '), before = PHONE ? null : read('hyper-sharpness'), asked = q.get('graphics')
/** Chosen by the person, so nothing changes it but the person. */
export const BY_HAND = known(asked) || (known(had?.[0]) && had?.[1] === 'hand') || (!had && known(before) && before !== 'high')
export const LEVEL: Level = known(asked) ? asked : known(had?.[0]) ? (had![0] as Level) : known(before) ? before : PHONE ? 'medium' : await tryOut()
if (!known(asked) && !had) keepLevel(LEVEL, BY_HAND)
/** Phones, and computers on Low, load smaller pictures and simpler shapes. */
export const LIGHT = PHONE || GL || LEVEL === 'low'
