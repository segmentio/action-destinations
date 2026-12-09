import nock from 'nock'

export type Version = 1

export const versions: Version[] = [1]

export const API_KEY = 'random string'
export const DOMAIN = 'companydomain'
export const settings = { apiToken: API_KEY, domain: DOMAIN }

type LookupType = 'personField' | 'organizationField' | 'dealField'

const config = {
  1: {
    base: `https://${DOMAIN}.pipedrive.com/api/v1`,
    updateMethod: 'put' as const
  }
}

export function mockLookup(version: Version, fieldType: LookupType, fieldKey: string, term: string, ids: number[]) {
  nock(config[version].base)
    .get('/itemSearch/field')
    .query((q) => q.field_key === fieldKey && q.field_type === fieldType && q.term === term)
    .reply(200, { data: ids.map((id) => ({ id })) })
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
