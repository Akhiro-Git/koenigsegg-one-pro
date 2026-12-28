/** The car radio: a few stations of free music, and the visitor's own songs, which never leave their device. Credits are in public/sound/radio/CREDITS.md. */
export type Song = { title: string; by?: string; src: string; long: number; id?: number }
export type Station = { name: string; songs: Song[]; own?: boolean }

const list = (file: string, songs: [string, string, number][]): Song[] => songs.map(([title, by, long], i) => ({ title, by, long, src: `./sound/radio/${file}-${i + 1}.mp3` }))
const STATIONS: Station[] = [
  { name: 'Night Wave', songs: list('wave', [['Retro Wave Style Track', 'JackyLaCracotte', 147.4], ['Spooky Synthwave', 'Seth_Makes_Sounds', 155], ['Cruising Road', 'SG80_MED1A', 69], ['80s Synthwave Vibe', 'SSS_Samples', 82.3]]) },
  { name: 'Street Beats', songs: list('beats', [['Electro Hip Hop Beat', 'Seth_Makes_Sounds', 101], ['Outside The Box', 'kontraamusic', 60], ['Soul Beat', 'Seth_Makes_Sounds', 150.8], ['Over Loaded', 'kontraamusic', 60]]) },
  { name: 'Loud Guitars', songs: list('rock', [['Rock Song 13', 'bainmack', 69], ['Rock Song 28', 'bainmack', 72], ['Willy Nilly Guitar', 'Seth_Makes_Sounds', 127], ['Punk Rock 31', 'bainmack', 60.5], ['Go Out', 'Roses1401', 94.2]]) },
  { name: 'Dance Floor', songs: list('dance', [['Hard Trance 01', 'SamuSounds79', 168.4], ['Dance Song 29', 'bainmack', 93], ['Chip Dance Tune', 'Seth_Makes_Sounds', 62], ['Hard Funky Techno', 'SamuSounds79', 94.2]]) },
  { name: 'Slow Lane', songs: list('slow', [['Chill Lofi Piano', 'ZHRØ', 255.1], ['Lofi Beat', 'Seth_Makes_Sounds', 135], ['Easy Going', 'Seth_Makes_Sounds', 188.2]]) },
]

