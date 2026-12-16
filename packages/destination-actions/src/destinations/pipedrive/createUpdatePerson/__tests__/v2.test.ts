import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../flags'
import {
  API_KEY,
  DOMAIN,
  settings,
  mockLookup,
  mockCreate,
  mockPersonFields
} from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)

const PERSON_ID = 33333
const base = `https://${DOMAIN}.pipedrive.com/api/v2`
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }

describe('Pipedrive.createUpdatePerson (API v2)', () => {
  beforeEach(() => mockPersonFields())
  afterEach(() => nock.cleanAll())

  it.each([400, 429, 500])('propagates a %i from the lookup and writes nothing', async (status: number) => {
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

  // The field list is cached per domain, so this test uses its own domain to get its own field list.
  it('converts custom field values with the field list, clears null and sends unknown keys as is', async () => {
    const domain = 'coercion-domain'
    const coercionBase = `https://${domain}.pipedrive.com/api/v2`
    nock(coercionBase)
      .get('/personFields')
      .query(true)
      .reply(200, { data: [{ field_code: 'score', field_type: 'double', is_custom_field: true, options: null }] })
    nock(coercionBase).get('/itemSearch/field').query(true).reply(200, { data: [] })
    const create = nock(coercionBase)
      .post('/persons', { custom_fields: { score: 42, other: 'x', cleared: null } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings: { ...settings, domain },
      features,
      mapping: { match_value: 'u1', custom_fields: { score: '42', other: 'x', cleared: null } }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends owner_id, org_id and label_ids from custom_fields as integers', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', owner_id: 9, org_id: 7, label_ids: [15, 14] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        custom_fields: { owner_id: '9', org_id: 7, label: '15', label_ids: [14, 'Hot lead'] }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('blanks out standard fields set to null in custom_fields when updating a person', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [PERSON_ID])
    const update = nock(base)
      .patch(`/persons/${PERSON_ID}`, {
        last_name: '',
        emails: [],
        phones: [],
        org_id: null,
        label_ids: [],
        notes: null
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        custom_fields: { last_name: null, email: null, phone: '', org_id: null, label_ids: [], notes: null }
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('rejects an invalid value and writes nothing', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = mockCreate(2, '/persons')

    await expect(
      testDestination.testAction('createUpdatePerson', {
        settings,
        features,
        mapping: { match_value: 'u1', name: 'Ann', custom_fields: { marketing_status: 'maybe' } }
      })
    ).rejects.toThrow('marketing_status must be one of: no_consent, unsubscribed, subscribed, archived.')

    expect(create.isDone()).toBe(false)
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
        api_token: API_KEY
      })
    )
    expect(received).not.toHaveProperty('return_item_ids')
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
      features: { [PIPEDRIVE_API_V2_PERSON_FLAG]: false },
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })
})

describe('Pipedrive.createUpdatePerson (API v2) full identify payloads', () => {
  beforeEach(() => mockPersonFields())
  afterEach(() => nock.cleanAll())

  const CUSTOM_KEY = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2'
  const event = createTestEvent({
    type: 'identify',
    userId: 'user-1',
    timestamp: '2026-01-02T03:04:05.678Z',
    traits: {
      name: 'Ann Lee',
      first_name: 'Ann',
      last_name: 'Lee',
      email: 'ann@example.com',
      phone: '+353851234567',
      title: 'Engineer',
      birthday: '1990-05-17',
      description: 'VIP customer',
      marketing_status: 'subscribed',
      track_open: 'consent_given',
      track_click: 'consent_declined',
      plan: 'premium',
      address: { street: '1 Main St', city: 'Dublin', country: 'Ireland', postal_code: 'D01' },
      skype: 'ann.skype'
    }
  })

  it('hoists standard fields mapped into custom_fields, as v1 mappings did', async () => {
    mockLookup(2, 'personField', 'id', 'user-1', [])
    const create = nock(base)
      .post('/persons', {
        emails: [{ value: 'ann@example.com', primary: true }],
        phones: [{ value: '+353851234567', primary: true }],
        add_time: '2026-01-02T03:04:05Z',
        visible_to: 3,
        first_name: 'Ann',
        last_name: 'Lee',
        job_title: 'Engineer',
        marketing_status: 'subscribed',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        birthday: '1990-05-17',
        notes: 'VIP customer',
        custom_fields: { [CUSTOM_KEY]: 'premium' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      event,
      mapping: {
        match_value: { '@path': '$.userId' },
        name: { '@path': '$.traits.name' },
        custom_fields: {
          first_name: { '@path': '$.traits.first_name' },
          last_name: { '@path': '$.traits.last_name' },
          email: { '@path': '$.traits.email' },
          phone: { '@path': '$.traits.phone' },
          add_time: { '@path': '$.timestamp' },
          visible_to: '3',
          job_title: { '@path': '$.traits.title' },
          marketing_status: { '@path': '$.traits.marketing_status' },
          track_open: { '@path': '$.traits.track_open' },
          track_click: { '@path': '$.traits.track_click' },
          birthday: { '@path': '$.traits.birthday' },
          notes: { '@path': '$.traits.description' },
          postal_address: { '@path': '$.traits.address.street' },
          im: { '@path': '$.traits.skype' },
          [CUSTOM_KEY]: { '@path': '$.traits.plan' }
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates a person with standard fields hoisted from custom_fields, and skips add_time', async () => {
    mockLookup(2, 'personField', 'email', 'ann@example.com', [PERSON_ID])
    const update = nock(base)
      .patch(`/persons/${PERSON_ID}`, {
        name: 'Ann Lee',
        emails: [{ value: 'ann@example.com', primary: true }],
        job_title: 'Engineer',
        notes: 'VIP customer',
        custom_fields: { [CUSTOM_KEY]: 'premium' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      event,
      mapping: {
        match_field: 'email',
        match_value: { '@path': '$.traits.email' },
        name: { '@path': '$.traits.name' },
        email: { '@path': '$.traits.email' },
        add_time: { '@path': '$.timestamp' },
        custom_fields: {
          job_title: { '@path': '$.traits.title' },
          notes: { '@path': '$.traits.description' },
          [CUSTOM_KEY]: { '@path': '$.traits.plan' }
        }
      }
    })

    expect(update.isDone()).toBe(true)
  })
})
