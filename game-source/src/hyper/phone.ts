/** Phones, and computers on Low, get the same road, car, traffic and weather, with less of everything that is hard to draw. */
import { LIGHT, PHONE } from './level'
export { PHONE } from './level'

type Ring = { cell: number; n: number; from: number; to: number }
const computer = {
  /** Where the pictures and shapes are, and the green car. */
  base: './hyper/', car: './models/mcqueen.glb',
  /** The most pixels for each point of the page, and how many pictures one place on a surface may be read from at a slant. */
  dots: 1.5, slant: 8,
  /** Pictures one surface may use at once: many phones stop at 16. */
  textures: 32,
  /** Light that bounces between things. */
  bounce: true,
  /** The shadows: how many sheets, how fine, how far, where one hands over to the next, how often the second is drawn, and which parts of the car throw one. */
  shadow: { sheets: 3, size: 2048, far: 210, split: [0.07, 0.28, 1], trees: 170, turns: 2, car: ['Body', 'Base', 'OutCarbonFiber', 'Tyre', 'Rims'] },
  clouds: 2048, cloudShade: 1024,
  /** The picture around the car, how many of its six sides are new each time, and the one the lake shows. */
  probe: 256, sides: 2, lake: [1024, 576], lakeTurn: 2, mirrors: [1024, 256],
  /** Trees: from where on each simpler version stands, how many of each, how far the bushes go, how large a picture of a tree is, and which versions throw the shadows (3 has a third of the leaves, larger). */
  trees: { at: [[20, 46, 120], [14, 34, 70]], most: [40, 260, 1600], bushes: [340, 420], whole: 432, picture: 256, around: 130, shadow: [1, 2, 3] },
  /** Other cars: up to where they are drawn in full, and simplified. */
  cars: [28, 62],
  /** How much of the usual distance walls, posts and stones are drawn in. */
  reach: 1,
  /** The two maps of tyre marks: points along a side, metres for each, and how far the fine one goes. */
  tracks: { fine: [4096, 0.025], wide: [2048, 0.16], out: [44, 36] },
  /** Boulders: how round they are. Stones in walls: up to where each simpler version is drawn. Mountains: how many rings, and points in each. */
  boulder: 3, wall: [21, 62, 230], far: [230, 720],
  /** Share of the rain and snow. */
  fall: 1,
  /** Steps a reflection in a puddle takes. */
  steps: 22,
  grass: [{ cell: 0.17, n: 150, blades: 11, joints: 2, wide: 0.007, from: 0, to: 11.5 }, { cell: 0.42, n: 200, blades: 11, joints: 1, wide: 0.017, from: 11.5, to: 40 }, { cell: 1.15, n: 220, blades: 10, joints: 1, wide: 0.05, from: 40, to: 122 }, { cell: 3.1, n: 230, blades: 11, joints: 1, wide: 0.13, from: 122, to: 350 }] as (Ring & { blades: number; joints: number; wide: number })[],
  flowers: [{ cell: 0.36, n: 170, petals: 11, stems: 3, from: 0, to: 29, big: 1.05, seed: 3 }, { cell: 0.80, n: 210, petals: 5, stems: 4, from: 29, to: 80, big: 1.6, seed: 4 }] as (Ring & { petals: number; stems: number; big: number; seed: number })[],
  leaves: [{ cell: 0.17, n: 230, from: 0, to: 18, big: 1 }, { cell: 0.42, n: 240, from: 18, to: 48, big: 1.35 }, { cell: 1.0, n: 260, from: 48, to: 125, big: 2.1 }] as (Ring & { big: number })[],
}
const phone: typeof computer = {
  base: './hyper/phone/', car: './hyper/phone/car.glb',
  dots: 2, slant: 3, textures: 16, bounce: false,
  shadow: { sheets: 2, size: 1024, far: 85, split: [0.17, 1], trees: 80, turns: 4, car: ['Body', 'Base', 'Tyre'] },
  clouds: 1024, cloudShade: 512,
  probe: 128, sides: 1, lake: [512, 288], lakeTurn: 4, mirrors: [512, 128],
  trees: { at: [[15, 32, 62], [14, 27, 50]], most: [40, 130, 500], bushes: [170, 220], whole: 230, picture: 160, around: 90, shadow: [2, 2, 2] },
  cars: [0, 26], reach: 0.6, boulder: 1, wall: [8, 28, 130], far: [130, 360],
  tracks: { fine: [2048, 0.0425], wide: [1024, 0.32], out: [36, 28] },
  fall: 0.4, steps: 10,
  grass: [{ cell: 0.21, n: 100, blades: 8, joints: 1, wide: 0.0105, from: 0, to: 10 }, { cell: 0.55, n: 124, blades: 8, joints: 1, wide: 0.027, from: 10, to: 33 }, { cell: 1.6, n: 124, blades: 8, joints: 1, wide: 0.082, from: 33, to: 96 }, { cell: 4.4, n: 124, blades: 8, joints: 1, wide: 0.22, from: 96, to: 265 }],
  flowers: [{ cell: 0.46, n: 104, petals: 7, stems: 3, from: 0, to: 23, big: 1.15, seed: 3 }, { cell: 1.05, n: 110, petals: 5, stems: 3, from: 23, to: 56, big: 1.9, seed: 4 }],
  leaves: [{ cell: 0.23, n: 120, from: 0, to: 13, big: 1.15 }, { cell: 0.6, n: 120, from: 13, to: 35, big: 1.7 }, { cell: 1.5, n: 120, from: 35, to: 88, big: 2.8 }],
}
/** An old computer, or one without a graphics card of its own. Its screen is larger than a phone's, so it sees a little further. */
const weak: typeof computer = {
  ...phone, dots: 1,
  trees: { ...phone.trees, at: [[22, 52, 90], [16, 40, 70]], most: [60, 260, 800], bushes: [200, 260], whole: 290 },
  cars: [0, 34], reach: 0.8, far: [180, 540], fall: 0.6, steps: 12,
}
export const P = PHONE ? phone : LIGHT ? weak : computer

/** Reads one of the large files. The lighter ones are zipped, which some servers undo by themselves. */
export async function shapes(name: string) {
  const got = await fetch(`${P.base}${name}.${LIGHT ? 'pack' : 'bin'}`)
  if (!got.ok) throw new Error(`${name}: ${got.status}`)
  const raw = await got.arrayBuffer(), [a, b] = new Uint8Array(raw, 0, 2)
  if (!LIGHT || a !== 0x1f || b !== 0x8b) return raw
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
