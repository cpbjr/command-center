// The short human code for a project: P13 for project id 13. Display only.
//
// Projects carry only a numeric id today, so the code is derived here and never
// stored. A bad or missing id returns an empty string so a row can never print
// PNaN on screen.

export function projectCode(id: number | string | null | undefined): string {
  if (id === null || id === undefined) return ''
  if (typeof id !== 'number' && typeof id !== 'string') return ''

  const raw = typeof id === 'string' ? id.trim() : id
  if (raw === '') return ''

  const value = Number(raw)
  if (!Number.isFinite(value)) return ''

  const integer = Math.trunc(value)
  if (integer < 0) return ''

  return `P${integer}`
}
