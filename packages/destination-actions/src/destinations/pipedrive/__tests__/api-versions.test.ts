import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Destination from '../index'
import { PIPEDRIVE_API_V2_FLAG } from '../flags'
import { clearDefinitionsCache } from '../v2/definitions'

const testDestination = createTestIntegration(Destination)
const settings = { domain: 'testco', apiToken: 'token' }
const base = 'https://testco.pipedrive.com'
const v2 = { [PIPEDRIVE_API_V2_FLAG]: true }
const event = createTestEvent({ type: 'identify', userId: 'u1' })

const personFieldDefs = {
  success: true,
  data: [
    {
      key: 'label_ids',
      field_type: 'set',
      options: [
        { id: 14, label: 'Hot' },
        { id: 15, label: 'Cold' }
      ]
    },
    { key: 'abc_text', field_type: 'varchar' },
    { key: 'abc_num', field_type: 'double' },
    { key: 'abc_money', field_type: 'monetary' },
    { key: 'abc_date', field_type: 'date' },
    { key: 'abc_enum', field_type: 'enum', options: [{ id: 7, label: 'Big' }] }
  ],
  additional_data: { pagination: { more_items_in_collection: false } }
}

let body: any
let searchQuery: any

function mockSearch(entityPath: string, id: number | null) {
  nock(base)
    .get(entityPath)
    .query((q) => {
      searchQuery = q
      return true
    })
    .reply(200, { success: true, data: id ? [{ id }] : [] })
}

function mockWrite(method: 'post' | 'put' | 'patch', path: string) {
  return nock(base)
    [method](path, (b) => {
      body = b
      return true
    })
    .query(true)
    .reply(200, { success: true, data: { id: 1 } })
}

beforeEach(() => {
  nock.cleanAll()
  clearDefinitionsCache()
  body = undefined
  searchQuery = undefined
})

