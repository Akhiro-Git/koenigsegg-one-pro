export const PAINTS = {
  yellow: { label: 'Racing Yellow', color: '#FFD200', metalness: 0, roughness: 0.5 },
  orange: { label: 'Signal Orange', color: '#FF4A00', metalness: 0, roughness: 0.5 },
  red: { label: 'Rosso Red', color: '#D2040E', metalness: 0, roughness: 0.5 },
  blue: { label: 'Riviera Blue', color: '#006FC6', metalness: 0, roughness: 0.5 },
  green: { label: 'Acid Green', color: '#7FC800', metalness: 0, roughness: 0.5 },
} as const
export const ACCENTS = {
  black: { label: 'Black', color: '#1A1B1D', metalness: 0.4, roughness: 0.4 },
  silver: { label: 'Silver', color: '#B4B8BE', metalness: 0.8, roughness: 0.35 },
  red: { label: 'Red', color: '#D2040E', metalness: 0, roughness: 0.4 },
} as const
export const WHEELS = {
  graphite: { label: 'Graphite', color: '#8D9096', metalness: 1, roughness: 0.3 },
  silver: { label: 'Bright Silver', color: '#F1F2F4', metalness: 1, roughness: 0.24 },
  bronze: { label: 'Bronze', color: '#C08A54', metalness: 1, roughness: 0.34 },
} as const
export type Spec = { paint: keyof typeof PAINTS; accent: keyof typeof ACCENTS; wheel: keyof typeof WHEELS }
export const DEFAULT_SPEC: Spec = { paint: 'green', accent: 'black', wheel: 'graphite' }
