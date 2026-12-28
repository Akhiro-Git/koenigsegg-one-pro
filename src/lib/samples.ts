/** Loads one recording from public/sound. */
export async function sample(ctx: BaseAudioContext, name: string) {
  const file = await fetch(`${import.meta.env.BASE_URL}sound/${name}.mp3`)
  if (!file.ok) throw new Error(`Sound missing: ${name}`)
  return ctx.decodeAudioData(await file.arrayBuffer())
}

/** Plays a buffer over and over. Each file runs a little past one turn, so the join falls inside it, clear of the padding that mp3 adds. */
export function repeat(ctx: BaseAudioContext, buffer: AudioBuffer, turn: number, to: AudioNode, offset = 0) {
  const s = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: 0.1, loopEnd: 0.1 + turn })
  s.connect(to)
  s.start(0, 0.1 + offset)
  return s
}

export function whiteNoise(ctx: BaseAudioContext, seconds: number, channels = 1) {
  const buffer = new AudioBuffer({ numberOfChannels: channels, length: ctx.sampleRate * seconds, sampleRate: ctx.sampleRate })
  for (let c = 0; c < channels; c++) {
    const d = buffer.getChannelData(c)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return buffer
}
