import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'

const testDestination = createTestIntegration(Destination)

const API_KEY = 'random string'
const DOMAIN = 'companydomain'
const NOTE_ID = 31338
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

describe('Pipedrive.createUpdateNote (API v1)', () => {
  afterEach(() => nock.cleanAll())

  it('sends the content and the related person, organization and deal on create', async () => {
    mockLookup('personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    mockLookup('organizationField', 'id', `${ORGANIZATION_ID}`, [ORGANIZATION_ID])
    mockLookup('dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const create = nock(base)
      .post('/notes', { content: 'Hello', person_id: PERSON_ID, org_id: ORGANIZATION_ID, deal_id: DEAL_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateNote', {
      settings,
      mapping: {
        content: 'Hello',
        person_match_value: PERSON_ID,
        organization_match_value: ORGANIZATION_ID,
        deal_match_value: DEAL_ID
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends lead_id as a string', async () => {
    const create = nock(base)
      .post('/notes', { content: 'Hello', lead_id: 'a1b2c3' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateNote', {
      settings,
      mapping: { content: 'Hello', lead_id: 'a1b2c3' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates by note id and leaves the id out of the body', async () => {
    const update = nock(base)
      .put(`/notes/${NOTE_ID}`, { content: 'New content' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateNote', {
      settings,
      mapping: { content: 'New content', note_id: NOTE_ID }
    })

    expect(update.isDone()).toBe(true)
  })

  it('leaves out related records that are not found', async () => {
    mockLookup('personField', 'id', 'p1', [])
    mockLookup('dealField', 'id', `${DEAL_ID}`, [DEAL_ID])
    const create = nock(base)
      .post('/notes', { content: 'Hello', deal_id: DEAL_ID })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdateNote', {
      settings,
      mapping: { content: 'Hello', person_match_value: 'p1', deal_match_value: DEAL_ID }
    })

    expect(create.isDone()).toBe(true)
  })

  it('throws before sending when nothing is linked to the note', async () => {
    mockLookup('personField', 'id', 'p1', [])
    const create = nock(base).post('/notes').query(true).reply(200)

    await expect(
      testDestination.testAction('createUpdateNote', {
        settings,
        mapping: { content: 'Hello', person_match_value: 'p1' }
      })
    ).rejects.toThrow('No related organization or person, unable to create/update note!')

    expect(create.isDone()).toBe(false)
  })
})
