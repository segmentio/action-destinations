import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { PIPEDRIVE_API_V2_FLAG } from '../../flags'
import { API_KEY, DOMAIN, settings, mockLookup, mockCreate } from '../../__tests__/__helpers__/versions'

const testDestination = createTestIntegration(Destination)

const PERSON_ID = 33333
const base = `https://${DOMAIN}.pipedrive.com/api/v2`
const features = { [PIPEDRIVE_API_V2_FLAG]: true }

describe('Pipedrive.createUpdatePerson (API v2)', () => {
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
        label_ids: [4, 5],
        marketing_status: 'subscribed',
        org_id: 7,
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
          label: ['4', 5],
          marketing_status: 'subscribed',
          org_id: '7',
          abc123: 'v'
        }
      }
    })

    expect(create.isDone()).toBe(true)
  })

  it('moves owner_id, birthday, notes and the tracking consent keys to the top level', async () => {
    mockLookup(2, 'personField', 'id', 'u1', [])
    const create = nock(base)
      .post('/persons', {
        name: 'Ann',
        owner_id: 9,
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
          owner_id: '9',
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

  it.each([
    [{ marketing_status: 'maybe' }, 'marketing_status must be one of: no_consent, unsubscribed, subscribed, archived.'],
    [{ track_open: 'yes' }, 'track_open must be one of: no_preference_set, consent_given, consent_declined.'],
    [
      { track_click: 'Consent_Given' },
      'track_click must be one of: no_preference_set, consent_given, consent_declined.'
    ],
    [{ owner_id: 'abc' }, 'owner_id must be a whole number.'],
    [{ org_id: 1.5 }, 'org_id must be a whole number.'],
    [{ label: ['4', 'x'] }, 'label must be a whole number.'],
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
