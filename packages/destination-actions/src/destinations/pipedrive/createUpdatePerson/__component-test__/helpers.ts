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

export async function deletePerson(ctx: CTHookContext, id: number): Promise<void> {
  await ctx.request(`${baseUrl(ctx)}/persons/${id}`, { method: 'DELETE', throwHttpErrors: false })
}

export async function seedOrganization(ctx: CTHookContext, name: string): Promise<number> {
  const response = await ctx.request<{ data: { id: number } }>(`${baseUrl(ctx)}/organizations`, {
    method: 'POST',
    json: { name }
  })
  return response.data.data.id
}

export async function deleteOrganization(ctx: CTHookContext, id: number): Promise<void> {
  await ctx.request(`${baseUrl(ctx)}/organizations/${id}`, { method: 'DELETE', throwHttpErrors: false })
}

/** Id of the user that owns the API token. Pipedrive v2 has no users endpoint, so this uses v1. */
export async function getOwnerId(ctx: CTHookContext): Promise<number> {
  const me = await ctx.request<{ data: { id: number } }>(`https://${ctx.settings.domain}.pipedrive.com/api/v1/users/me`)
  return me.data.data.id
}

/** Id of the Person label option with this name, or 0 if there is no such label. */
export async function getLabelId(ctx: CTHookContext, labelName: string): Promise<number> {
  const fields = await ctx.request<{
    data: { field_code: string; options?: { id: number; label: string }[] | null }[]
  }>(`${baseUrl(ctx)}/personFields?limit=500`)
  const options = fields.data.data.find((field) => field.field_code === 'label_ids')?.options ?? []
  return options.find((option) => option.label === labelName)?.id ?? 0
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
