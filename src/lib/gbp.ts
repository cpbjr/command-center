// Google Business Profile facts, read straight from the stored business row.
// No live Google lookup: the scheduled refresh fills these columns and this
// module only normalises what the row holds. `search_query` is discovery data
// and is never a category here or anywhere it feeds.

export interface GbpFacts {
  rating: number | null
  reviewCount: number | null
  primaryType: string | null
  categories: string[]
  mapsUri: string | null
}

export interface GbpSource {
  rating?: number | null
  user_rating_count?: number | null
  gbp_primary_type?: string | null
  gbp_categories?: readonly string[] | null
  google_maps_uri?: string | null
  // Accepted so a caller can pass a whole business row, then deliberately
  // ignored: a discovery term is never a GBP fact.
  search_query?: string | null
}

function cleanText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function cleanCount(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

// A display-only reading of a Google category slug: "veterinary_care" →
// "Veterinary Care". Never applied to gbp_primary_type, which usually already
// holds a display name, and never applied inside gbpFacts, so the data helper
// keeps reporting exactly what the row stores.
export function formatGbpType(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function gbpFacts(business: GbpSource): GbpFacts {
  const rawCategories = Array.isArray(business.gbp_categories)
    ? business.gbp_categories
    : []
  const categories = rawCategories
    .filter((category): category is string => typeof category === 'string')
    .map((category) => category.trim())
    .filter((category) => category !== '')

  const mapsUri = cleanText(business.google_maps_uri)

  return {
    rating: cleanCount(business.rating),
    reviewCount: cleanCount(business.user_rating_count),
    primaryType: cleanText(business.gbp_primary_type),
    categories,
    // Only a real web link is safe to render as an anchor.
    mapsUri: mapsUri && /^https?:\/\//i.test(mapsUri) ? mapsUri : null,
  }
}

// A row can carry only a rating, only categories, only a type, or only a map
// link. It is missing only when none of those are present.
export function hasGbp(facts: GbpFacts): boolean {
  return (
    facts.rating !== null ||
    facts.categories.length > 0 ||
    facts.primaryType !== null ||
    facts.mapsUri !== null
  )
}
