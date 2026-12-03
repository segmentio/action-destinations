import type { RequestClient } from '@segment/actions-core'
import type { ActionHookDefinition, ActionHookResponse } from '@segment/actions-core/destination-kit'
import type { DependsOnConditions } from '@segment/actions-core/destination-kit/types'
import type { Settings } from '../generated-types'
import {
  ControlPlaneError,
  ERROR_CODES,
  EventSchema,
  EventSchemaIdentifier,
  EventSchemaProperty,
  IdentifierDataType,
  PropertyDataType,
  attachSchemaVersion,
  createEventSchema,
  detachSchemaVersion,
  fetchEventSchema,
  listAttachments,
  listEventSchemas,
  updateEventSchema
} from './schema-client'

export interface SchemaHookOutputs {
  schemaId: string
  schemaName: string
  schemaVersion: number
  /** JSON-encoded string[] of the attached version's property keys. */
  propertyKeys: string
  /** JSON-encoded string[] of the attached version's identifier keys. */
  identifierKeys: string
  /** JSON-encoded Record<key, { dataType, isRequired }> of the attached version's properties. */
  propertySpecs: string
}

interface SchemaHookInputs {
  operation: 'create' | 'select' | 'update'
  schemaId?: string
  eventName?: string
  description?: string
  schemaIdentifiers?: { key: string; dataType: IdentifierDataType }[]
  schemaProperties?: { key: string; dataType: PropertyDataType; isRequired?: boolean; description?: string }[]
}

const isOperation = (...ops: string[]): DependsOnConditions => ({
  match: 'any',
  conditions: ops.map((op) => ({ fieldKey: 'operation', operator: 'is', value: op }))
})
const CREATE = isOperation('create')
const SELECT_OR_UPDATE = isOperation('select', 'update')
const CREATE_OR_UPDATE = isOperation('create', 'update')

const PROPERTY_TYPES: PropertyDataType[] = ['STRING', 'NUMBER', 'BOOLEAN', 'OBJECT', 'ARRAY', 'DATE']

export const schemaHook: ActionHookDefinition<Settings, any, any, any, any> = {
  label: 'Create, Select or Update Event Schema',
  description:
    'Connect this mapping to a Twilio event schema and attach it to your Event Producer. Each mapping owns one schema: a schema already used by another mapping (shown as "in use") cannot be selected or updated here. Schemas and versions count toward Twilio limits and cannot be deleted.',
  inputFields: {
    operation: {
      label: 'Operation',
      description:
        'Create a new schema, select an existing one, or add properties to an existing one (creates a new version, attaches it, then detaches the old version).',
      type: 'string',
      required: true,
      choices: [
        { label: 'Create a new event schema', value: 'create' },
        { label: 'Select an existing event schema', value: 'select' },
        { label: 'Add properties to an existing event schema', value: 'update' }
      ]
    },
    schemaId: {
      label: 'Event Schema',
      description: 'The existing event schema to use.',
      type: 'string',
      required: SELECT_OR_UPDATE,
      depends_on: SELECT_OR_UPDATE,
      dynamic: async (request, { settings }) => {
        try {
          const schemas = await listEventSchemas(request, settings)
          const inUse = await attachedSchemaIds(request, settings).catch(() => new Set<string>())
          return {
            choices: schemas
              .filter((s) => s.definition?.type === 'CUSTOM_SCHEMA')
              .map((s) => ({
                label: `${s.definition.eventName} (v${s.version})${
                  inUse.has(s.schemaId) ? ' — in use by a mapping' : ''
                }`,
                value: s.schemaId
              }))
          }
        } catch (error) {
          return { choices: [], error: { message: errorMessage(error), code: 'FETCH_SCHEMAS_FAILED' } }
        }
      }
    },
    eventName: {
      label: 'Event Name',
      description:
        'The schema name. Events are sent with this name, and it must be unique in your Twilio account (case-insensitive). Usually the Segment event name, e.g. "Product Viewed".',
      type: 'string',
      required: CREATE,
      depends_on: CREATE
    },
    description: {
      label: 'Description',
      description: 'What this event represents.',
      type: 'string',
      depends_on: CREATE
    },
    // Named apart from the action's identifiers/properties fields: same-named hook inputs show the
    // action field's mapping in the hook form.
    schemaIdentifiers: {
      label: 'Schema Identifiers',
      description:
        'The identifiers events carry (1 to 5), e.g. email, phone or userId. Keys must match the identity resolution settings of the profile stores that subscribe to your producer.',
      type: 'object',
      multiple: true,
      defaultObjectUI: 'arrayeditor',
      required: CREATE,
      depends_on: CREATE,
      properties: {
        key: { label: 'Key', description: 'The identifier key.', type: 'string' },
        dataType: {
          label: 'Data Type',
          description: 'The identifier value type.',
          type: 'string',
          choices: ['STRING', 'NUMBER']
        }
      }
    },
    schemaProperties: {
      label: 'Schema Properties',
      description:
        'The event properties (up to 50). When adding properties to an existing schema, list only the new ones; they must be optional so in-flight events keep validating.',
      type: 'object',
      multiple: true,
      defaultObjectUI: 'arrayeditor',
      required: isOperation('update'),
      depends_on: CREATE_OR_UPDATE,
      properties: {
        key: { label: 'Key', description: 'The property key.', type: 'string' },
        dataType: {
          label: 'Data Type',
          description: 'The property value type.',
          type: 'string',
          choices: PROPERTY_TYPES
        },
        isRequired: {
          label: 'Required',
          description: 'Whether every event must carry this property.',
          type: 'boolean'
        },
        description: { label: 'Description', description: 'What this property represents.', type: 'string' }
      }
    }
  },
  outputTypes: {
    schemaId: { label: 'Schema ID', description: 'The event schema ID.', type: 'string', required: true },
    schemaName: { label: 'Schema Name', description: 'The event schema name.', type: 'string', required: true },
    schemaVersion: {
      label: 'Schema Version',
      description: 'The schema version attached to the producer.',
      type: 'number',
      required: true
    },
    propertyKeys: {
      label: 'Property Keys',
      description: 'JSON-encoded list of the schema version property keys.',
      type: 'string',
      required: true
    },
    identifierKeys: {
      label: 'Identifier Keys',
      description: 'JSON-encoded list of the schema version identifier keys.',
      type: 'string',
      required: true
    },
    propertySpecs: {
      label: 'Property Specs',
      description: 'JSON-encoded map of the schema version properties to their data type and required flag.',
      type: 'string',
      required: true
    }
  },
  performHook: async (request, { settings, hookInputs, hookOutputs }) => {
    const ownSchemaId = (hookOutputs as any)?.onMappingSave?.outputs?.schemaId as string | undefined
    return runSchemaHook(request, settings, (hookInputs ?? {}) as SchemaHookInputs, ownSchemaId)
  }
}

