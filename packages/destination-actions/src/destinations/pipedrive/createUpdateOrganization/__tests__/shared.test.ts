import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import {
  settings,
  versions,
  mockCreate,
  mockFailedLookup,
  mockLookup,
  mockUpdate
} from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)
const ORGANIZATION_ID = 44444

describe.each(versions)('Pipedrive.createUpdateOrganization shared behaviour (API v%i)', (version) => {
  afterEach(() => nock.cleanAll())

  it('creates the organization when no match is found', async () => {
    mockLookup(version, 'organizationField', 'id', 'g1', [])
    const create = mockCreate(version, '/organizations', { name: 'Acme' })

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', name: 'Acme' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('creates the organization when the lookup fails', async () => {
    mockFailedLookup(version)
    const create = mockCreate(version, '/organizations', { name: 'Acme' })

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: 'g1', name: 'Acme' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates the organization when a match is found', async () => {
    mockLookup(version, 'organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    const update = mockUpdate(version, `/organizations/${ORGANIZATION_ID}`, { name: 'Acme' })

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_value: ORGANIZATION_ID, name: 'Acme' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing organization', async () => {
    mockLookup(version, 'organizationField', 'org_external_id', 'ext-1', [ORGANIZATION_ID])
    const update = mockUpdate(version, `/organizations/${ORGANIZATION_ID}`, { name: 'Acme' })

    await testDestination.testAction('createUpdateOrganization', {
      settings,
      mapping: { match_field: 'org_external_id', match_value: 'ext-1', name: 'Acme' }
    })

    expect(update.isDone()).toBe(true)
  })
})