describe('Person', () => {
  describe('flag off (API v1)', () => {
    it('sends existing fields unchanged on create', async () => {
      mockSearch('/api/v1/itemSearch/field', null)
      mockWrite('post', '/api/v1/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        mapping: {
          match_value: 'u1',
          name: 'Ann',
          email: ['a@x.com'],
          phone: ['123'],
          visible_to: '3',
          add_time: '2026-01-02T03:04:05.000Z',
          custom_fields: { abc_text: 'hi' }
        }
      })
      expect(searchQuery.field_type).toBe('personField')
      expect(body).toEqual({
        name: 'Ann',
        email: ['a@x.com'],
        phone: ['123'],
        visible_to: '3',
        add_time: '2026-01-02T03:04:05.000Z',
        abc_text: 'hi'
      })
    })

    it('converts new fields to the v1 shape and resolves label names', async () => {
      mockSearch('/api/v1/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(200, personFieldDefs)
      mockWrite('post', '/api/v1/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        mapping: {
          match_value: 'u1',
          emails: [
            { value: 'a@x.com', label: 'work' },
            { value: 'b@x.com', primary: true }
          ],
          phones: [{ value: '555' }],
          postal_address: { value: '1 Main St' },
          label_ids: ['Hot', '15', 'Missing'],
          owner_id: 9
        }
      })
      expect(body).toEqual({
        email: [
          { value: 'a@x.com', primary: false, label: 'work' },
          { value: 'b@x.com', primary: true }
        ],
        phone: [{ value: '555', primary: true }],
        postal_address: '1 Main St',
        label_ids: [14, 15],
        owner_id: 9
      })
    })

    it('does not send create-only fields on update', async () => {
      mockSearch('/api/v1/itemSearch/field', 42)
      mockWrite('put', '/api/v1/persons/42')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        mapping: { match_value: 'u1', name: 'Ann', add_time: '2026-01-02T03:04:05.000Z' }
      })
      expect(body).toEqual({ name: 'Ann' })
    })
  })

  describe('flag on (API v2)', () => {
    it('creates with the v2 endpoint, plural contacts and nested custom fields', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(200, personFieldDefs)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: {
          match_value: 'u1',
          name: 'Ann',
          email: ['a@x.com', 'b@x.com'],
          phone: ['555'],
          visible_to: '3',
          add_time: '2026-01-02T03:04:05.678Z',
          custom_fields: {
            abc_text: 12,
            abc_num: '5.5',
            abc_money: '10',
            abc_date: '2030-01-02T10:00:00Z',
            abc_enum: 'Big',
            unknown_key: 'x'
          }
        }
      })
      expect(searchQuery).toMatchObject({ field: 'id', entity_type: 'person', match: 'exact' })
      expect(body).toEqual({
        name: 'Ann',
        emails: [
          { value: 'a@x.com', primary: true },
          { value: 'b@x.com', primary: false }
        ],
        phones: [{ value: '555', primary: true }],
        visible_to: 3,
        add_time: '2026-01-02T03:04:05Z',
        custom_fields: {
          abc_text: '12',
          abc_num: 5.5,
          abc_money: { value: 10 },
          abc_date: '2030-01-02',
          abc_enum: 7,
          unknown_key: 'x'
        }
      })
    })

    it('updates with PATCH and strips create-only fields', async () => {
      mockSearch('/api/v2/itemSearch/field', 42)
      mockWrite('patch', '/api/v2/persons/42')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_value: 'u1', name: 'Ann', add_time: '2026-01-02T03:04:05.000Z' }
      })
      expect(body).toEqual({ name: 'Ann' })
    })

    it('moves the standard keys out of custom_fields', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(200, personFieldDefs)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: {
          match_value: 'u1',
          name: 'Ann Smith',
          job_title: 'CTO',
          custom_fields: {
            job_title: 'ignored, typed field wins',
            marketing_status: 'subscribed',
            org_id: '77',
            first_name: 'Ann',
            last_name: 'Smith',
            label: 'Hot',
            abc_text: 'kept'
          }
        }
      })
      expect(body).toEqual({
        job_title: 'CTO',
        marketing_status: 'subscribed',
        org_id: 77,
        first_name: 'Ann',
        last_name: 'Smith',
        label_ids: [14],
        custom_fields: { abc_text: 'kept' }
      })
    })

    it('writes an email match field as an emails array on create', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_field: 'email', match_value: 'z@x.com', name: 'Zed' }
      })
      expect(body).toEqual({ name: 'Zed', emails: [{ value: 'z@x.com', primary: true }] })
    })

    it('nests a custom match field and sends values as-is when definitions cannot be loaded', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(403, {})
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_field: 'abc_text', match_value: 'm1', name: 'Zed', label_ids: ['Hot'] }
      })
      expect(body).toEqual({ name: 'Zed', label_ids: ['Hot'], custom_fields: { abc_text: 'm1' } })
    })

    it.each([429, 500])('throws a retryable error when the definitions fetch returns %s', async (status) => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(status, {})
      await expect(
        testDestination.testAction('createUpdatePerson', {
          event,
          settings,
          features: v2,
          mapping: { match_value: 'u1', name: 'Ann', custom_fields: { abc_num: '5' } }
        })
      ).rejects.toThrow('Could not load Pipedrive field definitions')
    })

    it('passes an explicit null custom value through so the field can be cleared', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(200, personFieldDefs)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_value: 'u1', name: 'Ann', custom_fields: { abc_num: null } }
      })
      expect(body).toEqual({ name: 'Ann', custom_fields: { abc_num: null } })
    })

    it('drops a value that cannot be converted and sends the rest', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      nock(base).get('/api/v1/personFields').query(true).reply(200, personFieldDefs)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_value: 'u1', name: 'Ann', custom_fields: { abc_num: 'not a number', abc_text: 'ok' } }
      })
      expect(body).toEqual({ name: 'Ann', custom_fields: { abc_text: 'ok' } })
    })

    it('fetches the definitions once and reuses them from the cache', async () => {
      const defs = nock(base).get('/api/v1/personFields').query(true).once().reply(200, personFieldDefs)
      for (let i = 0; i < 2; i++) {
        mockSearch('/api/v2/itemSearch/field', null)
        mockWrite('post', '/api/v2/persons')
        await testDestination.testAction('createUpdatePerson', {
          event,
          settings,
          features: v2,
          mapping: { match_value: 'u1', name: 'Ann', custom_fields: { abc_text: 'ok' } }
        })
      }
      expect(defs.isDone()).toBe(true)
    })

    it('does not fetch the definitions when there are no custom fields or option names', async () => {
      mockSearch('/api/v2/itemSearch/field', null)
      mockWrite('post', '/api/v2/persons')
      await testDestination.testAction('createUpdatePerson', {
        event,
        settings,
        features: v2,
        mapping: { match_value: 'u1', name: 'Ann', label_ids: ['14', 15] }
      })
      expect(body).toEqual({ name: 'Ann', label_ids: [14, 15] })
    })
  })
})

describe('Organization', () => {
  it('flag on: sends v2 shapes and resolves option names', async () => {
    mockSearch('/api/v2/itemSearch/field', null)
    nock(base)
      .get('/api/v1/organizationFields')
      .query(true)
      .reply(200, {
        success: true,
        data: [{ key: 'industry', field_type: 'enum', options: [{ id: 3, label: 'Software' }] }]
      })
    mockWrite('post', '/api/v2/organizations')
    await testDestination.testAction('createUpdateOrganization', {
      event,
      settings,
      features: v2,
      mapping: {
        match_value: 'g1',
        name: 'Acme',
        address: { value: '1 Main St' },
        industry: 'Software',
        employee_count: 10
      }
    })
    expect(body).toEqual({ name: 'Acme', address: { value: '1 Main St' }, industry: 3, employee_count: 10 })
  })

  it('flag off: sends the address as a string', async () => {
    mockSearch('/api/v1/itemSearch/field', 5)
    mockWrite('put', '/api/v1/organizations/5')
    await testDestination.testAction('createUpdateOrganization', {
      event,
      settings,
      mapping: { match_value: 'g1', name: 'Acme', address: { value: '1 Main St' } }
    })
    expect(body).toEqual({ name: 'Acme', address: '1 Main St' })
  })
})

