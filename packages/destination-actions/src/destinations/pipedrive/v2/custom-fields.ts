import { LRUCache } from 'lru-cache'
import type PipedriveClientV2 from '../pipedriveApi/v2/pipedrive-client'
import type { Field, FieldEntity, FieldOption } from '../pipedriveApi/v2/types'
import { toInteger } from './shared-functions'

type CustomFields = Record<string, unknown>

const DROP = Symbol('drop')
const CACHE_TTL_MS = 5 * 60 * 1000
const PHONE_MAX_LENGTH = 255
const VARCHAR_MAX_LENGTH = 255
const TEXT_MAX_LENGTH = 65535
// hours:minutes, optional :seconds and AM/PM: '9:05', '10:30:15', '10:30 pm'. toTime checks the ranges.
const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AaPp][Mm]))?$/

const fieldsCache = new LRUCache<string, Field[]>({ max: 5000, ttl: CACHE_TTL_MS })

export async function convertCustomFieldsV2(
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

  const values = convertCustomFields(customFields, fields)
  return Object.keys(values).length > 0 ? values : undefined
}

export function convertCustomFields(input: CustomFields, fields: Field[]): CustomFields {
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
    // Like v1: '' clears the field, the same as null.
    if (value === '' || value === null) {
      values[key] = null
      continue
    }
    const converted = convertValue(field, value, input)
    if (converted !== DROP) values[key] = converted
  }

  return values
}

// v1 takes some parts of a field as flat keys, such as '<code>_timezone_id'. v2 takes them in the field's object.
function getSiblingKeys(field: Field): string[] {
  if (field.field_type === 'time') {
    return [`${field.field_code}_timezone_id`, `${field.field_code}_timezone_name`]
  }
  return []
}

function convertValue(field: Field, value: unknown, input: CustomFields): unknown {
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
      return toUserId(value)
    case 'time':
      return toTime(value, input[`${field.field_code}_timezone_id`], input[`${field.field_code}_timezone_name`])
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

function toUserId(value: unknown): number | typeof DROP {
  return toInteger(value) ?? DROP
}

// v2 stores '00:00:00' for a time it cannot read, so only known formats are sent: '10:30', '10:30:00', '10:30 PM'.
function toTime(value: unknown, timezoneId: unknown, timezoneName: unknown): CustomFields | typeof DROP {
  if (typeof value !== 'string') return DROP
  const time = value.trim()
  const match = TIME_PATTERN.exec(time)
  if (!match) return DROP
  const [, hours, minutes, seconds = '0', period] = match
  const maxHours = period ? 12 : 23
  if (Number(hours) > maxHours || Number(minutes) > 59 || Number(seconds) > 59) return DROP

  const id = toInteger(timezoneId)
  return {
    value: time,
    ...(id !== undefined ? { timezone_id: id } : {}),
    ...(typeof timezoneName === 'string' && timezoneName !== '' ? { timezone_name: timezoneName } : {})
  }
}
