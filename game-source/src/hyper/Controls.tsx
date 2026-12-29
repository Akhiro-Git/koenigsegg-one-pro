/** Everything the keyboard does, or the fingers on a phone: on the first card, and in a panel while driving. */
import { PHONE } from './level'
import { Touch } from './Menu'

type Rows = [what: string, key: string][]
const DRIVING: Rows = [['Drive', 'W or ↑'], ['Steer', 'A D or ← →'], ['Brake and reverse', 'S or ↓'], ['Handbrake', 'Space'], ['Nose up, down in the air', 'Ctrl, Shift'], ['Back to the road', 'R']]
const CAR: Rows = [['Horn', 'H'], ['Open the doors', 'G'], ['Open the engine cover', 'O'], ['Music on, off', 'M'], ['Next song', 'B']]
const VIEW: Rows = [['Driver’s seat', 'C'], ['Look around', 'Move the mouse'], ['Zoom', 'Mouse wheel'], ['Free the mouse', 'Esc'], ['Photo mode', 'P']]
const WORLD: Rows = [['Weather', 'T'], ['Time of day', 'N'], ['Graphics', 'L'], ['Frames a second', 'F'], ['These controls', 'K']]

const List = ({ rows, tight }: { rows: Rows; tight?: boolean }) => <dl className={`grid grid-cols-[1fr_auto] text-[15px] ${tight ? 'gap-y-1 pr-2' : 'gap-y-2'}`}>{rows.map(([what, key]) => <div key={what} className="contents"><dt className="text-muted">{what}</dt><dd className="text-right font-medium">{key}</dd></div>)}</dl>

/** The keys somebody needs for the first minutes. The rest is in the panel. */
export const First = ({ tilt, swap }: { tilt: boolean; swap: () => void }) => PHONE ? <Touch tilt={tilt}><button type="button" onClick={swap} className="mt-2 min-h-11 text-[15px] font-medium underline underline-offset-4">{tilt ? 'Use buttons instead' : 'Steer by tilting the phone instead'}</button></Touch> : <div className="mt-6"><List rows={[...DRIVING.slice(0, 4), VIEW[0], VIEW[1], VIEW[3], CAR[0], DRIVING[5], ['All controls', 'K']]} /></div>

export function Controls({ tilt, close }: { tilt: boolean; close: () => void }) {
  return <aside aria-label="Controls" className={`absolute z-30 flex flex-col rounded-lg bg-white ${PHONE ? 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-h-[70dvh] max-w-[28rem] p-5 landscape:right-3 landscape:left-auto landscape:mx-0 landscape:max-h-[calc(100dvh-1.5rem)] landscape:w-[21rem]' : 'top-20 right-8 max-h-[calc(100dvh-14.5rem)] w-[43rem] max-w-[calc(100vw-4rem)] p-7'}`}>
    <div className="flex items-baseline justify-between"><h2 className={`title ${PHONE ? 'text-2xl' : 'text-4xl'}`}>Controls</h2><button type="button" onClick={close} className="min-h-11 cursor-pointer text-[15px] font-medium underline underline-offset-4">Close</button></div>
    <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]">{PHONE ? <Touch tilt={tilt} /> : <div className="grid grid-cols-2 gap-x-9">{([['Driving', DRIVING], ['The car', CAR], ['View', VIEW], ['World and picture', WORLD]] as const).map(([name, rows]) => <section key={name} className="mt-3 border-t border-ink/15 pt-2.5"><h3 className="mb-1.5 text-[15px] font-semibold">{name}</h3><List rows={rows} tight /></section>)}</div>}</div>
  </aside>
}
