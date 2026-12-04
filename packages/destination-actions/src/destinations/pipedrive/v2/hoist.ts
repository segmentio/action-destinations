import { hasValue } from '../normalise'

const SAME_KEY = ['job_title', 'marketing_status', 'org_id', 'first_name', 'last_name']

// Customers used to send these standard Person keys inside custom_fields.
// On API v2 they must be top-level, so they are moved out. A dedicated field set on the
// same event wins. Every other key in custom_fields stays a custom field.
export function hoistPersonKeys(
  payload: Record<string, unknown>,
  custom: Record<string, unknown>
): { payload: Record<string, unknown>; custom: Record<string, unknown> } {
  const hoisted = { ...payload }
  const remaining = { ...custom }

  for (const key of SAME_KEY) {
    if (!(key in remaining)) continue
    const value = remaining[key]
    delete remaining[key]
    if (hoisted[key] === undefined && hasValue(value)) hoisted[key] = value
  }

  if ('label' in remaining) {
    const value = remaining.label
    delete remaining.label
    if (!hasValue(hoisted.label_ids) && hasValue(value)) hoisted.label_ids = value
  }

  return { payload: hoisted, custom: remaining }
}
