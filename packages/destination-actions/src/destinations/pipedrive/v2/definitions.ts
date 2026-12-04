import { RetryableError } from '@segment/actions-core'
import type { RequestClient } from '@segment/actions-core'

export type EntityKind = 'person' | 'organization' | 'deal' | 'activity'

const DEFINITION_PATHS: Record<EntityKind, string> = {
  person: 'personFields',
  organization: 'organizationFields',
  deal: 'dealFields',
  activity: 'activityFields'
}

export interface FieldOption {
  id: number
  label: string
}

export interface FieldDefinition {
  key: string
  field_type: string
  options?: FieldOption[]
}

export type FieldDefinitions = Map<string, FieldDefinition>

interface DefinitionsResponse {
  data?: FieldDefinition[] | null
  additional_data?: { pagination?: { more_items_in_collection?: boolean; next_start?: number } }
}

const CACHE_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 500
const MAX_PAGES = 10
const PAGE_SIZE = 500

const cache = new Map<string, { expires: number; definitions: FieldDefinitions }>()

export function clearDefinitionsCache(): void {
  cache.clear()
}

const inFlight = new Map<string, Promise<FieldDefinitions | null>>()

export function getDefinitions(
  request: RequestClient,
  domain: string,
  entity: EntityKind
): Promise<FieldDefinitions | null> {
  const cacheKey = `${domain}:${entity}`
  const cached = cache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.definitions)

  const existing = inFlight.get(cacheKey)
  if (existing) return existing

  const pending = fetchDefinitions(request, domain, entity, cacheKey).finally(() => inFlight.delete(cacheKey))
  inFlight.set(cacheKey, pending)
  return pending
}

async function fetchDefinitions(
  request: RequestClient,
  domain: string,
  entity: EntityKind,
  cacheKey: string
): Promise<FieldDefinitions | null> {
  try {
    const definitions: FieldDefinitions = new Map()
    let start = 0
    for (let page = 0; page < MAX_PAGES; page++) {
      const response = await request<DefinitionsResponse>(
        `https://${domain}.pipedrive.com/api/v1/${DEFINITION_PATHS[entity]}`,
        { method: 'get', searchParams: { start, limit: PAGE_SIZE }, skipResponseCloning: true }
      )
      for (const field of response.data?.data ?? []) definitions.set(field.key, field)
      const pagination = response.data?.additional_data?.pagination
      if (!pagination?.more_items_in_collection || pagination.next_start === undefined) break
      start = pagination.next_start
    }
    if (cache.size >= MAX_CACHE_ENTRIES) cache.clear()
    cache.set(cacheKey, { expires: Date.now() + CACHE_TTL_MS, definitions })
    return definitions
  } catch (error) {
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 429 || (status !== undefined && status >= 500)) {
      throw new RetryableError('Could not load Pipedrive field definitions. Retrying.')
    }
    return null
  }
}
