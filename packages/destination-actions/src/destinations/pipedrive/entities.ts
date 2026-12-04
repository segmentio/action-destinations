import type { OptionSpec } from './options'
import type { EntityKind } from './v2/definitions'
import { addressText, normaliseContacts } from './normalise'
import { toV1Address, toV1Contacts, toV1DateTime } from './v1/convert'
import { toBoolean, toDateOnly, toInteger, toNumber, toRfc3339, toText } from './v2/convert'
import { hoistPersonKeys } from './v2/hoist'

export interface FieldSpec {
  v1Key?: string
  v2Key?: string
  v1?: (value: unknown) => unknown
  v2?: (value: unknown) => unknown
  createOnly?: boolean
  supersededBy?: string[]
  option?: OptionSpec
}

type Hoist = (
  payload: Record<string, unknown>,
  custom: Record<string, unknown>
) => { payload: Record<string, unknown>; custom: Record<string, unknown> }

export interface EntitySpec {
  kind: EntityKind
  v2Path: 'persons' | 'organizations' | 'deals' | 'activities'
  fields: Record<string, FieldSpec>
  hoist?: Hoist
}

const v2Address = (value: unknown) => {
  const text = addressText(value)
  return text ? { value: text } : undefined
}

const single = (definition: string): OptionSpec => ({ definition, multiple: false })
const multiple = (definition: string): OptionSpec => ({ definition, multiple: true })

const text: FieldSpec = { v2: toText }
const integer: FieldSpec = { v2: toInteger }
const visibleTo: FieldSpec = { v2: toInteger }
const addTime: FieldSpec = { createOnly: true, v2: toRfc3339, v1: (value) => `${value}` }

export const personSpec: EntitySpec = {
  kind: 'person',
  v2Path: 'persons',
  hoist: hoistPersonKeys,
  fields: {
    name: { v2: toText, supersededBy: ['first_name', 'last_name'] },
    email: { v2Key: 'emails', v2: normaliseContacts, supersededBy: ['emails'] },
    phone: { v2Key: 'phones', v2: normaliseContacts, supersededBy: ['phones'] },
    emails: { v1Key: 'email', v1: toV1Contacts, v2: normaliseContacts },
    phones: { v1Key: 'phone', v1: toV1Contacts, v2: normaliseContacts },
    first_name: text,
    last_name: text,
    job_title: text,
    notes: text,
    birthday: { v2: toDateOnly },
    postal_address: { v1: toV1Address, v2: v2Address },
    marketing_status: text,
    label_ids: { option: multiple('label_ids') },
    org_id: integer,
    owner_id: integer,
    visible_to: visibleTo,
    add_time: addTime
  }
}

export const organizationSpec: EntitySpec = {
  kind: 'organization',
  v2Path: 'organizations',
  fields: {
    name: text,
    address: { v1: toV1Address, v2: v2Address },
    annual_revenue: { option: single('annual_revenue') },
    employee_count: integer,
    industry: { option: single('industry') },
    label_ids: { option: multiple('label_ids') },
    linkedin: text,
    owner_id: integer,
    website: text,
    visible_to: visibleTo,
    add_time: addTime
  }
}

export const dealSpec: EntitySpec = {
  kind: 'deal',
  v2Path: 'deals',
  fields: {
    title: text,
    value: { v2: toNumber },
    currency: text,
    stage_id: integer,
    status: text,
    expected_close_date: { v2: toDateOnly },
    probability: { createOnly: true, v2: toNumber },
    lost_reason: text,
    visible_to: visibleTo,
    add_time: addTime,
    person_id: integer,
    org_id: integer,
    owner_id: { v1Key: 'user_id', v2: toInteger },
    pipeline_id: integer,
    channel: { option: single('channel') },
    channel_id: text,
    close_time: { v1: toV1DateTime, v2: toRfc3339 },
    lost_time: { v1: toV1DateTime, v2: toRfc3339 },
    won_time: { v1: toV1DateTime, v2: toRfc3339 },
    is_archived: { v2: toBoolean },
    label_ids: { v1Key: 'label', option: multiple('label') }
  }
}

export const activitySpec: EntitySpec = {
  kind: 'activity',
  v2Path: 'activities',
  fields: {
    subject: text,
    type: text,
    public_description: text,
    note: text,
    due_date: { v2: toDateOnly },
    due_time: text,
    duration: text,
    done: { v2: toBoolean },
    deal_id: integer,
    org_id: integer,
    person_id: {
      v2Key: 'participants',
      v2: (value) => (toInteger(value) ? [{ person_id: toInteger(value), primary: true }] : undefined)
    },
    add_time: { createOnly: true, v1: toV1DateTime, v2: toRfc3339 },
    lead_id: { createOnly: true, v2: toText },
    busy: { v1Key: 'busy_flag', v2: toBoolean },
    marked_as_done_time: { v1: toV1DateTime, v2: toRfc3339 },
    owner_id: { v1Key: 'user_id', v2: toInteger },
    priority: { option: single('priority') }
  }
}
