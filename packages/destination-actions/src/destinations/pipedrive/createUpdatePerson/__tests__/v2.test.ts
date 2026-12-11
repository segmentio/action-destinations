import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { PIPEDRIVE_API_V2_FLAG } from '../../flags'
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
const features = { [PIPEDRIVE_API_V2_FLAG]: true }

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

  it('sends every typed field on create in the v2 format', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        emails: [
          { value: 'ann@example.com', primary: true },
          { value: 'a@example.com', primary: false }
        ],
        phones: [{ value: '+353851234567', primary: true }],
        add_time: '2021-01-02T03:04:05Z',
        visible_to: 3
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com', 'a@example.com'],
        phone: ['+353851234567'],
        add_time: '2021-01-02T03:04:05.678Z',
        visible_to: '3'
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('reads an epoch seconds add_time as seconds', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', add_time: '2023-11-14T22:13:20Z' })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      event: createTestEvent({ traits: { created_at: 1700000000 } }),
      mapping: { match_value: 'u1', name: 'Ann', add_time: { '@path': '$.traits.created_at' } }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not send add_time on update, because Pipedrive rejects it', async () => {
    mockLookup(2, 'personField', 'id', `${PERSON_ID}`, [PERSON_ID])
    const update = nock(base)
      .patch(`/persons/${PERSON_ID}`, { name: 'Ann', visible_to: 1 })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: PERSON_ID,
        name: 'Ann',
        add_time: '2021-01-02T03:04:05.000Z',
        visible_to: '1'
      }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends the match value as the only primary email, replacing the email array', async () => {
    mockLookup(2, 'personField', 'email', 'match@example.com', [])
    const create = nock(base)
      .post('/persons', { emails: [{ value: 'match@example.com', primary: true }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'email', match_value: 'match@example.com', email: ['other@example.com'] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends the match value as the only primary phone', async () => {
    mockLookup(2, 'personField', 'phone', '+353851234567', [])
    const create = nock(base)
      .post('/persons', { phones: [{ value: '+353851234567', primary: true }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'phone', match_value: '+353851234567' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('writes a custom match field under custom_fields on create', async () => {
    mockLookup(2, 'personField', 'person_external_id', 'ext-1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', custom_fields: { person_external_id: 'ext-1' } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'person_external_id', match_value: 'ext-1', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write id as the match field onto the new person', async () => {
    mockLookup(2, 'personField', 'id', '999', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'id', match_value: '999', name: 'Ann' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('nests custom fields and keeps null so a value can be cleared', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        custom_fields: { abc123: 'custom value', number: 5, cleared: null }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        custom_fields: { abc123: 'custom value', number: 5, cleared: null }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('moves standard keys placed in custom_fields to the top level', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        job_title: 'Engineer',
        first_name: 'Ann',
        last_name: 'Smith',
        marketing_status: 'subscribed',
        custom_fields: { abc123: 'v' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann Smith',
        custom_fields: {
          job_title: 'Engineer',
          first_name: 'Ann',
          last_name: 'Smith',
          marketing_status: 'subscribed',
          abc123: 'v'
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('creates the person from name when the user has a first name but no last name', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      event: createTestEvent({ userId: 'u1', traits: { name: 'Ann', first_name: 'Ann' } }),
      mapping: {
        match_value: { '@path': '$.userId' },
        name: { '@path': '$.traits.name' },
        custom_fields: {
          first_name: { '@path': '$.traits.first_name' },
          last_name: { '@path': '$.traits.last_name' }
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('moves birthday, notes and the tracking consent keys to the top level', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        birthday: '1990-01-02',
        notes: 'hello',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        custom_fields: { abc123: 'v' }
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        custom_fields: {
          birthday: '1990-01-02',
          notes: 'hello',
          track_open: 'consent_given',
          track_click: 'consent_declined',
          abc123: 'v'
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('ignores postal_address and im in custom_fields', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        custom_fields: { postal_address: '1 Main St', im: 'ann-skype' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  // Pipedrive's v2 API accepts owner, organization and labels, but this action does not support them yet.
  // Support may be added later. Until then they are stripped from custom_fields so the rest of the person is still written.
  it('strips owner_id, org_id, label and label_ids from custom_fields', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', custom_fields: { abc123: 'v' } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        custom_fields: { owner_id: '9', org_id: 7, label: ['4', 5], label_ids: [4], abc123: 'v' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it.each([
    [{ marketing_status: 'maybe' }, 'marketing_status must be one of: no_consent, unsubscribed, subscribed, archived.'],
    [{ track_open: 'yes' }, 'track_open must be one of: no_preference_set, consent_given, consent_declined.'],
    [
      { track_click: 'Consent_Given' },
      'track_click must be one of: no_preference_set, consent_given, consent_declined.'
    ],
    [{ notes: 'x'.repeat(10001) }, 'notes must be 10000 characters or fewer.'],
    [{ job_title: { a: 1 } }, 'job_title must be text.']
  ])(
    'rejects an invalid value in custom_fields %j',
    async (custom_fields: Record<string, unknown>, message: string) => {
      mockLookup(2, 'personField', 'id', 'u1', [])
      const create = mockCreate(2, '/persons')

      await expect(
        testDestination.testAction('createUpdatePerson', {
          settings,
          features,
          mapping: { match_value: 'u1', name: 'Ann', custom_fields }
        })
      ).rejects.toThrow(message)

      expect(create.isDone()).toBe(false)
    }
  )

  it('moves name, email and phone out of custom_fields, and prefers their own fields', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        emails: [{ value: 'ann@example.com', primary: true }],
        phones: [{ value: '123', primary: true }]
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        email: ['ann@example.com'],
        custom_fields: { name: 'Override', email: 'a@b.com', phone: '123' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends the match value as the name on create when matching by name', async () => {
    mockLookup(2, 'personField', 'name', 'Ann', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'name', match_value: 'Ann', name: 'Other' }
    })

    expect(create.isDone()).toBe(true)
  })

  it('does not write the match field onto an existing person', async () => {
    mockLookup(2, 'personField', 'email', 'match@example.com', [PERSON_ID])
    const update = nock(base).patch(`/persons/${PERSON_ID}`, { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_field: 'email', match_value: 'match@example.com', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('sends nothing for contacts that are empty', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_value: 'u1', name: 'Ann', email: ['', '  '], phone: [] }
    })

    expect(create.isDone()).toBe(true)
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

  it('sends the dedicated fields in the v2 format', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        first_name: 'Ann',
        last_name: 'Smith',
        job_title: 'Engineer',
        marketing_status: 'subscribed',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        birthday: '1990-01-02',
        notes: 'hello',
        postal_address: { value: '1 Main St', country: 'IE' },
        im: [{ value: 'ann-skype', primary: true, label: 'work' }]
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        first_name: 'Ann',
        last_name: 'Smith',
        job_title: 'Engineer',
        marketing_status: 'subscribed',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        birthday: '1990-01-02',
        notes: 'hello',
        postal_address: { value: '1 Main St', country: 'IE' },
        im: [{ value: 'ann-skype', primary: true, label: 'work' }]
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('prefers a dedicated field over the same key in custom_fields', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', job_title: 'Engineer', notes: 'new', custom_fields: { abc123: 'v' } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        job_title: 'Engineer',
        notes: 'new',
        custom_fields: { job_title: 'Old', notes: 'old', abc123: 'v' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('sends only the known, non-blank postal_address parts', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', postal_address: { value: '1 Main St', postal_code: 'D01' } })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        postal_address: { value: '1 Main St', country: '', postal_code: 'D01', street: 'Main St' }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('drops blank im accounts and keeps the account marked primary', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        im: [
          { value: 'a', primary: false },
          { value: 'b', primary: true, label: 'skype' }
        ]
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        im: [{ value: '' }, { value: 'a' }, { value: 'b', primary: true, label: 'skype' }]
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('drops an im account whose mapped value is missing instead of failing the event', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', { name: 'Ann', im: [{ value: 'ann.skype', primary: true, label: 'skype' }] })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      event: createTestEvent({ traits: { skype: 'ann.skype' } }),
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        im: [
          { value: { '@path': '$.traits.whatsapp' }, label: 'whatsapp' },
          { value: { '@path': '$.traits.skype' }, label: 'skype' }
        ]
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('makes the first im account primary when none is marked', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        im: [
          { value: 'a', primary: true },
          { value: 'b', primary: false }
        ]
      })
      .query({ api_token: API_KEY })
      .reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: { match_value: 'u1', name: 'Ann', im: [{ value: 'a' }, { value: 'b' }] }
    })

    expect(create.isDone()).toBe(true)
  })

  it('ignores dedicated fields that are empty', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base).post('/persons', { name: 'Ann' }).query({ api_token: API_KEY }).reply(200)

    await testDestination.testAction('createUpdatePerson', {
      settings,
      features,
      mapping: {
        match_value: 'u1',
        name: 'Ann',
        first_name: '',
        notes: '',
        im: [],
        postal_address: { value: '', country: '' }
      }
    })

    expect(create.isDone()).toBe(true)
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
      features: { [PIPEDRIVE_API_V2_FLAG]: false },
      mapping: { match_value: 'u1', name: 'Ann' }
    })

    expect(update.isDone()).toBe(true)
  })

  it('ignores the dedicated fields on API v1', async () => {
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
      features: { [PIPEDRIVE_API_V2_FLAG]: false },
      mapping: { match_value: 'u1', name: 'Ann', first_name: 'X', job_title: 'J', notes: 'n', im: [{ value: 'a' }] }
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
      skype: 'ann.skype',
      whatsapp: '+353850000000'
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

  it('creates a person from the dedicated fields', async () => {
    mockLookup(2, 'personField', 'id', 'user-1', [])
    const create = nock(base)
      .post('/persons', {
        emails: [{ value: 'ann@example.com', primary: true }],
        phones: [{ value: '+353851234567', primary: true }],
        add_time: '2026-01-02T03:04:05Z',
        visible_to: 7,
        first_name: 'Ann',
        last_name: 'Lee',
        job_title: 'Engineer',
        marketing_status: 'subscribed',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        birthday: '1990-05-17',
        notes: 'VIP customer',
        postal_address: { route: '1 Main St', locality: 'Dublin', country: 'Ireland', postal_code: 'D01' },
        im: [
          { value: 'ann.skype', primary: false, label: 'skype' },
          { value: '+353850000000', primary: true, label: 'whatsapp' }
        ],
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
        first_name: { '@path': '$.traits.first_name' },
        last_name: { '@path': '$.traits.last_name' },
        email: { '@path': '$.traits.email' },
        phone: { '@path': '$.traits.phone' },
        add_time: { '@path': '$.timestamp' },
        visible_to: '7',
        job_title: { '@path': '$.traits.title' },
        birthday: { '@path': '$.traits.birthday' },
        notes: { '@path': '$.traits.description' },
        postal_address: {
          route: { '@path': '$.traits.address.street' },
          locality: { '@path': '$.traits.address.city' },
          country: { '@path': '$.traits.address.country' },
          postal_code: { '@path': '$.traits.address.postal_code' }
        },
        im: [
          { value: { '@path': '$.traits.skype' }, label: 'skype' },
          { value: { '@path': '$.traits.whatsapp' }, label: 'whatsapp', primary: true }
        ],
        marketing_status: { '@path': '$.traits.marketing_status' },
        track_open: { '@path': '$.traits.track_open' },
        track_click: { '@path': '$.traits.track_click' },
        custom_fields: { [CUSTOM_KEY]: { '@path': '$.traits.plan' } }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('updates a person from the dedicated fields, preferring them over custom_fields and skipping add_time', async () => {
    mockLookup(2, 'personField', 'email', 'ann@example.com', [PERSON_ID])
    const update = nock(base)
      .patch(`/persons/${PERSON_ID}`, {
        name: 'Ann Lee',
        emails: [{ value: 'ann@example.com', primary: true }],
        job_title: 'Engineer',
        notes: 'VIP customer',
        postal_address: { locality: 'Dublin' },
        im: [{ value: 'ann.skype', primary: true }],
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
        job_title: { '@path': '$.traits.title' },
        notes: { '@path': '$.traits.description' },
        postal_address: { locality: { '@path': '$.traits.address.city' } },
        im: [{ value: { '@path': '$.traits.skype' } }],
        custom_fields: {
          job_title: 'Old title',
          notes: 'Old notes',
          [CUSTOM_KEY]: { '@path': '$.traits.plan' }
        }
      }
    })

    expect(update.isDone()).toBe(true)
  })
})