/** The visitor's songs are kept in this browser's own storage, so they are still there next time. */
const store = <T,>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((done, fail) => {
  const open = indexedDB.open('one-pro-radio', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('songs', { autoIncrement: true })
  open.onerror = () => fail(open.error)
  open.onsuccess = () => {
    const r = work(open.result.transaction('songs', mode).objectStore('songs'))
    r.onsuccess = () => { done(r.result); open.result.close() }
    r.onerror = () => { fail(r.error); open.result.close() }
  }
})
type Kept = { name: string; file: Blob }

export type RadioState = { stations: Station[]; at: number; song?: Song; note?: string } // at is -1 when the radio is off
export function carRadio(ctx: AudioContext, tell: (s: RadioState) => void) {
  const player = new Audio(), out = new GainNode(ctx, { gain: 0 }), own: Station = { name: 'Your music', songs: [], own: true }
  player.preload = 'auto'
  new MediaElementAudioSourceNode(ctx, { mediaElement: player }).connect(out).connect(ctx.destination)
  let at = -1, n = 0, heard = true, note: string | undefined, failed = 0
  const stations = () => (own.songs.length ? [...STATIONS, own] : STATIONS)
  const now = () => stations()[at]
  const share = () => tell({ stations: stations(), at, song: now()?.songs[n], note })
  const level = () => out.gain.setTargetAtTime(at >= 0 && heard ? 0.34 : 0, ctx.currentTime, 0.12)

  const play = (from = 0) => {
    const song = now()?.songs[n]
    if (!song) { player.pause(); return }
    player.src = song.src
    if (from > 1) player.addEventListener('loadedmetadata', () => { player.currentTime = Math.min(from, Math.max(0, player.duration - 2)) }, { once: true })
    player.play().catch(() => {}) // a new choice interrupts the last one
  }
  const step = (d: number) => {
    const s = now()
    if (!s) return
    n = (n + d + s.songs.length) % s.songs.length
    play()
    share()
  }
  player.onplaying = () => { failed = 0 }
  player.onended = () => { note = undefined; step(1) }
  player.onerror = () => {
    const s = now()
    if (!s) return
    note = `This browser can't play ${s.songs[n].title}`
    if (++failed < s.songs.length) step(1)
    else share()
  }
  /** Crackle between two stations. */
  const crackle = () => {
    if (!heard) return
    const b = new AudioBuffer({ length: ctx.sampleRate * 0.35, sampleRate: ctx.sampleRate }), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI) * (Math.random() < 0.2 ? 1 : 0.35)
    const s = new AudioBufferSourceNode(ctx, { buffer: b })
    s.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1800, Q: 0.6 })).connect(new GainNode(ctx, { gain: 0.09 })).connect(ctx.destination)
    s.start()
  }
  const tune = (to: number) => {
    at = to
    note = undefined
    failed = 0
    try { localStorage.setItem('radio', now()?.name ?? 'off') } catch { /* it starts off next time */ }
    const s = now()
    if (s) crackle()
    if (!s) player.pause()
    else if (s.own) { n = 0; play() } else {
      // a station is already in the middle of its programme when you tune in
      let time = (Date.now() / 1000) % s.songs.reduce((a, b) => a + b.long, 0)
      for (n = 0; time > s.songs[n].long; n++) time -= s.songs[n].long
      play(s.songs[n].long - time < 6 ? 0 : time)
    }
    level()
    share()
  }
  const take = (kept: Kept, id: number): Song => ({ title: kept.name, src: URL.createObjectURL(kept.file), long: 0, id })
  const recall = Promise.all([store('readonly', (s) => s.getAll() as IDBRequest<Kept[]>), store('readonly', (s) => s.getAllKeys())])
    .then(([all, ids]) => { own.songs.push(...all.map((k, i) => take(k, ids[i] as number))) }, () => {}) // private windows may not keep anything
    .then(() => {
      let was: string | null = null
      try { was = localStorage.getItem('radio') } catch { /* nothing kept */ }
      const i = stations().findIndex((s) => s.name === was)
      if (i >= 0 && at < 0) tune(i); else share()
    })
  return {
    volume(on: boolean) { heard = on; level() },
    /** Switches to another tab hold the music as well. */
    rest(hidden: boolean) { if (hidden) player.pause(); else if (at >= 0) player.play().catch(() => {}) },
    /** Through the stations, with off between the last and the first. */
    turn(d: 1 | -1) { const c = stations().length + 1; tune(((at + 1 + d + c) % c) - 1) },
    skip: () => step(1),
    async add(files: File[]) {
      await recall
      const good = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name))
      if (!good.length) { note = 'Choose music files, such as MP3'; share(); return }
      const first = own.songs.length
      let full = false
      for (const f of good) {
        const kept = { name: f.name.replace(/\.[^.]+$/, ''), file: f as Blob }
        const id = await store('readwrite', (s) => s.add(kept) as IDBRequest<IDBValidKey>).catch(() => { full = true; return -1 })
        own.songs.push(take(kept, id as number))
      }
      tune(stations().length - 1)
      n = first
      play()
      note = full ? 'Added for now, but there is no room to keep it for next time' : undefined
      share()
    },
    /** Takes the song now playing out of the visitor's own list. */
    remove() {
      const s = now()
      if (!s?.own) return
      const [gone] = s.songs.splice(n, 1)
      URL.revokeObjectURL(gone.src)
      if (gone.id !== undefined && gone.id >= 0) store('readwrite', (o) => o.delete(gone.id!)).catch(() => {})
      if (!s.songs.length) return tune(-1)
      n %= s.songs.length
      play()
      share()
    },
  }
}
export type Radio = ReturnType<typeof carRadio>
