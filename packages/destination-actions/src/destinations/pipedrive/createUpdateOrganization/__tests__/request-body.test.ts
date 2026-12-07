import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'

const testDestination = createTestIntegration(Destination)

const API_KEY = 'random string'
const DOMAIN = 'companydomain'
const ORGANIZATION_ID = 44444
const settings = { apiToken: API_KEY, domain: DOMAIN }
const base = `https://${DOMAIN}.pipedrive.com/api/v1`

function mockLookup(fieldKey: string, term: string, ids: number[]) {
  nock(base)
    .get(/.*/)
    .query((q) => q.field_key === fieldKey && q.field_type === 'organizationField' && q.term === term)
    .reply(200, { data: ids.map((id) => ({ id })) })
}

describe('Pipedrive.createUpdateOrganization request bodies', () => {
  afterEach(() => nock.cleanAll())

  it('sends every typed field on create', async () => {
    mockLookup('id', 'g1', [])
    const create = nock(base)
      .post('/organizations', { name: 'Acme', add_time: '2021-01-02T03:04:05.000Z', visible_to: '3' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', name: 'Acme', add_time: '2021-01-02T03:04:05.000Z', visible_to: '3' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('merges custom fields into the body and lets them override typed fields', async () => {
    mockLookup('id', 'g1', [])
    const create = nock(base)
      .post('/organizations', { name: 'Override', abc123: 'custom value' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', name: 'Acme', custom_fields: { name: 'Override', abc123: 'custom value' } }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing organization', async () => {
    mockLookup('custom_org_id', 'org-1', [ORGANIZATION_ID])
    const update = nock(base)
      .put(`/organizations/${ORGANIZATION_ID}`, { name: 'Acme', visible_to: '1' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_field: 'custom_org_id', match_value: 'org-1', name: 'Acme', visible_to: '1' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends add_time and custom fields on update', async () => {
    mockLookup('id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const update = nock(base)
      .put(`/organizations/${ORGANIZATION_ID}`, { name: 'Acme', add_time: '2021-01-02T03:04:05.000Z', abc123: 'v' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: {
        match_value: ORGANIZATION_ID,
        name: 'Acme',
        add_time: '2021-01-02T03:04:05.000Z',
        custom_fields: { abc123: 'v' }
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('creates the organization when the lookup fails', async () => {
    nock(base).get(/.*/).query(true).reply(400, { success: false })
    const create = nock(base).post('/organizations', { name: 'Acme' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', name: 'Acme' }
    })

    expect(create.isDone()).toBe(true)
  })
})

describe('Pipedrive.createUpdateOrganization request bodies that change with the v2 upgrade', () => {
  afterEach(() => nock.cleanAll())

  it('writes the match field and value onto the new organization on create', async () => {
    mockLookup('org_external_id', 'ext-1', [])
    const create = nock(base)
      .post('/organizations', { name: 'Acme', org_external_id: 'ext-1' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_field: 'org_external_id', match_value: 'ext-1', name: 'Acme' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends visible_to as a string', async () => {
    mockLookup('id', 'g1', [])
    const create = nock(base).post('/organizations', { visible_to: '3' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', visible_to: '3' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends add_time with milliseconds exactly as received', async () => {
    mockLookup('id', 'g1', [])
    const create = nock(base)
      .post('/organizations', { add_time: '2021-01-02T03:04:05.678Z' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', add_time: '2021-01-02T03:04:05.678Z' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends custom field values without converting their types', async () => {
    mockLookup('id', 'g1', [])
    const create = nock(base)
      .post('/organizations', {
        numeric_text: '123',
        number: 5,
        spaced_date: '2023-12-10 04:08:31',
        cleared: null,
        empty: ''
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: {
        match_value: 'g1',
        custom_fields: {
          numeric_text: '123',
          number: 5,
          spaced_date: '2023-12-10 04:08:31',
          cleared: null,
          empty: ''
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })
})
