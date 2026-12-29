/** Music in the car: files from this device, which never leave it, live radio, or a YouTube playlist in YouTube's own small player. */
import { useEffect, useRef, useState } from 'react'
import { PHONE } from './level'
import { gain, loud, through } from './speakers'

type Song = { id: number; name: string; file: Blob }
// ---- the songs stay in this browser, so that they are still there next time
const open = () => new Promise<IDBDatabase>((yes, no) => { const r = indexedDB.open('simulator-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error) })
const store = async (mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void) => { const db = await open(); try { return await new Promise<unknown>((yes, no) => { const t = db.transaction('songs', mode), q = f(t.objectStore('songs')); t.oncomplete = () => yes(q ? q.result : undefined); t.onerror = t.onabort = () => no(t.error) }) } finally { db.close() } }
const LINK = 'simulator-playlist'

/** Finds the list or the video in a link from YouTube or YouTube Music. */
export function fromLink(text: string): string | null {
  let u: URL
  try { u = new URL(/^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`) } catch { return null }
  const host = u.hostname.replace(/^(www|m|music)\./, ''), ok = /^[\w-]{5,80}$/
  if (host !== 'youtube.com' && host !== 'youtu.be') return null
  const list = u.searchParams.get('list'), video = host === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1])
  if (list && ok.test(list)) return `videoseries?list=${list}`
  return video && ok.test(video) ? `${video}?` : null
}

type Source = 'mine' | 'radio' | 'player'
/** Only one thing plays at a time. Whatever starts calls this first, and it ends the others: the own songs, the station, and YouTube's player, that can only be closed. */
let source: Source | undefined, shutPlayer = () => {}
const turn = (to: Source) => { source = to; if (to !== 'mine') only?.el.pause(); if (to !== 'radio') radio.stop(); if (to !== 'player') shutPlayer() }

/** Songs, one after the other. It lives as long as the page, whether the panel is open or not. */
function player() {
  const el = new Audio()
  let list: Song[] = [], at = 0, url = '', tell = () => {}
  const load = (i: number) => { if (!list.length) return; at = (i + list.length) % list.length; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(list[at].file); el.src = url }
  const p = {
    el, get list() { return list }, get song() { return list[at] }, listen(f: () => void) { tell = f },
    async restore() { try { list = ((await store('readonly', (s) => s.getAll())) as Song[]) ?? []; tell() } catch { /* a private window keeps nothing */ } },
    add(files: File[]) {
      const fresh = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i.test(f.name)).map((file, i) => ({ id: Date.now() * 100 + i, name: file.name.replace(/\.[^.]+$/, ''), file }))
      if (!fresh.length) return 0
      const first = list.length; list = [...list, ...fresh]
      store('readwrite', (s) => { for (const f of fresh) s.put(f) }).catch(() => {})
      if (el.paused) { load(first); void p.play() }
      tell(); return fresh.length
    },
    remove(id: number) { const mine = list[at]?.id === id, on = !el.paused; list = list.filter((s) => s.id !== id); store('readwrite', (s) => s.delete(id)).catch(() => {}); if (mine) { el.pause(); if (list.length) { load(at); if (on) void p.play() } else el.removeAttribute('src') } else at = Math.max(0, list.findIndex((s) => s.id === p.song?.id)); tell() },
    async play(i?: number) { turn('mine'); recent = 'mine'; through(el); volume(); if (i !== undefined) load(i); else if (!el.src && list.length) load(0); try { await el.play() } catch { if (source === 'mine' && list.length > 1 && el.error) p.next() } tell() },
    toggle() { if (el.paused) void p.play(); else el.pause(); tell() },
    next(by = 1) { if (list.length) void p.play(at + by) },
  }
  el.onended = () => { if (source === 'mine') p.next() }; el.onpause = () => tell()
  // the media keys of a keyboard or a headset can start a song too
  el.onplay = () => { if (source !== 'mine') turn('mine'); tell() }
  return p
}
let only: ReturnType<typeof player> | undefined
const music = () => (only ??= player())

// ---- how loud the music is. The browser of an iPhone doesn't let a page set the volume of a player, so the car's speakers do it
let loudness = 0.7
const volume = (v = loudness) => { loudness = v; const all = gain(v); for (const el of [only?.el, radio.el]) if (el) el.volume = all ? 1 : v }

// ---- live radio. Nothing is fetched from the station before somebody turns it on
/** KEXP gives out this address for other players. */
const STATION = { name: 'KEXP 90.3', from: 'Seattle, in English', stream: 'https://kexp.streamguys1.com/kexp160.aac' }
let recent: Source = 'radio'
const radio = (() => {
  let el: HTMLAudioElement | undefined, on = false, state: 'off' | 'calling' | 'playing' | 'down' = 'off', tries = 0, clock = 0, tell = () => {}
  const wait = (ms: number, f: () => void) => { clearTimeout(clock); clock = window.setTimeout(f, ms) }
  const call = () => {
    if (!on || !el) return
    state = 'calling'; tell(); el.src = STATION.stream; el.play().catch(() => {})
    wait(12000, trouble)
  }
  // a station that does not answer is tried once more, and then says so
  const trouble = () => { if (!on || !el) return; clearTimeout(clock); if (tries++ < 1) { wait(1500, call); return } el.removeAttribute('src'); el.load(); on = false; state = 'down'; tell() }
  return {
    get el() { return el }, get on() { return on }, get state() { return state }, listen(f: () => void) { tell = f },
    start() {
      turn('radio'); recent = 'radio'; on = true; tries = 0
      if (!el) { el = new Audio(); el.crossOrigin = 'anonymous'; el.onplaying = () => { clearTimeout(clock); tries = 0; state = 'playing'; tell() }; el.onerror = () => { if (on) trouble() }; el.onended = () => { if (on) trouble() }; el.onwaiting = () => { if (on && state === 'playing') wait(12000, trouble) } }
      through(el); volume(); call()
    },
    stop() { clearTimeout(clock); on = false; state = 'off'; if (el?.src) { el.pause(); el.removeAttribute('src'); el.load() } tell() },
  }
})()

type Tube = { getVolume(): number; setVolume(v: number): void; getPlayerState(): number; playVideo(): void; pauseVideo(): void }
let tubeNow: Tube | undefined
type TubeApi = { Player: new (el: HTMLIFrameElement, o: { events: { onReady: (e: { target: Tube }) => void } }) => unknown }
/** YouTube's own script for its player. A page can't touch the sound of that player, it can only ask it to play louder or quieter. */
const tubeApi = () => new Promise<TubeApi>((yes, no) => {
  const w = window as unknown as { YT?: TubeApi; onYouTubeIframeAPIReady?: () => void }
  if (w.YT?.Player) return yes(w.YT)
  w.onYouTubeIframeAPIReady = () => yes(w.YT!)
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.append(s)
})
/** The further the camera is from the car, the quieter the player. Whoever moves YouTube's own volume control is listened to. */
function follow(frame: HTMLIFrameElement | null) {
  if (!frame) return
  let gone = false
  tubeApi().then((yt) => new yt.Player(frame, { events: { onReady: ({ target }) => {
    if (gone) return
    tubeNow = target
    let full = target.getVolume(), set = full
    loud.tell = (v) => { const now = target.getVolume(); if (Math.abs(now - set) > 3) full = Math.min(100, now / Math.max(0.05, was)); was = v; set = Math.round(full * v); target.setVolume(set) }
    let was = 1; loud.tell(loud.now)
  } } })).catch(() => {})
  return () => { gone = true; loud.tell = undefined; tubeNow = undefined }
}

/** For the keys: plays or pauses, and the next song. */
export const musicKey = (what: 'toggle' | 'next') => { if (what === 'toggle' && recent === 'radio') { if (radio.on) radio.stop(); else radio.start(); return true } if (what === 'toggle' && recent === 'player' && tubeNow) { if (tubeNow.getPlayerState() === 1) tubeNow.pauseVideo(); else { turn('player'); tubeNow.playVideo() } return true } const m = only; if (!m?.list.length) return false; if (what === 'toggle') m.toggle(); else m.next(); return true }

export function Music({ shown, close, show }: { shown: boolean; close: () => void; show: () => void }) {
  const m = music(), [, redraw] = useState(0), [tab, setTab] = useState<'mine' | 'radio' | 'youtube'>('radio'), [link, setLink] = useState(() => { try { return localStorage.getItem(LINK) ?? '' } catch { return '' } }), [tube, setTube] = useState(''), [wrong, setWrong] = useState(''), pick = useRef<HTMLInputElement>(null), field = useRef<HTMLInputElement>(null)
  useEffect(() => { const again = () => redraw((n) => n + 1); m.listen(again); radio.listen(again); void m.restore(); shutPlayer = () => setTube(''); return () => { shutPlayer = () => {} } }, [m])
  // files can also be dropped anywhere on the picture
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault(), drop = (e: DragEvent) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])]; if (f.length && m.add(f)) show() }
    addEventListener('dragover', over); addEventListener('drop', drop)
    return () => { removeEventListener('dragover', over); removeEventListener('drop', drop) }
  }, [m, show])
  const start = () => { const to = fromLink(link); if (!to) { setWrong('That is not a YouTube or YouTube Music link.'); return } setWrong(''); turn('player'); recent = 'player'; try { localStorage.setItem(LINK, link.trim()) } catch { /* only for now */ } setTube(`https://www.youtube.com/embed/${to}${to.endsWith('?') ? '' : '&'}autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`) }
  const playing = !m.el.paused, slider = <label className="mt-2 flex items-center gap-4 text-[15px]"><span className="font-medium">Volume</span><input type="range" min={0} max={100} onPointerUp={(e) => e.currentTarget.blur()} defaultValue={loudness * 100} onChange={(e) => volume(Number(e.target.value) / 100)} className="h-11 w-full cursor-pointer accent-[#111214]" /></label>, button = 'min-h-11 cursor-pointer rounded-md px-4 text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.22)] hover:shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.7)]'
  return <>
    {/* YouTube asks for its player to stay in sight, at least 200 dots wide and high, with nothing on top of it. This is the smallest one */}
    {tube && <iframe key={tube} ref={follow} title="YouTube player" src={tube} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" className={`absolute z-30 size-[200px] rounded-md border-0 bg-black ${PHONE ? 'top-[calc(9.5rem+env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] landscape:top-[calc(4rem+env(safe-area-inset-top))] landscape:left-52' : 'bottom-6 left-6'}`} />}
    {shown && <aside aria-label="Music" className={`absolute z-30 flex flex-col rounded-lg bg-white ${PHONE ? `inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto ${tube ? 'max-h-[calc(100dvh-26rem)]' : 'max-h-[60dvh]'} max-w-[28rem] overflow-y-auto p-5 landscape:right-3 landscape:left-auto landscape:mx-0 landscape:max-h-[calc(100dvh-1.5rem)] landscape:w-[21rem]` : 'top-20 right-8 max-h-[calc(100dvh-7rem)] w-[23rem] p-7'}`}>
      <div className="flex items-baseline justify-between"><h2 className={`title ${PHONE ? 'text-2xl' : 'text-4xl'}`}>Music</h2><button type="button" onClick={close} className="min-h-11 cursor-pointer text-[15px] font-medium underline underline-offset-4">Close</button></div>
      <div role="tablist" className="mt-3 flex gap-5 border-b border-ink/15 text-[15px]">{([['radio', 'Radio'], ['youtube', 'YouTube'], ['mine', 'Your files']] as const).map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="-mb-px min-h-11 cursor-pointer border-b-2 border-transparent font-medium text-muted aria-selected:border-ink aria-selected:text-ink">{label}</button>)}</div>
      {tab === 'mine' ? <>
        {m.list.length ? <>
          <p className="mt-4 shrink-0 truncate font-medium">{m.song?.name}</p>
          <div className="mt-2 flex items-center gap-2"><button type="button" onClick={() => m.next(-1)} className={button}>Back</button><button type="button" onClick={() => m.toggle()} className="btn min-w-24 flex-1">{playing ? 'Pause' : 'Play'}</button><button type="button" onClick={() => m.next()} className={button}>Next</button></div>
          {slider}
          <ul className={`mt-1 text-[15px] ${PHONE ? 'shrink-0' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'}`}>{m.list.map((s, i) => <li key={s.id} className="flex items-center gap-2"><button type="button" onClick={() => void m.play(i)} className={`min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left underline-offset-4 hover:underline ${s.id === m.song?.id ? 'font-semibold' : ''}`}>{s.name}</button><button type="button" aria-label={`Remove ${s.name}`} onClick={() => m.remove(s.id)} className="min-h-11 cursor-pointer px-2 text-muted underline-offset-4 hover:underline">Remove</button></li>)}</ul>
        </> : <p className="mt-4 text-[15px] text-muted">Choose songs from this {PHONE ? 'phone' : 'computer'}{PHONE ? '' : ', or drop them on the picture'}. They stay on it and are never uploaded.</p>}
        <button type="button" onClick={() => pick.current?.click()} className={m.list.length ? `${button} mt-3 w-full` : 'btn mt-4 w-full'}>{m.list.length ? 'Add more songs' : 'Choose songs'}</button>
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav" multiple hidden onChange={(e) => { m.add([...(e.target.files ?? [])]); e.target.value = '' }} />
        {!PHONE && m.list.length > 0 && <p className="mt-2 text-[15px] text-muted">M plays and pauses, B is the next song.</p>}
      </> : tab === 'radio' ? <>
        <div className="mt-4 flex items-center gap-3 text-[15px]"><p className="min-w-0 flex-1"><span className="block truncate font-medium">{STATION.name}</span><span className="block text-muted">{radio.state === 'calling' ? 'Connecting' : STATION.from}</span></p><button type="button" onClick={() => { if (radio.on) radio.stop(); else radio.start() }} className={radio.on ? 'btn min-w-24' : `${button} min-w-24`}>{radio.on ? 'Turn off' : 'Listen'}</button></div>
        {radio.state === 'down' && <p role="alert" className="mt-2 text-[15px] text-[#b00020]">{STATION.name} can’t be reached right now. Try again later.</p>}
        {slider}
        <p className="mt-2 text-[15px] text-muted">The station is live, so it uses your internet connection.</p>
      </> : <form onSubmit={(e) => { e.preventDefault(); start(); field.current?.blur() }}>
        <label className="mt-4 block text-[15px] font-medium" htmlFor="tube">Link to a playlist or a video</label>
        <input id="tube" ref={field} value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="music.youtube.com/playlist?list=…" autoComplete="off" className="mt-1.5 min-h-12 w-full rounded border border-[#8b8f96] px-3 text-base" />
        {wrong && <p role="alert" className="mt-2 text-[15px] text-[#b00020]">{wrong}</p>}
        <button type="submit" className="btn mt-3 w-full">Play</button>
        {tube && <button type="button" onClick={() => setTube('')} className={`${button} mt-2 w-full`}>Stop YouTube</button>}
        <p className="mt-3 text-[15px] text-muted">The playlist has to be public or unlisted. YouTube wants its small player to stay visible, so it sits in the corner. It gets quieter as you move away from the car, but only the radio and your files can sound muffled.{PHONE ? '' : ' M pauses it. After clicking on the player, click on the road to drive on.'}</p>
      </form>}
    </aside>}
  </>
}
