import { useEffect, useRef, type RefObject } from 'react'
import type { Radio, RadioState } from './radio'

const BTN = 'grid size-11 shrink-0 cursor-pointer place-items-center text-xl'
export function RadioBar({ radio, state, touch }: { radio: RefObject<Radio | null>; state: RadioState; touch: boolean }) {
  const pick = useRef<HTMLInputElement>(null), s = state.stations[state.at]
  // songs can also be dropped anywhere on the game
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    const drop = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); radio.current?.add([...e.dataTransfer.files]) }
    addEventListener('dragover', over)
    addEventListener('drop', drop)
    return () => { removeEventListener('dragover', over); removeEventListener('drop', drop) }
  }, [radio])
  const act = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { f(); e.currentTarget.blur() }
  return (
    <div className={`absolute left-1/2 w-[21rem] max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-lg bg-ink/45 text-white ${touch ? 'top-60 landscape:top-14' : 'top-4 max-lg:top-18'}`}>
      <div className="flex items-center">
        <button type="button" aria-label="Previous station" className={BTN} onClick={act(() => radio.current?.turn(-1))}>‹</button>
        <div className="min-w-0 flex-1 text-center leading-tight" aria-live="polite">
          <p className="truncate text-[15px] font-semibold">{s?.name ?? 'Radio off'}</p>
          {s && state.song && <p className="truncate text-[13px] text-white/80">{state.note ?? `${state.song.title}${state.song.by ? `, ${state.song.by}` : ''}`}</p>}
          {!s && state.note && <p className="truncate text-[13px] text-white/80">{state.note}</p>}
        </div>
        <button type="button" aria-label="Next station" className={BTN} onClick={act(() => radio.current?.turn(1))}>›</button>
      </div>
      <div className="flex justify-center gap-6 pb-1 text-[13px] font-medium">
        {s && <button type="button" className="min-h-9 cursor-pointer underline-offset-4 hover:underline" onClick={act(() => radio.current?.skip())}>Next song</button>}
        <button type="button" className="min-h-9 cursor-pointer underline-offset-4 hover:underline" onClick={act(() => pick.current?.click())}>Add your music</button>
        {s?.own && <button type="button" className="min-h-9 cursor-pointer underline-offset-4 hover:underline" onClick={act(() => radio.current?.remove())}>Remove</button>}
      </div>
      <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav" multiple hidden onChange={(e) => { radio.current?.add([...(e.target.files ?? [])]); e.target.value = '' }} />
    </div>
  )
}