/**
 * Each mapping owns one schema. A hook can't see the destination's other mappings, so a schema
 * attached to the producer counts as owned by some mapping; ownSchemaId (this mapping's last
 * saved output) is the one attached schema this mapping may still select or update.
 */
export async function runSchemaHook(
  request: RequestClient,
  settings: Settings,
  inputs: SchemaHookInputs,
  ownSchemaId?: string
): Promise<ActionHookResponse<SchemaHookOutputs>> {
  const producerId = settings.producerId
  if (!producerId) {
    return hookError('Set the Event Producer ID in the destination settings first.', 'MISSING_PRODUCER_ID')
  }
  try {
    if ((inputs.operation === 'select' || inputs.operation === 'update') && inputs.schemaId) {
      if (inputs.schemaId !== ownSchemaId && (await attachedSchemaIds(request, settings)).has(inputs.schemaId)) {
        return hookError(
          'This event schema is already used by another mapping. Each mapping needs its own schema: create a new one instead.',
          'SCHEMA_IN_USE'
        )
      }
    }

    let result: ActionHookResponse<SchemaHookOutputs>
    switch (inputs.operation) {
      case 'create':
        result = await createAndAttach(request, settings, producerId, inputs)
        break
      case 'select':
        result = await selectAndAttach(request, settings, producerId, inputs)
        break
      case 'update':
        result = await updateAndReattach(request, settings, producerId, inputs)
        break
      default:
        return hookError('Choose an operation: create, select or update.', 'INVALID_OPERATION')
    }

    // Switched to a different schema: detach the old one so other mappings can use it.
    const newSchemaId = result.savedData?.schemaId
    if (ownSchemaId && newSchemaId && newSchemaId !== ownSchemaId) {
      const warning = await releaseSchema(request, settings, producerId, ownSchemaId)
      if (warning) result.successMessage = `${result.successMessage ?? ''} ${warning}`.trim()
    }
    return result
  } catch (error) {
    return hookError(errorMessage(error), errorCode(error))
  }
}

async function attachedSchemaIds(request: RequestClient, settings: Settings): Promise<Set<string>> {
  if (!settings.producerId) return new Set()
  const attachments = await listAttachments(request, settings, settings.producerId)
  return new Set(attachments.map((a) => a.schemaId))
}

