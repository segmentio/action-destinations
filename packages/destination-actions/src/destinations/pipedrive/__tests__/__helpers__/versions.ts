import nock from 'nock'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../flags'

export type Version = 1 | 2

export const versions: Version[] = [1]
export const personVersions: Version[] = [1, 2]

export const API_KEY = 'random string'
export const DOMAIN = 'companydomain'
export const settings = { apiToken: API_KEY, domain: DOMAIN }

type LookupType = 'personField' | 'organizationField' | 'dealField'

const entityTypes = {
  personField: 'person',
  organizationField: 'organization',
  dealField: 'deal'
}

const config = {
  1: {
    base: `https://${DOMAIN}.pipedrive.com/api/v1`,
    updateMethod: 'put' as const
  },
  2: {
    base: `https://${DOMAIN}.pipedrive.com/api/v2`,
    updateMethod: 'patch' as const
  }
}

export function featuresFor(version: Version): Record<string, boolean> | undefined {
  return version === 2 ? { [PIPEDRIVE_API_V2_PERSON_FLAG]: true } : undefined
}

export function mockLookup(version: Version, fieldType: LookupType, fieldKey: string, term: string, ids: number[]) {
  const matches =
    version === 2
      ? (q: Record<string, unknown>) =>
          q.field === fieldKey && q.entity_type === entityTypes[fieldType] && q.term === term
      : (q: Record<string, unknown>) => q.field_key === fieldKey && q.field_type === fieldType && q.term === term
  nock(config[version].base)
    .get('/itemSearch/field')
    .query(matches)
    .reply(200, { data: ids.map((id) => ({ id })) })
}

// v2 reads the custom field list before it writes custom_fields. An empty list sends every key as is.
export function mockPersonFields(fields: unknown[] = []) {
  return nock(config[2].base).get('/personFields').query(true).reply(200, { data: fields }).persist()
}

export function mockFailedLookup(version: Version) {
  nock(config[version].base).get('/itemSearch/field').query(true).reply(400, { success: false })
}

export function mockCreate(version: Version, path: string, body?: nock.RequestBodyMatcher) {
  return nock(config[version].base).post(path, body).query({ api_token: API_KEY }).reply(200)
}

export function mockUpdate(version: Version, path: string, body?: nock.RequestBodyMatcher) {
  return nock(config[version].base)
    .intercept(path, config[version].updateMethod.toUpperCase(), body)
    .query({ api_token: API_KEY })
    .reply(200)
}
