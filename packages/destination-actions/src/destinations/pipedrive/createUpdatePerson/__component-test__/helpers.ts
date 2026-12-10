import type { CTHookContext } from '../../../../lib/component-test/types'
import type { CTObservation } from '../../../../lib/component-test/adapters/types'
export type Version = 1 | 2

export const VERSIONS: Version[] = [1, 2]

export const NAME_PREFIX = 'CT Person'

export const UNKNOWN_PERSON_ID = '999999901'

export const subscribe = 'type = "identify"'

export const customMatchValue = (version: Version) => `ct-a2-v${version}`

export const email = (id: string, version: Version, part = '') =>
  `ct.${id.toLowerCase()}.v${version}${part ? `.${part}` : ''}@example.com`

export function describe(id: string, version: Version, text: string): string {
  return `${id} v${version}: ${text}`
}

export function testName(id: string, version: Version, suffix = ''): string {
  return `${NAME_PREFIX} ${id} v${version}${suffix ? ` ${suffix}` : ''}`
}

type PersonV2 = Record<string, unknown> & { id: number }

function baseUrl(ctx: CTHookContext): string {
  return `https://${ctx.settings.domain}.pipedrive.com/api/v2`
}

export async function seedPerson(ctx: CTHookContext, body: Record<string, unknown>): Promise<number> {
  const response = await ctx.request<{ data: PersonV2 }>(`${baseUrl(ctx)}/persons`, { method: 'POST', json: body })
  return response.data.data.id
}

export async function readPerson(ctx: CTHookContext, id: number): Promise<PersonV2> {
  const response = await ctx.request<{ data: PersonV2 }>(`${baseUrl(ctx)}/persons/${id}`)
  return response.data.data
}

export async function deletePerson(ctx: CTHookContext, id: number): Promise<void> {
  await ctx.request(`${baseUrl(ctx)}/persons/${id}`, { method: 'DELETE', throwHttpErrors: false })
}

export async function findPersonIds(ctx: CTHookContext, field: string, term: string): Promise<number[]> {
  const response = await ctx.request<{ data: { id: number }[] | null }>(`${baseUrl(ctx)}/itemSearch/field`, {
    searchParams: { term, field, entity_type: 'person', match: 'exact' }
  })
  return (response.data.data ?? []).map((item) => item.id)
}

export async function deletePersonsWhere(ctx: CTHookContext, field: string, term: string): Promise<void> {
  for (const id of await findPersonIds(ctx, field, term)) await deletePerson(ctx, id)
}

export function writtenPersonId(observation?: CTObservation): number | undefined {
  const write = [...(observation?.exchanges ?? [])]
    .reverse()
    .find((exchange) => exchange.method !== 'GET' && exchange.url.includes('/persons'))
  const id = (write?.body as { data?: { id?: unknown } } | undefined)?.data?.id
  return typeof id === 'number' ? id : undefined
}

function mismatch(actual: unknown, expected: unknown, path: string): string | undefined {
  if (expected !== null && typeof expected === 'object') {
    if (Array.isArray(expected)) {
      if (!Array.isArray(actual) || actual.length !== expected.length) {
        return `${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
      }
      for (let i = 0; i < expected.length; i++) {
        const problem = mismatch(actual[i], expected[i], `${path}[${i}]`)
        if (problem) return problem
      }
      return undefined
    }
    if (actual === null || typeof actual !== 'object') {
      return `${path}: expected an object, got ${JSON.stringify(actual)}`
    }
    for (const [key, value] of Object.entries(expected)) {
      const problem = mismatch((actual as Record<string, unknown>)[key], value, `${path}.${key}`)
      if (problem) return problem
    }
    return undefined
  }
  return actual === expected
    ? undefined
    : `${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
}

export async function expectStored(ctx: CTHookContext, id: number, expected: Record<string, unknown>): Promise<void> {
  const problem = mismatch(await readPerson(ctx, id), expected, 'person')
  if (problem) throw new Error(`Readback of person ${id} failed: ${problem}`)
}
