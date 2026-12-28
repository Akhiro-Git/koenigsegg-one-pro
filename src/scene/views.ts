/** Preset angles for the configurator, as offsets from its opening side view. */
export const VIEWS = {
  side: { label: 'Side', az: 0, el: 0 },
  front: { label: 'Front', az: -46, el: 3 },
  rear: { label: 'Rear', az: 70, el: 5 },
  top: { label: 'Above', az: 0, el: 80 },
} as const
export type View = keyof typeof VIEWS
