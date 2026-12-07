import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import {
  settings,
  personVersions,
  featuresFor,
  mockCreate,
  mockFailedLookup,
  mockLookup,
  mockUpdate
} from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)
const PERSON_ID = 33333

describe.each(personVersions)('Pipedrive.createUpdatePerson shared behaviour (API v%i)', (version) => {
  afterEach(() => nock.cleanAll())

  it('creates the person when no match is found', async () => {
    mockLookup(version, 'personField', 'id', 'u1', [])
    const create = mockCreate(version, '/persons', { name: 'Ann' })

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features: featuresFor(version),
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('creates the person when the lookup fails', async () => {
    mockFailedLookup(version)
    const create = mockCreate(version, '/persons', { name: 'Ann' })

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features: featuresFor(version),
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates the person when a match is found', async () => {
    mockLookup(version, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const update = mockUpdate(version, `/persons/${PERSON_ID}`, { name: 'Ann' })

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features: featuresFor(version),
      mapping: { match_value: PERSON_ID, name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing person', async () => {
    mockLookup(version, 'personField', 'person_external_id', 'ext-1', [PERSON_ID])
    const update = mockUpdate(version, `/persons/${PERSON_ID}`, { name: 'Ann' })

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features: featuresFor(version),
      mapping: { match_field: 'person_external_id', match_value: 'ext-1', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })
})
