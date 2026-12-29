/** Which picture this machine gets: chosen by hand, or found out on the first start by asking the graphics card how fast it is. */
const q = new URLSearchParams(location.search)
/** `?phone` and `?computer` choose one by hand. */
export const PHONE = q.has('phone') || (!q.has('computer') && matchMedia('(pointer: coarse)').matches)
const FAILED = 'simulator-webgl', failed = () => { try { return sessionStorage.getItem(FAILED) === '1' } catch { return false } }, gpu = async () => { try { const a = (await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })) ?? null; return a && drawnBySums(a) ? null : a } catch { return null } }
/** Whether the "graphics card" is the processor pretending to be one. WebGL is the lighter of the two then. */
const drawnBySums = (a: GPUAdapter) => !!(a.info as { isFallbackAdapter?: boolean }).isFallbackAdapter || a.info.architecture === 'swiftshader'
/** Many phones have a new browser and still no WebGPU, because the browser doesn't trust the driver of their graphics chip. They, and older computers, get the simpler shapes drawn with WebGL 2. `?webgl` tries that out. */
export const GL = q.has('webgl') || failed() || !(await gpu())
/** No graphics chip is at work, because there is none or because the browser was told not to use it. */
export const SLOW = GL && (() => { try { const gl = document.createElement('canvas').getContext('webgl2'), more = gl?.getExtension('WEBGL_debug_renderer_info'); if (!gl) return false; const name = String(gl.getParameter(more?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) } catch { return false } })()
/** WebGPU was offered but did not start: from now on this tab uses WebGL. */
export const giveUpGpu = () => { try { sessionStorage.setItem(FAILED, '1') } catch { return false } location.reload(); return true }
export type Level = 'high' | 'medium' | 'low'
const KEY = PHONE ? 'phone-graphics' : 'hyper-graphics', known = (v: string | null | undefined): v is Level => v === 'high' || v === 'medium' || v === 'low'
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
export const keepLevel = (l: Level, hand: boolean) => { try { localStorage.setItem(KEY, hand ? `${l} hand` : l) } catch { /* then it is found out again next time */ } }

// ---- below Low, for the weakest machines: 0 nothing, 1 fewer points to work out, 2 a coarser picture altogether
const THIN = 'simulator-thrift'
export const thrift = { now: SLOW ? 2 : Number(read(THIN)) || 0, keep(n: number) { thrift.now = n; try { if (n) localStorage.setItem(THIN, String(n)); else localStorage.removeItem(THIN) } catch { /* then it is found out again next time */ } } }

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
    const { vendor, architecture } = adapter.info, room = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, cores = navigator.hardwareConcurrency || 8
    const speed = await power(adapter), points = (screen.width * screen.height * Math.min(1.5, devicePixelRatio) ** 2) / 1e6, share = speed / points
    Object.assign(window, { power: { speed, points, share, vendor, architecture } })
    if (share < 300) thrift.keep(1)
    // what is built into Intel's processors has little memory speed, whatever its sums say, and 4 GB of memory are too few for the large pictures
    if (room <= 4 || (vendor === 'intel' && !architecture.endsWith('hpg'))) return 'low'
    return share > 1500 && cores > 4 ? 'high' : share > (vendor === 'apple' ? 550 : 700) ? 'medium' : 'low'
  } catch { return 'medium' }
}

let had = read(KEY)?.split(' ')
const before = PHONE ? null : read('hyper-sharpness'), asked = q.get('graphics')
const UNFINISHED = 'computer-loading'
/** A computer that runs out of memory closes the page without a word. The note that loading had begun is then still there, and the next start is a light one. */
export const loading = (on: boolean) => { if (!PHONE) try { if (on) sessionStorage.setItem(UNFINISHED, '1'); else sessionStorage.removeItem(UNFINISHED) } catch { /* then nothing is noticed */ } }
const broke = (() => { try { return !PHONE && sessionStorage.getItem(UNFINISHED) === '1' } catch { return false } })()
if (broke && !known(asked) && had?.[0] !== 'low') { keepLevel('low', false); had = ['low'] }
/** Chosen by the person, so nothing changes it but the person. */
export const BY_HAND = known(asked) || (known(had?.[0]) && had?.[1] === 'hand') || (!had && known(before) && before !== 'high')
export const LEVEL: Level = known(asked) ? asked : known(had?.[0]) ? (had![0] as Level) : known(before) ? before : PHONE ? 'medium' : await tryOut()
if (!known(asked) && !had) keepLevel(LEVEL, BY_HAND)
/** Phones, and computers on Low, load smaller pictures and simpler shapes. */
export const LIGHT = PHONE || GL || LEVEL === 'low'
