/** Music in the car: files from this device, which never leave it, live radio, or a YouTube playlist in YouTube's own small player. */
import { useEffect, useRef, useState } from 'react'
import { PHONE } from './level'
import { loud, through } from './speakers'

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
/** Only one thing plays at a time. Whatever starts calls this first, and it ends the others: the own songs, the station, and the player of YouTube or TuneIn, that can only be closed. */
let source: Source | undefined, shutPlayer = () => {}
const turn = (to: Source) => { source = to; if (to !== 'mine') only?.el.pause(); if (to !== 'radio') radio.stop(); if (to !== 'player') shutPlayer() }

/** Songs, one after the other. It lives as long as the page, whether the panel is open or not. */
function player() {
  const el = new Audio(); el.volume = 0.7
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
    async play(i?: number) { turn('mine'); recent = 'mine'; through(el); if (i !== undefined) load(i); else if (!el.src && list.length) load(0); try { await el.play() } catch { if (source === 'mine' && list.length > 1 && el.error) p.next() } tell() },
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

// ---- live radio. Nothing is fetched from a station before somebody turns it on
type Station = { name: string; from: string; page: string; stream?: string; frame?: string }
/** KEXP gives out this address for other players, TheRadio.CC plays free music and offers its address for that too, and TuneIn lets any page show its player. */
const STATIONS: Station[] = [
  { name: 'KEXP 90.3', from: 'Seattle, in English', page: 'https://kexp.org', stream: 'https://kexp.streamguys1.com/kexp160.aac' },
  { name: 'Radio Mattoli 90.4', from: 'Wayanad, in Malayalam', page: 'https://tunein.com/radio/Radio-Mattoli-904-FM-s161410/', frame: 'https://tunein.com/embed/player/s161410/' },
  { name: 'TheRadio.CC', from: 'Germany, in German', page: 'https://theradio.cc', stream: 'https://listen.theradio.cc' },
]
let recent: 'mine' | 'radio' = 'mine'
const radio = (() => {
  let el: HTMLAudioElement | undefined, on: Station | undefined, last: Station | undefined, state: 'off' | 'calling' | 'playing' | 'down' = 'off', tries = 0, clock = 0, tell = () => {}
  const wait = (ms: number, f: () => void) => { clearTimeout(clock); clock = window.setTimeout(f, ms) }
  const call = () => {
    if (!on?.stream || !el) return
    state = 'calling'; tell(); el.src = on.stream; el.play().catch(() => {})
    wait(12000, trouble)
  }
  // a station that does not answer is tried once more, and then says so
  const trouble = () => { if (!on || !el) return; clearTimeout(clock); if (tries++ < 1) { wait(1500, call); return } el.removeAttribute('src'); el.load(); on = undefined; state = 'down'; tell() }
  return {
    get on() { return on }, get state() { return state }, get last() { return last }, listen(f: () => void) { tell = f },
    start(s: Station) {
      turn('radio'); recent = 'radio'; last = on = s; tries = 0
      if (!el) { el = new Audio(); el.crossOrigin = 'anonymous'; el.volume = music().el.volume; el.onplaying = () => { clearTimeout(clock); tries = 0; state = 'playing'; tell() }; el.onerror = () => { if (on) trouble() }; el.onended = () => { if (on) trouble() }; el.onwaiting = () => { if (on && state === 'playing') wait(12000, trouble) } }
      through(el); call()
    },
    stop() { clearTimeout(clock); on = undefined; state = 'off'; if (el?.src) { el.pause(); el.removeAttribute('src'); el.load() } tell() },
    volume(v: number) { if (el) el.volume = v },
  }
})()

type Tube = { getVolume(): number; setVolume(v: number): void }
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
    let full = target.getVolume(), set = full
    loud.tell = (v) => { const now = target.getVolume(); if (Math.abs(now - set) > 3) full = Math.min(100, now / Math.max(0.05, was)); was = v; set = Math.round(full * v); target.setVolume(set) }
    let was = 1; loud.tell(loud.now)
  } } })).catch(() => {})
  return () => { gone = true; loud.tell = undefined }
}

/** For the keys: plays or pauses, and the next song. */
export const musicKey = (what: 'toggle' | 'next') => { if (what === 'toggle' && recent === 'radio' && radio.last) { if (radio.on) radio.stop(); else radio.start(radio.last); return true } const m = only; if (!m?.list.length) return false; if (what === 'toggle') m.toggle(); else m.next(); return true }