/** Detaches every version of a schema. Returns a warning on failure; never fails the hook. */
async function releaseSchema(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  schemaId: string
): Promise<string | undefined> {
  try {
    const attachments = await listAttachments(request, settings, producerId)
    for (const attachment of attachments) {
      if (attachment.schemaId !== schemaId) continue
      try {
        await detachSchemaVersion(request, settings, producerId, attachment.attachmentId)
      } catch (error) {
        if (!(error instanceof ControlPlaneError && error.code === ERROR_CODES.ATTACHMENT_NOT_FOUND)) throw error
      }
    }
    return undefined
  } catch (error) {
    return `The previous schema could not be detached (${errorMessage(error)}), so it still shows as in use.`
  }
}

async function createAndAttach(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  inputs: SchemaHookInputs
): Promise<ActionHookResponse<SchemaHookOutputs>> {
  const eventName = inputs.eventName?.trim()
  if (!eventName) return hookError('Event Name is required.', 'INVALID_INPUT')

  const identifiers = normalizeIdentifiers(inputs.schemaIdentifiers)
  if (identifiers.length < 1 || identifiers.length > 5) {
    return hookError('A schema needs 1 to 5 identifiers.', 'INVALID_INPUT')
  }
  const properties = normalizeProperties(inputs.schemaProperties)
  if (properties.length > 50) return hookError('A schema can have at most 50 properties.', 'INVALID_INPUT')

  let schema: EventSchema
  try {
    schema = await createEventSchema(request, settings, {
      description: inputs.description,
      eventName,
      eventIdentifiers: identifiers,
      eventProperties: properties
    })
  } catch (error) {
    if (error instanceof ControlPlaneError && error.code === ERROR_CODES.SCHEMA_NAME_CONFLICT) {
      return hookError(
        `${error.message} Use "Select an existing event schema" or "Add properties to an existing event schema" instead.`,
        'SCHEMA_NAME_CONFLICT'
      )
    }
    throw error
  }

  await attachIdempotent(request, settings, producerId, schema)
  return success(schema, `Created event schema "${eventName}" (v${schema.version}) and attached it to the producer.`)
}

async function selectAndAttach(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  inputs: SchemaHookInputs
): Promise<ActionHookResponse<SchemaHookOutputs>> {
  if (!inputs.schemaId) return hookError('Select an event schema.', 'INVALID_INPUT')
  const { schema } = await fetchEventSchema(request, settings, inputs.schemaId)
  await attachIdempotent(request, settings, producerId, schema)
  return success(
    schema,
    `Connected event schema "${schema.definition.eventName}" (v${schema.version}), attached to the producer.`
  )
}

/**
 * Adds properties as a new schema version, make-before-break:
 * 1. create the next version, 2. attach it, 3. detach the producer's older versions of this schema.
 * Detaching last means events keep validating if any step fails. Re-running with the same inputs
 * after a partial failure is safe: existing identical properties are skipped, and an
 * already-attached version is treated as attached.
 */
