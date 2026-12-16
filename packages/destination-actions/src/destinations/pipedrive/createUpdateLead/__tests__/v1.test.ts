import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { API_KEY, DOMAIN, settings, mockLookup } from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)

const LEAD_ID = '31337'
const PERSON_ID = 420
const ORGANIZATION_ID = 777
const base = `https://${DOMAIN}.pipedrive.com/api/v1`

describe('Pipedrive.createUpdateLead (API v1)', () => {
  afterEach(() => nock.cleanAll())

  it('sends every field and the related person and organization on create', async () => {
    mockLookup(1, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup(1, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const create = nock(base)
      .post('/leads', {
        title: 'Big lead',
        expected_close_date: '2030-01-02',
        visible_to: '3',
        person_id: PERSON_ID,
        organization_id: ORGANIZATION_ID,
        value: { amount: 3256.41, currency: 'EUR' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateLead', {
      settings,
      mapping: {
        title: 'Big lead',
        expected_close_date: '2030-01-02',
        visible_to: '3',
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        amount: 3256.41,
        currency: 'EUR'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('leaves the value out unless both amount and currency are set', async () => {
    mockLookup(1, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const create = nock(base)
      .post('/leads', { title: 'Big lead', person_id: PERSON_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateLead', {
      settings,
      mapping: { title: 'Big lead', person_match_value: PERSON_ID, amount: 100 }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by lead id with a patch and leaves the id out of the body', async () => {
    const update = nock(base).patch(`/leads/${LEAD_ID}`, { title: 'Renamed' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateLead', {
      settings,
      mapping: { title: 'Renamed', lead_id: LEAD_ID }
    })

    expect(update.isDone()).toBe(true)
  })

  it('leaves out related records that are not found', async () => {
    mockLookup(1, 'personField', 'id', 'p1', [])
    mockLookup(1, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const create = nock(base)
      .post('/leads', { title: 'Big lead', organization_id: ORGANIZATION_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateLead', {
      settings,
      mapping: { title: 'Big lead', person_match_value: 'p1', organization_match_value: ORGANIZATION_ID }
    })

    expect(create.isDone()).toBe(true)
  })

  it('throws before sending when a new lead has no related person or organization', async () => {
    mockLookup(1, 'personField', 'id', 'p1', [])
    const create = nock(base).post('/leads').query(true).reply(200)

    await expect(
      testDestination.testAction('createUpdateLead', {
        settings,
        mapping: { title: 'Orphan', person_match_value: 'p1' }
      })
    ).rejects.toThrow('No related organization or person, unable to create lead!')

    expect(create.isDone()).toBe(false)
  })
})
