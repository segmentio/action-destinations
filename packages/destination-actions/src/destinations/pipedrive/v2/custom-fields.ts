import { LRUCache } from 'lru-cache'
import type PipedriveClientV2 from '../pipedriveApi/v2/pipedrive-client'
import type { Field, FieldEntity, FieldOption } from '../pipedriveApi/v2/types'
import { toInteger } from './shared-functions'

type CustomFields = Record<string, unknown>

const DROP = Symbol('drop')
const CACHE_TTL_MS = 5 * 60 * 1000

const fieldsCache = new LRUCache<string, Field[]>({ max: 5000, ttl: CACHE_TTL_MS })

export async function fetchAndCoerceCustomFieldsV2(
  client: PipedriveClientV2,
  domain: string,
  entity: FieldEntity,
  customFields?: CustomFields
): Promise<CustomFields | undefined> {
  if (!customFields || Object.keys(customFields).length === 0) return undefined

  const cacheKey = `${domain}:${entity}`
  let fields = fieldsCache.get(cacheKey)
  if (!fields) {
    fields = await client.getFields(entity)
    fieldsCache.set(cacheKey, fields)
  }

  const values = coerceCustomFields(customFields, fields)
  return Object.keys(values).length > 0 ? values : undefined
}

export function coerceCustomFields(input: CustomFields, fields: Field[]): CustomFields {
  const byCode = new Map(fields.map((field) => [field.field_code, field]))
  const siblingKeys = new Set(fields.flatMap(getSiblingKeys))
  const values: CustomFields = {}

  for (const [key, value] of Object.entries(input)) {
    if (siblingKeys.has(key)) continue
    const field = byCode.get(key)
    if (!field) {
      values[key] = value
      continue
    }
    // Standard fields, such as 'update_time', cannot be written through custom_fields.
    if (!field.is_custom_field) continue
    // Like v1: '' clears the field, the same as null.
    if (value === '' || value === null) {
      values[key] = null
      continue
    }
    const converted = coerceValue(field, value, input)
    if (converted !== DROP) values[key] = converted
  }

  return values
}

// v1 takes some parts of a field as flat keys, such as '<code>_timezone_id'. v2 takes them in the field's object.
function getSiblingKeys(field: Field): string[] {
  if (field.field_type === 'time') {
    return [`${field.field_code}_timezone_id`, `${field.field_code}_timezone_name`]
  }
  if (field.field_type === 'monetary') {
    return [`${field.field_code}_currency`]
  }
  if (field.field_type === 'daterange') {
    return [`${field.field_code}_until`]
  }
  if (field.field_type === 'timerange') {
    return [`${field.field_code}_until`, `${field.field_code}_timezone_id`, `${field.field_code}_timezone_name`]
  }
  if (field.field_type === 'address') {
    return [
      `${field.field_code}_subpremise`,
      `${field.field_code}_street_number`,
      `${field.field_code}_route`,
      `${field.field_code}_sublocality`,
      `${field.field_code}_locality`,
      `${field.field_code}_admin_area_level_1`,
      `${field.field_code}_admin_area_level_2`,
      `${field.field_code}_country`,
      `${field.field_code}_postal_code`,
      `${field.field_code}_formatted_address`
    ]
  }
  return []
}

function coerceValue(field: Field, value: unknown, input: CustomFields): unknown {
  const VARCHAR_MAX_LENGTH = 255
  const TEXT_MAX_LENGTH = 65535
  const options = field.options ?? []
  switch (field.field_type) {
    case 'varchar':
    case 'varchar_auto':
      return toText(value, VARCHAR_MAX_LENGTH)
    case 'text':
      return toText(value, TEXT_MAX_LENGTH)
    case 'double':
      return toNumber(value)
    case 'phone':
      return toPhone(value)
    case 'enum':
      return toOptionId(value, options)
    case 'set':
      return toOptionIds(value, options)
    case 'user':
    case 'people':
    case 'org':
      return toRecordId(value)
    case 'time':
      return toTime(value, input[`${field.field_code}_timezone_id`], input[`${field.field_code}_timezone_name`])
    case 'date':
      return toDate(value)
    case 'monetary':
      return toMonetary(value, input[`${field.field_code}_currency`])
    case 'daterange':
      return toDateRange(value, input[`${field.field_code}_until`])
    case 'timerange':
      return toTimeRange(
        value,
        input[`${field.field_code}_until`],
        input[`${field.field_code}_timezone_id`],
        input[`${field.field_code}_timezone_name`]
      )
    case 'address':
      return toAddress(
        value,
        input[`${field.field_code}_subpremise`],
        input[`${field.field_code}_street_number`],
        input[`${field.field_code}_route`],
        input[`${field.field_code}_sublocality`],
        input[`${field.field_code}_locality`],
        input[`${field.field_code}_admin_area_level_1`],
        input[`${field.field_code}_admin_area_level_2`],
        input[`${field.field_code}_country`],
        input[`${field.field_code}_postal_code`],
        input[`${field.field_code}_formatted_address`]
      )
    default:
      return value
  }
}

