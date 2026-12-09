import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { settings, versions, mockCreate, mockLookup, mockUpdate } from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)
const ACTIVITY_ID = 65536

describe.each(versions)('Pipedrive.createUpdateActivity shared behaviour (API v%i)', (version) => {
  afterEach(() => nock.cleanAll())

  it('creates an activity', async () => {
    const create = mockCreate(version, '/activities', { subject: 'Call', type: 'call', note: 'Private note' })

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { subject: 'Call', type: 'call', note: 'Private note' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by activity id and leaves the id out of the body', async () => {
    const update = mockUpdate(version, `/activities/${ACTIVITY_ID}`, { subject: 'Call' })

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { activity_id: ACTIVITY_ID, subject: 'Call' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('leaves out related records that are not found', async () => {
    mockLookup(version, 'personField', 'id', 'p1', [])
    const create = mockCreate(version, '/activities', { subject: 'Call' })

    await testDestination.testAction('createUpdateActivity', {
      settings,
      mapping: { subject: 'Call', person_match_value: 'p1' }
    })

    expect(create.isDone()).toBe(true)
  })
})
