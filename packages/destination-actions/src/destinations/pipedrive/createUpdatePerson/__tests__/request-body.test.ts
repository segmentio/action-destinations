import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'

const testDestination = createTestIntegration(Destination)

const API_KEY = 'random string'
const DOMAIN = 'companydomain'
const PERSON_ID = 33333
const settings = { apiToken: API_KEY, domain: DOMAIN }
const base = `https://${DOMAIN}.pipedrive.com/api/v1`

function mockLookup(fieldKey: string, term: string, ids: number[]) {
  nock(base)
    .get(/.*/)
    .query((q) => q.field_key === fieldKey && q.field_type === 'personField' && q.term === term)
    .reply(200, { data: ids.map((id) => ({ id })) })
}

describe('Pipedrive.createUpdatePerson request bodies', () => {
  afterEach(() => nock.cleanAll())

  it('sends every typed field on create', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        email: ['ann@example.com', 'a@example.com'],
        phone: ['+353851234567'],
        add_time: '2021-01-02T03:04:05.000Z',
        visible_to: '3'
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com', 'a@example.com'],
        phone: ['+353851234567'],
        add_time: '2021-01-02T03:04:05.000Z',
        visible_to: '3'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('merges custom fields into the body and lets them override typed fields', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Override', abc123: 'custom value', email: [{ value: 'a@b.com', primary: true }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com'],
        custom_fields: { name: 'Override', abc123: 'custom value', email: [{ value: 'a@b.com', primary: true }] }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('writes the match field and value onto the new person on create', async () => {
    mockLookup('person_external_id', 'ext-1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', person_external_id: 'ext-1' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_field: 'person_external_id', match_value: 'ext-1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing person', async () => {
    mockLookup('person_external_id', 'ext-1', [PERSON_ID])
    const update = nock(base)
      .put(`/persons/${PERSON_ID}`, { name: 'Ann', visible_to: '1' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_field: 'person_external_id', match_value: 'ext-1', name: 'Ann', visible_to: '1' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends add_time and custom fields on update', async () => {
    mockLookup('id', `${PERSON_ID}`, [PERSON_ID])
    const update = nock(base)
      .put(`/persons/${PERSON_ID}`, { name: 'Ann', add_time: '2021-01-02T03:04:05.000Z', abc123: 'v' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: {
        match_value: PERSON_ID,
        name: 'Ann',
        add_time: '2021-01-02T03:04:05.000Z',
        custom_fields: { abc123: 'v' }
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('creates the person when the lookup fails', async () => {
    nock(base).get(/.*/).query(true).reply(400, { success: false })
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })
})

describe('Pipedrive.createUpdatePerson request bodies that change with the v2 upgrade', () => {
  afterEach(() => nock.cleanAll())

  it('sends email and phone as flat arrays of strings under email and phone', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', { email: ['ann@example.com'], phone: ['+353851234567'] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_value: 'u1', email: ['ann@example.com'], phone: ['+353851234567'] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends visible_to as a string', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base).post('/persons', { visible_to: '3' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_value: 'u1', visible_to: '3' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends add_time with milliseconds exactly as received', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', { add_time: '2021-01-02T03:04:05.678Z' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_value: 'u1', add_time: '2021-01-02T03:04:05.678Z' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends the match value as a plain string under email, replacing the email array', async () => {
    mockLookup('email', 'match@example.com', [])
    const create = nock(base).post('/persons', { email: 'match@example.com' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: { match_field: 'email', match_value: 'match@example.com', email: ['other@example.com'] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends standard keys placed in custom_fields at the top level, unchanged', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        job_title: 'Engineer',
        first_name: 'Ann',
        last_name: 'Smith',
        label: 'Hot lead',
        marketing_status: 'subscribed',
        org_id: '7'
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: {
        match_value: 'u1',
        custom_fields: {
          job_title: 'Engineer',
          first_name: 'Ann',
          last_name: 'Smith',
          label: 'Hot lead',
          marketing_status: 'subscribed',
          org_id: '7'
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends custom field values without converting their types', async () => {
    mockLookup('id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        numeric_text: '123',
        number: 5,
        spaced_date: '2023-12-10 04:08:31',
        monetary: 10,
        cleared: null,
        empty: ''
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      mapping: {
        match_value: 'u1',
        custom_fields: {
          numeric_text: '123',
          number: 5,
          spaced_date: '2023-12-10 04:08:31',
          monetary: 10,
          cleared: null,
          empty: ''
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('looks the person up with the v1 search parameters', async () => {
    let received: Record<string, unknown> = {}
    nock(base)
      .get('/itemSearch/field')
      .query((query) => {
        received = query
        return true
      })
      .reply(200, { data: { data: [] } })
    nock(base).post('/persons').query(true).reply(200)

    await testDestination.testAction('createUpdatePerson', { settings, mapping: { match_value: 'u1', name: 'Ann' } })

    expect(received).toEqual({
      term: 'u1',
      field_key: 'id',
      exact_match: 'true',
      field_type: 'personField',
      return_item_ids: 'true',
      api_token: API_KEY,
      headers: '[object Object]'
    })
  })
})
