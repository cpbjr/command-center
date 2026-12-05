// Plan v3 service tiers. The stored value is the name only: a price belongs to
// the contract, not to the tier, so no figure is ever written here.
//
// Old rows keep their stored text. tierLabel marks them retired at render time
// and they are never offered again.

export const SERVICE_TIERS = [
  'Ring Pine',
  'Ring Pine Plus',
  'Website',
  'GBP & Hosting',
  'TurfSheet',
] as const

export type ServiceTier = (typeof SERVICE_TIERS)[number]

export const RETIRED_TIERS = [
  'Lazy Ranking',
  'Core 30',
  'Geographic Expansion',
  'Quick Win',
] as const

export type RetiredTier = (typeof RETIRED_TIERS)[number]

// A stored value as the screen prints it. A current tier is the plain name. A
// legacy value keeps its text and gains "(retired)". Nothing gets a price.
export function tierLabel(value: string | null | undefined): string {
  if (!value) return ''
  if ((SERVICE_TIERS as readonly string[]).includes(value)) return value
  return `${value} (retired)`
}
