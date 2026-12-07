import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'

const testDestination = createTestIntegration(Destination)

const API_KEY = 'random string'
const DOMAIN = 'companydomain'
const DEAL_ID = 1337
const PERSON_ID = 420
const ORGANIZATION_ID = 777
const settings = { apiToken: API_KEY, domain: DOMAIN }
const base = `https://${DOMAIN}.pipedrive.com/api/v1`

function mockLookup(fieldType: string, fieldKey: string, term: string, ids: number[]) {
  nock(base)
    .get(/.*/)
    .query((q) => q.field_key === fieldKey && q.field_type === fieldType && q.term === term)
    .reply(200, { data: ids.map((id) => ({ id })) })
}

describe('Pipedrive.createUpdateDeal request bodies', () => {
  afterEach(() => nock.cleanAll())

  it('sends every typed field and the related person and organization on create', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup('organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    mockLookup('dealField', 'id', 'd1', [])
    const create = nock(base)
      .post('/deals', {
        title: 'Big deal',
        value: '1000',
        currency: 'EUR',
        stage_id: 2,
        status: 'open',
        expected_close_date: '2030-01-02',
        probability: 50,
        lost_reason: 'none',
        visible_to: '3',
        add_time: '2021-01-02T03:04:05.000Z',
        person_id: PERSON_ID,
        org_id: ORGANIZATION_ID
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Big deal',
        value: '1000',
        currency: 'EUR',
        stage_id: 2,
        status: 'open',
        expected_close_date: '2030-01-02',
        probability: 50,
        lost_reason: 'none',
        visible_to: '3',
        add_time: '2021-01-02T03:04:05.000Z',
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        deal_match_value: 'd1'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('writes the deal match field and value onto the new deal on create', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup('dealField', 'deal_external_id', 'ext-1', [])
    const create = nock(base)
      .post('/deals', { title: 'Big deal', person_id: PERSON_ID, deal_external_id: 'ext-1' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Big deal',
        person_match_value: PERSON_ID,
        deal_match_field: 'deal_external_id',
        deal_match_value: 'ext-1'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('merges custom fields into the body and lets them override typed fields', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const create = nock(base)
      .post('/deals', { title: 'Override', person_id: PERSON_ID, abc123: 'custom value' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Big deal',
        person_match_value: PERSON_ID,
        custom_fields: { title: 'Override', abc123: 'custom value' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by id, leaves the id out of the body and does not write the match field', async () => {
    mockLookup('dealField', 'deal_external_id', 'ext-1', [DEAL_ID])
    mockLookup('organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const update = nock(base)
      .put(`/deals/${DEAL_ID}`, { title: 'Renamed', org_id: ORGANIZATION_ID, add_time: '2021-01-02T03:04:05.000Z' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Renamed',
        add_time: '2021-01-02T03:04:05.000Z',
        organization_match_value: ORGANIZATION_ID,
        deal_match_field: 'deal_external_id',
        deal_match_value: 'ext-1'
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('updates a deal that has no related person or organization', async () => {
    mockLookup('dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const update = nock(base).put(`/deals/${DEAL_ID}`, { title: 'Renamed' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: { title: 'Renamed', deal_match_value: DEAL_ID }
    })

    expect(update.isDone()).toBe(true)
  })

  it('throws before sending when a new deal has no related person or organization', async () => {
    mockLookup('dealField', 'id', 'd1', [])
    const create = nock(base).post('/deals').query(true).reply(200)

    await expect(
      testDestination.testAction('createUpdateDeal', {
        settings,
        mapping: { title: 'Orphan', deal_match_value: 'd1', custom_fields: { person_id: 5 } }
      })
    ).rejects.toThrow('No related organization or person, unable to create deal!')

    expect(create.isDone()).toBe(false)
  })
})