function toText(value: unknown, maxLength: number): string | typeof DROP {
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'string') return value.slice(0, maxLength)
  return DROP
}

// ' 42 ' -> 42, '1e3' -> 1000, '1,234' -> DROP, '42abc' -> DROP
function toNumber(value: unknown): number | typeof DROP {
  if (typeof value === 'number') return value
  if (typeof value !== 'string' || value.trim() === '') return DROP
  const number = Number(value)
  return Number.isFinite(number) ? number : DROP
}

function toPhone(value: unknown): string | typeof DROP {
  const PHONE_MAX_LENGTH = 255
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.slice(0, PHONE_MAX_LENGTH)
  return DROP
}

function toOptionId(value: unknown, options: FieldOption[]): number | typeof DROP {
  if (Array.isArray(value)) return value.length === 1 ? toOptionId(value[0], options) : DROP
  const byLabel = options.find((item) => item.label === String(value))
  if (byLabel) return byLabel.id
  // With labels such as '10', an input such as '8' could be a label or an id, so ids are not tried.
  const hasNumericLabels = options.some((item) => toInteger(item.label) !== undefined)
  if (hasNumericLabels) return DROP
  const id = toInteger(value)
  return options.find((item) => item.id === id)?.id ?? DROP
}

function toOptionIds(value: unknown, options: FieldOption[]): number[] | null | typeof DROP {
  if (Array.isArray(value) && value.length === 0) return null

  // 'Alpha, Beta' -> ['Alpha', 'Beta'], but a label with a comma, such as 'Red, Blue', is not split.
  let items: unknown[]
  if (Array.isArray(value)) {
    items = value
  } else if (typeof value === 'string' && !options.some((item) => item.label === value)) {
    items = value.split(',').map((item) => item.trim())
  } else {
    items = [value]
  }

  const ids: number[] = []
  for (const item of items) {
    const id = toOptionId(item, options)
    // Like v1: one unknown item drops the whole value.
    if (id === DROP) return DROP
    ids.push(id)
  }
  return [...new Set(ids)]
}

/*
 * The id of a linked user, person or organization: 42 or '42' -> 42. Names are dropped:
 * v1 created a new person from a name, and found or created an organization by name.
 */
function toRecordId(value: unknown): number | typeof DROP {
  return toInteger(value) ?? DROP
}

/*
 * Expects: value = a time such as '10:30', '10:30:15' or '2:00 pm'; timezoneId = a Pipedrive time zone id;
 * timezoneName = an IANA name such as 'America/Los_Angeles'.
 * Returns: { value: '10:30', timezone_name: 'America/Los_Angeles' }. v2 rejects both time zone keys together,
 * so the name wins over the id. DROP if value is not a valid time, because v2 stores '00:00:00' for it.
 */
function toTime(value: unknown, timezoneId: unknown, timezoneName: unknown): CustomFields | typeof DROP {
  // hours:minutes, optional :seconds and AM/PM: '9:05', '10:30:15', '10:30 pm'. The ranges are checked below.
  const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AaPp][Mm]))?$/
  if (typeof value !== 'string') return DROP
  const time = value.trim()
  const match = TIME_PATTERN.exec(time)
  if (!match) return DROP
  const [, hours, minutes, seconds = '0', period] = match
  const maxHours = period ? 12 : 23
  if (Number(hours) > maxHours || Number(minutes) > 59 || Number(seconds) > 59) return DROP

  const name = typeof timezoneName === 'string' ? timezoneName.trim() : ''
  if (name !== '') return { value: time, timezone_name: name }
  const id = toInteger(timezoneId)
  if (id !== undefined) return { value: time, timezone_id: id }
  return { value: time }
}

