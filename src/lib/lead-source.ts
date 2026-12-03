// The lead_source picklist. Kept in one place so the detail field, the list
// filter and the database constraint cannot drift apart.
//
// These six values mirror wpa_businesses_lead_source_check (migration
// 20261202610000_d8_lead_source_picklist.sql). Null is allowed and means the
// origin is honestly unknown; the app represents it as an empty string in a
// select and saves it back as null.

export const LEAD_SOURCE_VALUES = [
  'saw_in_person',
  'referral',
  'maps_scan',
  'event',
  'inbound',
  'existing_relationship',
] as const

export type LeadSource = (typeof LEAD_SOURCE_VALUES)[number]

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  saw_in_person: 'Saw in person',
  referral: 'Referral',
  maps_scan: 'Maps scan',
  event: 'Event',
  inbound: 'Inbound',
  existing_relationship: 'Existing relationship',
}