export function Music({ shown, close, show }: { shown: boolean; close: () => void; show: () => void }) {
  const m = music(), [, redraw] = useState(0), [tab, setTab] = useState<'mine' | 'radio' | 'youtube'>('mine'), [link, setLink] = useState(() => { try { return localStorage.getItem(LINK) ?? '' } catch { return '' } }), [tube, setTube] = useState<{ src: string; who: 'YouTube' | 'TuneIn' } | null>(null), [wrong, setWrong] = useState(''), pick = useRef<HTMLInputElement>(null), field = useRef<HTMLInputElement>(null)
  useEffect(() => { const again = () => redraw((n) => n + 1); m.listen(again); radio.listen(again); void m.restore(); shutPlayer = () => setTube(null); return () => { shutPlayer = () => {} } }, [m])
  // files can also be dropped anywhere on the picture
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault(), drop = (e: DragEvent) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])]; if (f.length && m.add(f)) show() }
    addEventListener('dragover', over); addEventListener('drop', drop)
    return () => { removeEventListener('dragover', over); removeEventListener('drop', drop) }
  }, [m, show])
  const start = () => { const to = fromLink(link); if (!to) { setWrong('That is not a YouTube or YouTube Music link.'); return } setWrong(''); turn('player'); try { localStorage.setItem(LINK, link.trim()) } catch { /* only for now */ } setTube({ who: 'YouTube', src: `https://www.youtube.com/embed/${to}${to.endsWith('?') ? '' : '&'}autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` }) }
  const tune = (s: Station) => { if (radio.on === s) { radio.stop(); return } if (s.frame) { turn('player'); setTube({ who: 'TuneIn', src: s.frame }) } else radio.start(s) }
  const playing = !m.el.paused, button = 'min-h-11 cursor-pointer rounded-md px-4 text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.22)] hover:shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.7)]'
  return <>
    {/* YouTube asks for its player to stay in sight, at least 200 dots high, with nothing on top of it */}
    {tube && <div className={`absolute z-30 ${PHONE ? 'top-[calc(9.5rem+env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] w-[200px] landscape:top-[calc(4rem+env(safe-area-inset-top))] landscape:left-52' : 'bottom-8 left-8 w-[320px]'}`}>
      <div className="flex justify-end bg-ink text-[13px] text-white"><button type="button" onClick={() => setTube(null)} className="min-h-9 cursor-pointer px-3 font-medium underline-offset-4 hover:underline">Close player</button></div>
      <iframe key={tube.src} ref={tube.who === 'YouTube' ? follow : null} title={`${tube.who} player`} src={tube.src} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" className={`block w-full border-0 ${tube.who === 'YouTube' ? 'h-[200px] bg-black' : 'h-[126px] bg-white'}`} />
    </div>}
    {shown && <aside aria-label="Music" className={`absolute z-30 flex flex-col rounded-lg bg-white ${PHONE ? `inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto ${tube ? 'max-h-[calc(100dvh-26rem)]' : 'max-h-[60dvh]'} max-w-[28rem] overflow-y-auto p-5 landscape:right-3 landscape:left-auto landscape:mx-0 landscape:max-h-[calc(100dvh-1.5rem)] landscape:w-[21rem]` : 'top-20 right-8 max-h-[calc(100dvh-7rem)] w-[23rem] p-7'}`}>
      <div className="flex items-baseline justify-between"><h2 className={`title ${PHONE ? 'text-2xl' : 'text-4xl'}`}>Music</h2><button type="button" onClick={close} className="min-h-11 cursor-pointer text-[15px] font-medium underline underline-offset-4">Close</button></div>
      <div role="tablist" className="mt-3 flex gap-5 border-b border-ink/15 text-[15px]">{([['mine', 'Your files'], ['radio', 'Radio'], ['youtube', 'YouTube']] as const).map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="-mb-px min-h-11 cursor-pointer border-b-2 border-transparent font-medium text-muted aria-selected:border-ink aria-selected:text-ink">{label}</button>)}</div>
      {tab === 'mine' ? <>
        {m.list.length ? <>
          <p className="mt-4 shrink-0 truncate font-medium">{m.song?.name}</p>
          <div className="mt-2 flex items-center gap-2"><button type="button" onClick={() => m.next(-1)} className={button}>Back</button><button type="button" onClick={() => m.toggle()} className="btn min-w-24 flex-1">{playing ? 'Pause' : 'Play'}</button><button type="button" onClick={() => m.next()} className={button}>Next</button></div>
          <label className="mt-2 flex items-center gap-4 text-[15px]"><span className="font-medium">Volume</span><input type="range" min={0} max={100} onPointerUp={(e) => e.currentTarget.blur()} defaultValue={m.el.volume * 100} onChange={(e) => { m.el.volume = Number(e.target.value) / 100; radio.volume(m.el.volume) }} className="h-11 w-full cursor-pointer accent-[#111214]" /></label>
          <ul className={`mt-1 text-[15px] ${PHONE ? 'shrink-0' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'}`}>{m.list.map((s, i) => <li key={s.id} className="flex items-center gap-2"><button type="button" onClick={() => void m.play(i)} className={`min-h-11 min-w-0 flex-1 cursor-pointer truncate text-left underline-offset-4 hover:underline ${s.id === m.song?.id ? 'font-semibold' : ''}`}>{s.name}</button><button type="button" aria-label={`Remove ${s.name}`} onClick={() => m.remove(s.id)} className="min-h-11 cursor-pointer px-2 text-muted underline-offset-4 hover:underline">Remove</button></li>)}</ul>
        </> : <p className="mt-4 text-[15px] text-muted">Choose songs from this {PHONE ? 'phone' : 'computer'}{PHONE ? '' : ', or drop them on the picture'}. They stay on it and are never uploaded.</p>}
        <button type="button" onClick={() => pick.current?.click()} className={m.list.length ? `${button} mt-3 w-full` : 'btn mt-4 w-full'}>{m.list.length ? 'Add more songs' : 'Choose songs'}</button>
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav" multiple hidden onChange={(e) => { m.add([...(e.target.files ?? [])]); e.target.value = '' }} />
        {!PHONE && m.list.length > 0 && <p className="mt-2 text-[15px] text-muted">M plays and pauses, B is the next song.</p>}
      </> : tab === 'radio' ? <>
        <ul className="mt-3 text-[15px]">{STATIONS.map((s) => { const on = radio.on === s, frame = tube?.src === s.frame && !!s.frame; return <li key={s.name} className="flex items-center gap-3 py-1.5"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block text-muted">{on && radio.state === 'calling' ? 'Connecting' : s.from}</span></span><button type="button" onClick={() => { if (frame) setTube(null); else tune(s) }} className={on || frame ? 'btn min-w-24' : `${button} min-w-24`}>{on || frame ? 'Turn off' : 'Listen'}</button></li> })}</ul>
        {radio.state === 'down' && <p role="alert" className="mt-2 text-[15px] text-[#b00020]">{radio.last?.name} can’t be reached right now. Try another station, or this one again later.</p>}
        <label className="mt-2 flex items-center gap-4 text-[15px]"><span className="font-medium">Volume</span><input type="range" min={0} max={100} onPointerUp={(e) => e.currentTarget.blur()} defaultValue={m.el.volume * 100} onChange={(e) => { m.el.volume = Number(e.target.value) / 100; radio.volume(m.el.volume) }} className="h-11 w-full cursor-pointer accent-[#111214]" /></label>
        <p className="mt-2 text-[15px] text-muted">These stations are live, so this uses your internet connection. Radio Mattoli plays in TuneIn’s own small player, so its sound can’t come out of the car.</p>
      </> : <form onSubmit={(e) => { e.preventDefault(); start(); field.current?.blur() }}>
        <label className="mt-4 block text-[15px] font-medium" htmlFor="tube">Link to a playlist or a video</label>
        <input id="tube" ref={field} value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="music.youtube.com/playlist?list=…" autoComplete="off" className="mt-1.5 min-h-12 w-full rounded border border-[#8b8f96] px-3 text-base" />
        {wrong && <p role="alert" className="mt-2 text-[15px] text-[#b00020]">{wrong}</p>}
        <button type="submit" className="btn mt-3 w-full">Play in YouTube’s player</button>
        <p className="mt-3 text-[15px] text-muted">The playlist has to be public or unlisted. YouTube wants its player to stay visible, so it sits in a corner while you drive, and it may show adverts. {PHONE ? '' : 'After using the player, click on the road to drive on.'}</p>
      </form>}
    </aside>}
  </>
}
