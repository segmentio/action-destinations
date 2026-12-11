import type { CTHookContext } from '../../../lib/component-test/types'
import { VERSIONS, customMatchValue, deletePersonsWhere } from '../createUpdatePerson/__component-test__/helpers'

type FieldName =
  | 'text'
  | 'number'
  | 'date'
  | 'option'
  | 'phone'
  | 'autocomplete'
  | 'largeText'
  | 'monetary'
  | 'multipleOptions'
  | 'user'
  | 'organization'
  | 'person'
  | 'time'
  | 'timeRange'
  | 'dateRange'
  | 'address'

interface FieldSpec {
  name: string
  field_type: string
  options?: { label: string }[]
}

interface PersonField {
  key: string
  name: string
  field_type: string
  options?: { id: number; label: string }[]
}

const SPECS: Record<FieldName, FieldSpec> = {
  text: { name: 'CT Text', field_type: 'varchar' },
  number: { name: 'CT Number', field_type: 'double' },
  date: { name: 'CT Date', field_type: 'date' },
  option: { name: 'CT Option', field_type: 'enum', options: [{ label: 'Alpha' }, { label: 'Beta' }] },
  phone: { name: 'CT Phone', field_type: 'phone' },
  autocomplete: { name: 'CT Autocomplete', field_type: 'varchar_auto' },
  largeText: { name: 'CT Large Text', field_type: 'text' },
  monetary: { name: 'CT Monetary', field_type: 'monetary' },
  multipleOptions: {
    name: 'CT Multiple Options',
    field_type: 'set',
    options: [{ label: 'Gamma' }, { label: 'Delta' }]
  },
  user: { name: 'CT User', field_type: 'user' },
  organization: { name: 'CT Organization', field_type: 'org' },
  person: { name: 'CT Linked Person', field_type: 'people' },
  time: { name: 'CT Time', field_type: 'time' },
  timeRange: { name: 'CT Time Range', field_type: 'timerange' },
  dateRange: { name: 'CT Date Range', field_type: 'daterange' },
  address: { name: 'CT Address', field_type: 'address' }
}

export const CUSTOM_FIELDS: Record<FieldName, string> = {
  text: '',
  number: '',
  date: '',
  option: '',
  phone: '',
  autocomplete: '',
  largeText: '',
  monetary: '',
  multipleOptions: '',
  user: '',
  organization: '',
  person: '',
  time: '',
  timeRange: '',
  dateRange: '',
  address: ''
}

export const OPTION_IDS: Record<string, number> = {}

// Suites run in parallel. They share one lookup, so they do not create the same field twice.
let customFieldsReady: Promise<void> | undefined

export async function ensurePersonCustomFieldsHook(ctx: CTHookContext): Promise<Record<string, never>> {
  customFieldsReady ??= loadPersonCustomFields(ctx)
  await customFieldsReady
  return {}
}

async function loadPersonCustomFields(ctx: CTHookContext): Promise<void> {
  const url = `https://${ctx.settings.domain}.pipedrive.com/api/v1/personFields`
  const existing = await ctx.request<{ data: PersonField[] | null }>(url, { searchParams: { limit: '500' } })
  const fields = existing.data.data ?? []
  for (const [key, spec] of Object.entries(SPECS) as [FieldName, FieldSpec][]) {
    let field = fields.find((f) => f.name === spec.name && f.field_type === spec.field_type)
    if (!field) {
      const created = await ctx.request<{ data: PersonField }>(url, { method: 'POST', json: spec })
      field = created.data.data
    }
    CUSTOM_FIELDS[key] = field.key
    for (const option of field.options ?? []) OPTION_IDS[option.label] = option.id
  }
}

export async function deletePersonCustomMatchesHook(ctx: CTHookContext): Promise<void> {
  if (!CUSTOM_FIELDS.text) return
  for (const version of VERSIONS) await deletePersonsWhere(ctx, CUSTOM_FIELDS.text, customMatchValue(version))
}