/*
 * v2 accepts only 'YYYY-MM-DD'. Like v1, the text is read as a date and its UTC date is sent:
 * '2024-03-15T23:30:00-05:00' -> '2024-03-16', '03/15/2024' -> '2024-03-15'.
 * Text with only digits is dropped: it is an epoch, or JS reads it as a year ('42' -> 2042-01-01).
 */
function toDate(value: unknown): string | typeof DROP {
  if (typeof value !== 'string' || /^\s*\d+\s*$/.test(value)) return DROP
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return DROP
  return date.toISOString().slice(0, 10)
}

/*
 * Expects: value = a number or numeric text; currency = the '<code>_currency' input, such as ' usd '.
 * Returns: { value: 42, currency: 'USD' }, without currency if it is not text. DROP if value is not a number.
 */
function toMonetary(value: unknown, currency: unknown): CustomFields | typeof DROP {
  const amount = toNumber(value)
  if (amount === DROP) return DROP
  return {
    value: amount,
    ...(typeof currency === 'string' && currency.trim() !== '' ? { currency: currency.trim().toUpperCase() } : {})
  }
}

/*
 * Expects: value = the start date; until = the '<code>_until' input. Both in a format that toDate reads.
 * Returns: { value: '2024-03-15', until: '2024-03-20' }, without until if until is missing, null or ''.
 * DROP if the start or the until date cannot be read.
 */
function toDateRange(value: unknown, until: unknown): CustomFields | typeof DROP {
  const start = toDate(value)
  if (start === DROP) return DROP
  if (until === undefined || until === null || until === '') return { value: start }
  const end = toDate(until)
  if (end === DROP) return DROP
  return { value: start, until: end }
}

/*
 * Expects: value = the start time; until = the '<code>_until' input. Both in a format that toTime reads.
 * timezoneId and timezoneName are the same as for toTime.
 * Returns: { value: '22:00', until: '06:00', timezone_name: 'Europe/Dublin' }, without until if until is missing,
 * null or ''. An until before the start is an overnight range. DROP if the start or the until time is not valid.
 */
function toTimeRange(
  value: unknown,
  until: unknown,
  timezoneId: unknown,
  timezoneName: unknown
): CustomFields | typeof DROP {
  const start = toTime(value, timezoneId, timezoneName)
  if (start === DROP) return DROP
  if (until === undefined || until === null || until === '') return start
  const end = toTime(until, undefined, undefined)
  if (end === DROP) return DROP
  return { ...start, until: end.value }
}

/*
 * Expects: value = the address text, such as 'Dublin, Ireland'; the other parameters = the '<code>_<part>' inputs,
 * such as '<code>_locality'. Text and numbers are accepted.
 * Returns: { value: 'Dublin, Ireland', locality: 'Dublin' }, with only the parts that are text or numbers.
 * DROP if value is not text or a number, because v2 rejects parts without a value.
 * Pipedrive geocodes the value and then replaces the parts with its result, if the geocode works.
 */
function toAddress(
  value: unknown,
  subpremise: unknown,
  streetNumber: unknown,
  route: unknown,
  sublocality: unknown,
  locality: unknown,
  adminAreaLevel1: unknown,
  adminAreaLevel2: unknown,
  country: unknown,
  postalCode: unknown,
  formattedAddress: unknown
): CustomFields | typeof DROP {
  function toAddressText(item: unknown): string | undefined {
    if (typeof item === 'number' && Number.isFinite(item)) return String(item)
    if (typeof item === 'string' && item !== '') return item
    return undefined
  }

  const address = toAddressText(value)
  if (address === undefined) return DROP
  const parts = {
    subpremise,
    street_number: streetNumber,
    route,
    sublocality,
    locality,
    admin_area_level_1: adminAreaLevel1,
    admin_area_level_2: adminAreaLevel2,
    country,
    postal_code: postalCode,
    formatted_address: formattedAddress
  }
  const result: CustomFields = { value: address }
  for (const [part, partValue] of Object.entries(parts)) {
    const text = toAddressText(partValue)
    if (text !== undefined) result[part] = text
  }
  return result
}
