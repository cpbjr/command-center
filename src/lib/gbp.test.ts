import { describe, expect, it } from 'vitest'
import { formatGbpType, gbpFacts, hasGbp } from './gbp'

describe('formatGbpType', () => {
  it('turns a Google type slug into words', () => {
    expect(formatGbpType('shopping_mall')).toBe('Shopping Mall')
    expect(formatGbpType('point_of_interest')).toBe('Point Of Interest')
  })

  it('returns an empty string when there is nothing to show', () => {
    expect(formatGbpType('')).toBe('')
  })
})

describe('gbpFacts', () => {
  it('normalises a full business row without prettifying values', () => {
    const facts = gbpFacts({
      rating: 4.6,
      user_rating_count: 128,
      gbp_primary_type: '  General Contractor  ',
      gbp_categories: [' shopping_mall ', 'point_of_interest', '   '],
      google_maps_uri: '  https://maps.google.com/?cid=123  ',
      // Never a category, and the helper must not pick it up.
      search_query: 'general contractor near me',
    })

    expect(facts).toEqual({
      rating: 4.6,
      reviewCount: 128,
      primaryType: 'General Contractor',
      categories: ['shopping_mall', 'point_of_interest'],
      mapsUri: 'https://maps.google.com/?cid=123',
    })
    expect(hasGbp(facts)).toBe(true)
  })

  it('treats an empty string everywhere and an empty array as missing', () => {
    const facts = gbpFacts({
      rating: null,
      user_rating_count: null,
      gbp_primary_type: '',
      gbp_categories: [],
      google_maps_uri: '',
    })

    expect(facts).toEqual({
      rating: null,
      reviewCount: null,
      primaryType: null,
      categories: [],
      mapsUri: null,
    })
    expect(hasGbp(facts)).toBe(false)
  })

  it('keeps a profile that only has categories', () => {
    const facts = gbpFacts({
      rating: null,
      gbp_primary_type: '   ',
      gbp_categories: ['plumber'],
      google_maps_uri: '',
    })

    expect(facts.primaryType).toBeNull()
    expect(facts.categories).toEqual(['plumber'])
    expect(hasGbp(facts)).toBe(true)
  })

  it('says nothing is on file when every field is missing', () => {
    expect(hasGbp(gbpFacts({}))).toBe(false)
    expect(hasGbp(gbpFacts({ gbp_categories: ['', '  '] }))).toBe(false)
  })

  it('counts a zero rating as present and keeps a real review count', () => {
    const facts = gbpFacts({ rating: 0, user_rating_count: 3 })

    expect(facts.rating).toBe(0)
    expect(facts.reviewCount).toBe(3)
    expect(hasGbp(facts)).toBe(true)
  })

  it('only accepts an http(s) maps link', () => {
    expect(gbpFacts({ google_maps_uri: 'javascript:alert(1)' }).mapsUri).toBeNull()
    expect(gbpFacts({ google_maps_uri: 'ftp://maps.example' }).mapsUri).toBeNull()
    expect(gbpFacts({ google_maps_uri: 'not a url' }).mapsUri).toBeNull()
    expect(gbpFacts({ google_maps_uri: 'http://maps.example' }).mapsUri).toBe(
      'http://maps.example',
    )
  })
})