async function updateAndReattach(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  inputs: SchemaHookInputs
): Promise<ActionHookResponse<SchemaHookOutputs>> {
  if (!inputs.schemaId) return hookError('Select the event schema to update.', 'INVALID_INPUT')
  const requested = normalizeProperties(inputs.schemaProperties)
  if (requested.length === 0) return hookError('List at least one property to add.', 'INVALID_INPUT')

  const { schema: current, etag } = await fetchEventSchema(request, settings, inputs.schemaId)
  if (current.definition.type !== 'CUSTOM_SCHEMA') {
    return hookError('Only custom event schemas can be updated.', 'INVALID_INPUT')
  }

  const existing = new Map(current.definition.eventProperties.map((p) => [p.key, p]))
  const toAdd: EventSchemaProperty[] = []
  for (const property of requested) {
    const match = existing.get(property.key)
    if (match) {
      if (match.dataType !== property.dataType) {
        return hookError(
          `Property "${property.key}" already exists as ${match.dataType}. Changing a property type is not supported.`,
          'INVALID_INPUT'
        )
      }
      continue // already in the schema (e.g. re-run after a partial failure)
    }
    if (property.isRequired) {
      return hookError(
        `New property "${property.key}" must be optional, otherwise events already in flight would fail validation.`,
        'INVALID_INPUT'
      )
    }
    toAdd.push(property)
  }

  const merged = [...current.definition.eventProperties, ...toAdd]
  if (merged.length > 50) return hookError('A schema can have at most 50 properties.', 'INVALID_INPUT')

  let next = current
  if (toAdd.length > 0) {
    if (!etag) throw new ControlPlaneError('The control plane did not return an ETag for the schema.', 500)
    try {
      next = await updateEventSchema(request, settings, current.schemaId, etag, { eventProperties: merged })
    } catch (error) {
      if (error instanceof ControlPlaneError && error.code === ERROR_CODES.PRECONDITION_FAILED) {
        return hookError('The schema changed while updating. Run this again.', 'PRECONDITION_FAILED')
      }
      throw error
    }
  }

  // Step 2: attach the new version before detaching anything.
  await attachIdempotent(request, settings, producerId, next)

  // Step 3: detach this schema's other versions from the producer. The new version is already
  // attached, so a failure here is reported as a warning, never as a failed hook.
  const failedDetaches: number[] = []
  let attachments: Awaited<ReturnType<typeof listAttachments>>
  try {
    attachments = await listAttachments(request, settings, producerId)
  } catch (error) {
    return success(
      next,
      `Event schema "${next.definition.eventName}" v${
        next.version
      } is attached to the producer, but older versions could not be listed for detaching (${errorMessage(
        error
      )}). Run this again to retry.`
    )
  }
  for (const attachment of attachments) {
    if (attachment.schemaId !== next.schemaId || attachment.version === next.version) continue
    try {
      await detachSchemaVersion(request, settings, producerId, attachment.attachmentId)
    } catch (error) {
      if (error instanceof ControlPlaneError && error.code === ERROR_CODES.ATTACHMENT_NOT_FOUND) continue
      failedDetaches.push(attachment.version)
    }
  }

  const name = next.definition.eventName
  const added = toAdd.length > 0 ? `Added ${toAdd.map((p) => p.key).join(', ')}; ` : 'No new properties; '
  const warning =
    failedDetaches.length > 0
      ? ` Could not detach older version(s) ${failedDetaches.join(', ')}; run this again to retry.`
      : ''
  return success(next, `${added}event schema "${name}" v${next.version} is attached to the producer.${warning}`)
}

async function attachIdempotent(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  schema: EventSchema
): Promise<void> {
  try {
    await attachSchemaVersion(request, settings, producerId, schema.schemaId, schema.version)
  } catch (error) {
    if (error instanceof ControlPlaneError && error.code === ERROR_CODES.VERSION_ALREADY_ATTACHED) return
    throw error
  }
}

// Rows without a key are skipped: the form submits a blank row even when the list is hidden.
function normalizeIdentifiers(input: SchemaHookInputs['schemaIdentifiers']): EventSchemaIdentifier[] {
  return (input ?? [])
    .filter((i) => i?.key?.trim())
    .map((i) => ({ key: String(i.key).trim(), dataType: i.dataType === 'NUMBER' ? 'NUMBER' : 'STRING' }))
}

function normalizeProperties(input: SchemaHookInputs['schemaProperties']): EventSchemaProperty[] {
  return (input ?? [])
    .filter((p) => p?.key?.trim())
    .map((p) => ({
      key: String(p.key).trim(),
      dataType: PROPERTY_TYPES.includes(p.dataType) ? p.dataType : 'STRING',
      isRequired: p.isRequired === true,
      ...(p.description ? { description: p.description } : {})
    }))
}

function success(schema: EventSchema, successMessage: string): ActionHookResponse<SchemaHookOutputs> {
  return {
    successMessage,
    savedData: {
      schemaId: schema.schemaId,
      schemaName: schema.definition.eventName,
      schemaVersion: schema.version,
      propertyKeys: JSON.stringify(schema.definition.eventProperties.map((p) => p.key)),
      identifierKeys: JSON.stringify(schema.eventIdentifiers.map((i) => i.key)),
      propertySpecs: JSON.stringify(
        Object.fromEntries(
          schema.definition.eventProperties.map((p) => [p.key, { dataType: p.dataType, isRequired: p.isRequired }])
        )
      )
    }
  }
}

function hookError(message: string, code: string): ActionHookResponse<SchemaHookOutputs> {
  return { error: { message, code } }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function errorCode(error: unknown): string {
  if (error instanceof ControlPlaneError) {
    if (error.code === ERROR_CODES.LIMIT_EXCEEDED) return 'LIMIT_EXCEEDED'
    if (error.status === 401 || error.status === 403) return 'UNAUTHORIZED'
    if (error.status === 429) return 'RATE_LIMITED'
    return error.code ? String(error.code) : `HTTP_${error.status}`
  }
  return 'UNKNOWN_ERROR'
}
