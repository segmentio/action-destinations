import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { PIPEDRIVE_API_V2_FLAG } from '../../flags'
import {
  API_KEY,
  DOMAIN,
  settings,
  mockLookup,
  mockCreate,
  mockFailedLookup
} from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)

const PERSON_ID = 33333
const base = `https://${DOMAIN}.pipedrive.com/api/v2`
const features = { [PIPEDRIVE_API_V2_FLAG]: true }

describe('Pipedrive.createUpdatePerson (API v2)', () => {
  afterEach(() => nock.cleanAll())

  it('rejects with a clear error and writes nothing when the lookup returns 400', async () => {
    mockFailedLookup(2)
    const create = mockCreate(2, '/persons')

    await expect(
      testDestination.testAction('createUpdatePerson', {
        settings,
        features,
        mapping: { match_value: 'u1', name: 'Ann' }
      })
    ).rejects.toMatchObject({
      code: 'INVALID_REQUEST_DATA',
      status: 400,
      message: expect.stringContaining('could not search persons by field "id"')
    })

    expect(create.isDone()).toBe(false)
  })

  it.each([500, 429])('propagates a %i from the lookup so it can be retried, and writes nothing', async (status) => {
    nock(base).get('/itemSearch/field').query(true).reply(status, { success: false })
    const create = mockCreate(2, '/persons')

    await expect(
      testDestination.testAction('createUpdatePerson', {
        settings,
        features,
        mapping: { match_value: 'u1', name: 'Ann' }
      })
    ).rejects.toMatchObject({ response: { status } })

    expect(create.isDone()).toBe(false)
  })

  it('creates the person when the lookup returns null data', async () => {
    nock(base).get('/itemSearch/field').query(true).reply(200, { success: true, data: null })
    const create = mockCreate(2, '/persons', { name: 'Ann' })

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends every typed field on create in the v2 format', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        emails: [
          { value: 'ann@example.com', primary: true },
          { value: 'a@example.com', primary: false }
        ],
        phones: [{ value: '+353851234567', primary: true }],
        add_time: '2021-01-02T03:04:05Z',
        visible_to: 3
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com', 'a@example.com'],
        phone: ['+353851234567'],
        add_time: '2021-01-02T03:04:05.678Z',
        visible_to: '3'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not send add_time on update, because Pipedrive rejects it', async () => {
    mockLookup(2, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const update = nock(base)
      .patch(`/persons/${PERSON_ID}`, { name: 'Ann', visible_to: 1 })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: PERSON_ID,
        name: 'Ann',
        add_time: '2021-01-02T03:04:05.000Z',
        visible_to: '1'
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends the match value as the only primary email, replacing the email array', async () => {
    mockLookup(2, 'personField', 'email', 'match@example.com', [])
    const create = nock(base)
      .post('/persons', { emails: [{ value: 'match@example.com', primary: true }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'email', match_value: 'match@example.com', email: ['other@example.com'] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends the match value as the only primary phone', async () => {
    mockLookup(2, 'personField', 'phone', '+353851234567', [])
    const create = nock(base)
      .post('/persons', { phones: [{ value: '+353851234567', primary: true }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'phone', match_value: '+353851234567' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('writes a custom match field under custom_fields on create', async () => {
    mockLookup(2, 'personField', 'person_external_id', 'ext-1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', custom_fields: { person_external_id: 'ext-1' } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'person_external_id', match_value: 'ext-1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write id as the match field onto the new person', async () => {
    mockLookup(2, 'personField', 'id', '999', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'id', match_value: '999', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('nests custom fields and keeps null so a value can be cleared', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        custom_fields: { abc123: 'custom value', number: 5, cleared: null }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        custom_fields: { abc123: 'custom value', number: 5, cleared: null }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('moves standard keys placed in custom_fields to the top level', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        job_title: 'Engineer',
        first_name: 'Ann',
        last_name: 'Smith',
        label_ids: [4, 5],
        marketing_status: 'subscribed',
        org_id: 7,
        custom_fields: { abc123: 'v' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann Smith',
        custom_fields: {
          job_title: 'Engineer',
          first_name: 'Ann',
          last_name: 'Smith',
          label: ['4', 5],
          marketing_status: 'subscribed',
          org_id: '7',
          abc123: 'v'
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not move name, email or phone out of custom_fields', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        emails: [{ value: 'ann@example.com', primary: true }],
        custom_fields: { name: 'Override', email: 'a@b.com', phone: '123' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com'],
        custom_fields: { name: 'Override', email: 'a@b.com', phone: '123' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends the match value as the name on create when matching by name', async () => {
    mockLookup(2, 'personField', 'name', 'Ann', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'name', match_value: 'Ann', name: 'Other' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing person', async () => {
    mockLookup(2, 'personField', 'email', 'match@example.com', [PERSON_ID])
    const update = nock(base).patch(`/persons/${PERSON_ID}`, { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'email', match_value: 'match@example.com', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends nothing for contacts that are empty', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_value: 'u1', name: 'Ann', email: ['', '  '], phone: [] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('looks the person up with the v2 search parameters', async () => {
    let received: Record<string, unknown> = {}
    nock(base)
      .get('/itemSearch/field')
      .query((query) => {
        received = query
        return true
      })
      .reply(200, { data: [] })
    nock(base).post('/persons').query(true).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(received).toEqual(
      expect.objectContaining({
        term: 'u1',
        field: 'id',
        entity_type: 'person',
        match: 'exact',
        return_item_ids: 'true',
        api_token: API_KEY
      })
    )
    expect(received).not.toHaveProperty('field_key')
    expect(received).not.toHaveProperty('field_type')
    expect(received).not.toHaveProperty('exact_match')
  })

  it('stays on API v1 when the flag is off', async () => {
    nock(`https://${DOMAIN}.pipedrive.com/api/v1`)
      .get('/itemSearch/field')
      .query(true)
      .reply(200, { data: [{ id: PERSON_ID }] })
    const update = nock(`https://${DOMAIN}.pipedrive.com/api/v1`)
      .put(`/persons/${PERSON_ID}`, { name: 'Ann' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features: { [PIPEDRIVE_API_V2_FLAG]: false },
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })
})
