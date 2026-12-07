import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'

const testDestination = createTestIntegration(Destination)

const API_KEY = 'random string'
const DOMAIN = 'companydomain'
const ACTIVITY_ID = 65536
const PERSON_ID = 420
const ORGANIZATION_ID = 777
const DEAL_ID = 1337
const settings = { apiToken: API_KEY, domain: DOMAIN }
const base = `https://${DOMAIN}.pipedrive.com/api/v1`

function mockLookup(fieldType: string, fieldKey: string, term: string, ids: number[]) {
  nock(base)
    .get(/.*/)
    .query((q) => q.field_key === fieldKey && q.field_type === fieldType && q.term === term)
    .reply(200, { data: ids.map((id) => ({ id })) })
}

describe('Pipedrive.createUpdateActivity request bodies', () => {
  afterEach(() => nock.cleanAll())

  it('sends every typed field and the related records on create, with done as 1', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup('organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    mockLookup('dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const create = nock(base)
      .post('/activities', {
        subject: 'Call',
        type: 'call',
        public_description: 'Public text',
        note: 'Private note',
        due_date: '2030-01-02',
        due_time: '10:00',
        duration: '01:00',
        done: 1,
        person_id: PERSON_ID,
        org_id: ORGANIZATION_ID,
        deal_id: DEAL_ID
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: {
        subject: 'Call',
        type: 'call',
        description: 'Public text',
        note: 'Private note',
        due_date: '2030-01-02',
        due_time: '10:00',
        duration: '01:00',
        done: true,
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        deal_match_value: DEAL_ID
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends done as 0 when it is false', async () => {
    const create = nock(base).post('/activities', { subject: 'Call', done: 0 }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { subject: 'Call', done: false }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by activity id, leaves the id out of the body and sends related records', async () => {
    mockLookup('personField', 'name', 'John Doe', [PERSON_ID])
    const update = nock(base)
      .put(`/activities/${ACTIVITY_ID}`, { subject: 'Call', done: 1, person_id: PERSON_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: {
        activity_id: ACTIVITY_ID,
        subject: 'Call',
        done: true,
        person_match_field: 'name',
        person_match_value: 'John Doe'
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('leaves out related records that are not found', async () => {
    mockLookup('personField', 'id', 'p1', [])
    const create = nock(base).post('/activities', { subject: 'Call' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { subject: 'Call', person_match_value: 'p1' }
    })

    expect(create.isDone()).toBe(true)
  })
})

describe('Pipedrive.createUpdateActivity request bodies that change with the v2 upgrade', () => {
  afterEach(() => nock.cleanAll())

  it('sends done as the number 1 or 0 rather than a boolean', async () => {
    const create = nock(base).post('/activities', { done: 1 }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateActivity', { settings, mapping: { done: true } })

    expect(create.isDone()).toBe(true)
  })

  it('leaves done out when it is not mapped', async () => {
    const create = nock(base).post('/activities', { subject: 'Call' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateActivity', { settings, mapping: { subject: 'Call' } })

    expect(create.isDone()).toBe(true)
  })

  it('sends the related records as top-level person_id, org_id and deal_id', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup('organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    mockLookup('dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const create = nock(base)
      .post('/activities', { person_id: PERSON_ID, org_id: ORGANIZATION_ID, deal_id: DEAL_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: {
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        deal_match_value: DEAL_ID
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends due_date, due_time and duration exactly as received', async () => {
    const create = nock(base)
      .post('/activities', { due_date: '2030-01-02T10:00:00Z', due_time: '10:00:00', duration: '1h' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { due_date: '2030-01-02T10:00:00Z', due_time: '10:00:00', duration: '1h' }
    })

    expect(create.isDone()).toBe(true)
  })
})
