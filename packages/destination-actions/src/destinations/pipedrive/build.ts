import type { RequestClient } from '@segment/actions-core'
import type { EntitySpec } from './entities'
import { hasValue } from './normalise'
import { resolveOptionValue } from './options'
import { convertCustomValue } from './v2/convert'
import { FieldDefinitions, getDefinitions } from './v2/definitions'

export interface BuildInput {
  spec: EntitySpec
  payload: object
  custom?: Record<string, unknown>
  match?: { key: string; value: unknown }
  isUpdate: boolean
  request: RequestClient
  domain: string
}

type Version = 1 | 2

async function convertFields(
  { spec, isUpdate }: BuildInput,
  payload: Record<string, unknown>,
  version: Version,
  getDefs: () => Promise<FieldDefinitions | null>
): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(spec.fields)) {
    let value = payload[key]
    if (value === undefined) continue
    if (field.createOnly && isUpdate) continue
    if (field.supersededBy?.some((other) => hasValue(payload[other]))) continue
    if (field.option) value = await resolveOptionValue(value, field.option, getDefs)
    const convert = version === 2 ? field.v2 : field.v1
    if (convert && value !== undefined) value = convert(value)
    if (value === undefined) continue
    out[(version === 2 ? field.v2Key : field.v1Key) ?? key] = value
  }
  return out
}

function lazyDefinitions(input: BuildInput): () => Promise<FieldDefinitions | null> {
  let pending: Promise<FieldDefinitions | null> | undefined
  return () => (pending ??= getDefinitions(input.request, input.domain, input.spec.kind))
}

export async function buildV1(input: BuildInput): Promise<Record<string, unknown>> {
  const typed = await convertFields(input, input.payload as Record<string, unknown>, 1, lazyDefinitions(input))
  const body: Record<string, unknown> = { ...typed }
  if (input.match) Object.assign(body, { [input.match.key]: input.match.value })
  for (const [key, value] of Object.entries(input.custom ?? {})) {
    if (!(key in typed)) body[key] = value
  }
  return body
}

export async function buildV2(input: BuildInput): Promise<Record<string, unknown>> {
  const getDefs = lazyDefinitions(input)
  let payload = { ...(input.payload as Record<string, unknown>) }
  let custom = { ...(input.custom ?? {}) }

  if (input.spec.hoist) ({ payload, custom } = input.spec.hoist(payload, custom))

  if (input.match && input.match.key !== 'id') {
    const { key, value } = input.match
    if (input.spec.kind === 'person' && key === 'email') payload.emails = [{ value, primary: true }]
    else if (input.spec.kind === 'person' && key === 'phone') payload.phones = [{ value, primary: true }]
    else if (key in input.spec.fields) payload[key] = value
    else custom[key] = value
  }

  const body = await convertFields(input, payload, 2, getDefs)

  const customOut: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(custom)) {
    if (value === undefined) continue
    if (value === null) {
      customOut[key] = null
      continue
    }
    const definition = (await getDefs())?.get(key)
    const converted = definition ? convertCustomValue(definition, value) : value
    if (converted !== undefined) customOut[key] = converted
  }
  if (Object.keys(customOut).length > 0) body.custom_fields = customOut

  return body
}
