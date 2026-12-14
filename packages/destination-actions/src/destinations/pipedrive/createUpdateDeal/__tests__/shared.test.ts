import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { settings, versions, mockCreate, mockLookup, mockUpdate } from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)
const DEAL_ID = 1337
const PERSON_ID = 420
const ORGANIZATION_ID = 777

describe.each(versions)('Pipedrive.createUpdateDeal shared behaviour (API v%i)', (version) => {
  afterEach(() => nock.cleanAll())

  it('creates a deal with a related person and organization', async () => {
    mockLookup(version, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup(version, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    mockLookup(version, 'dealField', 'id', 'd1', [])
    const create = mockCreate(version, '/deals', {
      title: 'Big deal',
      currency: 'EUR',
      status: 'open',
      person_id: PERSON_ID,
      org_id: ORGANIZATION_ID
    })

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Big deal',
        currency: 'EUR',
        status: 'open',
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        deal_match_value: 'd1'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('creates a deal that has only a related person', async () => {
    mockLookup(version, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const create = mockCreate(version, '/deals', { title: 'Solo', person_id: PERSON_ID })

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: { title: 'Solo', person_match_value: PERSON_ID }
    })

    expect(create.isDone()).toBe(true)
  })

  it('creates a deal that has only a related organization', async () => {
    mockLookup(version, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const create = mockCreate(version, '/deals', { title: 'Solo', org_id: ORGANIZATION_ID })

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: { title: 'Solo', organization_match_value: ORGANIZATION_ID }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by id, leaves the id out of the body and does not write the match field', async () => {
    mockLookup(version, 'dealField', 'deal_external_id', 'ext-1', [DEAL_ID])
    mockLookup(version, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const update = mockUpdate(version, `/deals/${DEAL_ID}`, { title: 'Renamed', org_id: ORGANIZATION_ID })

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: {
        title: 'Renamed',
        organization_match_value: ORGANIZATION_ID,
        deal_match_field: 'deal_external_id',
        deal_match_value: 'ext-1'
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('updates a deal that has no related person or organization', async () => {
    mockLookup(version, 'dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const update = mockUpdate(version, `/deals/${DEAL_ID}`, { title: 'Renamed' })

    await testDestination.testAction('createUpdateDeal', {
      settings,
      mapping: { title: 'Renamed', deal_match_value: DEAL_ID }
    })

    expect(update.isDone()).toBe(true)
  })

  it('throws before sending when a new deal has no related person or organization', async () => {
    mockLookup(version, 'dealField', 'id', 'd1', [])
    const create = mockCreate(version, '/deals')

    await expect(
      testDestination.testAction('createUpdateDeal', {
        settings,
        mapping: { title: 'Orphan', deal_match_value: 'd1', custom_fields: { person_id: 5 } }
      })
    ).rejects.toThrow('No related organization or person, unable to create deal!')

    expect(create.isDone()).toBe(false)
  })
})