describe('Deal', () => {
  const mapping = {
    person_match_value: 'u1',
    title: 'Big deal',
    value: '100',
    expected_close_date: '2030-01-02T00:00:00Z',
    probability: 40,
    owner_id: 9,
    label_ids: ['47'],
    won_time: '2030-01-02T10:00:00.000Z'
  }

  it('flag on: create uses v2 keys', async () => {
    nock(base)
      .get('/api/v2/itemSearch/field')
      .query(true)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('post', '/api/v2/deals')
    await testDestination.testAction('createUpdateDeal', { event, settings, features: v2, mapping })
    expect(body).toEqual({
      title: 'Big deal',
      value: 100,
      expected_close_date: '2030-01-02',
      probability: 40,
      owner_id: 9,
      person_id: 11,
      label_ids: [47],
      won_time: '2030-01-02T10:00:00Z'
    })
  })

  it('flag off: create uses v1 keys', async () => {
    nock(base)
      .get('/api/v1/itemSearch/field')
      .query(true)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('post', '/api/v1/deals')
    await testDestination.testAction('createUpdateDeal', { event, settings, mapping })
    expect(body).toEqual({
      title: 'Big deal',
      value: '100',
      expected_close_date: '2030-01-02T00:00:00Z',
      probability: 40,
      user_id: 9,
      person_id: 11,
      label: [47],
      won_time: '2030-01-02 10:00:00'
    })
  })

  it('does not send probability on update (v2)', async () => {
    nock(base)
      .get('/api/v2/itemSearch/field')
      .query(true)
      .times(2)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('patch', '/api/v2/deals/11')
    await testDestination.testAction('createUpdateDeal', {
      event,
      settings,
      features: v2,
      mapping: { ...mapping, deal_match_value: 'd1' }
    })
    expect(body.probability).toBeUndefined()
    expect(body.title).toBe('Big deal')
  })

  it('still requires a related person or organization', async () => {
    mockSearch('/api/v2/itemSearch/field', null)
    await expect(
      testDestination.testAction('createUpdateDeal', { event, settings, features: v2, mapping: { title: 'x' } })
    ).rejects.toThrow()
  })
})

describe('Activity', () => {
  const mapping = {
    person_match_value: 'u1',
    subject: 'Call Ann',
    due_date: '2030-01-02',
    done: true,
    busy: true,
    owner_id: 9,
    add_time: '2030-01-02T10:00:00.000Z',
    lead_id: 'lead-1',
    priority: '3'
  }

  it('flag on: create uses participants and v2 keys', async () => {
    nock(base)
      .get('/api/v2/itemSearch/field')
      .query(true)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('post', '/api/v2/activities')
    await testDestination.testAction('createUpdateActivity', { event, settings, features: v2, mapping })
    expect(body).toEqual({
      subject: 'Call Ann',
      due_date: '2030-01-02',
      done: true,
      busy: true,
      owner_id: 9,
      add_time: '2030-01-02T10:00:00Z',
      lead_id: 'lead-1',
      priority: 3,
      participants: [{ person_id: 11, primary: true }]
    })
  })

  it('flag off: create uses v1 keys', async () => {
    nock(base)
      .get('/api/v1/itemSearch/field')
      .query(true)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('post', '/api/v1/activities')
    await testDestination.testAction('createUpdateActivity', { event, settings, mapping })
    expect(body).toEqual({
      subject: 'Call Ann',
      due_date: '2030-01-02',
      done: 1,
      busy_flag: true,
      user_id: 9,
      add_time: '2030-01-02 10:00:00',
      lead_id: 'lead-1',
      priority: 3,
      person_id: 11
    })
  })

  it('flag on: update by activity_id uses PATCH and drops create-only fields', async () => {
    nock(base)
      .get('/api/v2/itemSearch/field')
      .query(true)
      .reply(200, { success: true, data: [{ id: 11 }] })
    mockWrite('patch', '/api/v2/activities/55')
    await testDestination.testAction('createUpdateActivity', {
      event,
      settings,
      features: v2,
      mapping: { ...mapping, activity_id: 55 }
    })
    expect(body.add_time).toBeUndefined()
    expect(body.lead_id).toBeUndefined()
    expect(body.subject).toBe('Call Ann')
  })
})
