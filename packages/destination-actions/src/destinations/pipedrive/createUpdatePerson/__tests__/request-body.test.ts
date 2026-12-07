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
