/** Everything that can be chosen in the workshop, and what was chosen last. The site knows fewer colours, so the simulator keeps its own note. */
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import { HORNS, type Horn } from './horn'
import { RIMS, type Rim } from './rims'

const hex = (all: Record<string, { label: string; color: string }>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { label: v.label, color: v.color }]))
export type Tone = { label: string; color: string }
export const BODY: Record<string, Tone> = { ...hex(PAINTS), white: { label: 'Alpine White', color: '#DEDFDC' }, silver: { label: 'Liquid Silver', color: '#8F959B' }, grey: { label: 'Nardo Grey', color: '#5E6468' }, black: { label: 'Midnight Black', color: '#08090B' }, navy: { label: 'Night Blue', color: '#06163F' }, teal: { label: 'Petrol', color: '#00545C' }, purple: { label: 'Ultraviolet', color: '#3B0F86' }, pink: { label: 'Hot Pink', color: '#E0186C' }, bronze: { label: 'Copper', color: '#8C3F16' } }
export const TRIM: Record<string, Tone> = { ...hex(ACCENTS), white: { label: 'White', color: '#DEDFDC' }, yellow: { label: 'Yellow', color: '#FFD200' }, blue: { label: 'Blue', color: '#006FC6' }, lime: { label: 'Lime', color: '#7FC800' } }
export const METAL: Record<string, Tone> = { ...hex(WHEELS), black: { label: 'Black', color: '#15161A' }, gold: { label: 'Gold', color: '#D9A02B' }, red: { label: 'Red', color: '#B80812' }, white: { label: 'White', color: '#ECECE8' } }
export const FINISH = { gloss: { label: 'Gloss', metal: 0.35, rough: 0.36, coat: 1 }, metallic: { label: 'Metallic', metal: 0.85, rough: 0.3, coat: 1 }, satin: { label: 'Satin', metal: 0.45, rough: 0.42, coat: 0.12 } } as const
export const STRIPES: Record<string, Tone> = { none: { label: 'Plain', color: '#0a0a0b' }, white: { label: 'White', color: '#d8d8d4' }, red: { label: 'Red', color: '#c3081a' }, yellow: { label: 'Yellow', color: '#eab400' }, lime: { label: 'Lime', color: '#77c400' } }

export type Look = { paint: string; finish: keyof typeof FINISH; accent: string; rim: Rim; wheel: string; stripe: string; horn: Horn }
const KEY = 'simulator-look', PLAIN: Omit<Look, 'paint' | 'accent' | 'wheel'> = { finish: 'gloss', rim: 'original', stripe: 'none', horn: 'sport' }
const LISTS = { paint: BODY, finish: FINISH, accent: TRIM, rim: RIMS, wheel: METAL, stripe: STRIPES, horn: HORNS } as const
const name = (s: Spec) => `${s.paint} ${s.accent} ${s.wheel}`

/** What was chosen in the workshop. When other colours were picked on the site since then, those count. */
export function savedLook(site: Spec): Look {
  const look: Look = { ...PLAIN, ...site }
  try {
    const { from, ...had } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look> & { from?: string }
    for (const k of Object.keys(LISTS) as (keyof Look)[]) { const v = had[k]; if (typeof v === 'string' && Object.hasOwn(LISTS[k], v) && (from === name(site) || !(k === 'paint' || k === 'accent' || k === 'wheel'))) Object.assign(look, { [k]: v }) }
  } catch { /* then it is the car from the site */ }
  return look
}
export const keepLook = (look: Look, site: Spec) => { try { localStorage.setItem(KEY, JSON.stringify({ ...look, from: name(site) })) } catch { /* then only until the page is closed */ } }
