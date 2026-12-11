import type { RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import {
  buildPersonV2,
  createOrUpdatePersonByIdV2,
  hasContent,
  hasValue,
  toChoice,
  toContacts,
  toInstantMessengers,
  toNames,
  toNotes,
  toPostalAddress,
  toText,
  withContent
} from '../v2/functions'
import { MARKETING_STATUSES, TRACKING_CONSENTS } from '../v2/constants'

const PERSON_ID = 33333
const CUSTOM_KEY = '4f475e41efd194a0f0cccd46eb4f528b4db6a10a'

describe('buildPersonV2', () => {
  it('hoists every standard field placed in custom_fields', () => {
    const payload: Payload = {
      match_field: 'email',
      match_value: 'ann@example.com',
      custom_fields: {
        [CUSTOM_KEY]: 'Gold',
        first_name: 'Ann',
        last_name: 'Smith',
        phone: '+353851234567',
        add_time: '2021-01-02 03:04:05',
        visible_to: '3',
        job_title: 'Engineer',
        marketing_status: 'subscribed',
        track_open: 'consent_given',
        track_click: 'consent_declined',
        birthday: '1990-01-02',
        notes: 'VIP customer'
      }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      first_name: 'Ann',
      last_name: 'Smith',
      emails: [{ value: 'ann@example.com', primary: true }],
      phones: [{ value: '+353851234567', primary: true }],
      add_time: '2021-01-02T03:04:05Z',
      visible_to: 3,
      job_title: 'Engineer',
      marketing_status: 'subscribed',
      track_open: 'consent_given',
      track_click: 'consent_declined',
      birthday: '1990-01-02',
      notes: 'VIP customer',
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    })
  })

  it('hoists name, email and phone from custom_fields when they have no value of their own', () => {
    const payload: Payload = {
      match_value: 'u1',
      custom_fields: { name: 'Ann', email: ['ann@example.com', 'a@example.com'], phone: '123' }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      name: 'Ann',
      emails: [
        { value: 'ann@example.com', primary: true },
        { value: 'a@example.com', primary: false }
      ],
      phones: [{ value: '123', primary: true }]
    })
  })

  it('sends every field set through its own field', () => {
    const payload: Payload = {
      match_value: 'u1',
      first_name: 'Ann',
      last_name: 'Smith',
      email: ['ann@example.com', ' a@example.com '],
      phone: ['+353851234567'],
      add_time: '2021-01-02T03:04:05.678Z',
      visible_to: '3',
      job_title: 'Engineer',
      birthday: '1990-01-02',
      notes: 'VIP customer',
      postal_address: { value: '1 Main St, Dublin', locality: 'Dublin', country: 'IE', postal_code: 'D01' },
      im: [{ value: 'ann.skype', label: 'skype' }, { value: 'ann.wa' }],
      marketing_status: 'subscribed',
      track_open: 'consent_given',
      track_click: 'no_preference_set',
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      first_name: 'Ann',
      last_name: 'Smith',
      emails: [
        { value: 'ann@example.com', primary: true },
        { value: 'a@example.com', primary: false }
      ],
      phones: [{ value: '+353851234567', primary: true }],
      add_time: '2021-01-02T03:04:05Z',
      visible_to: 3,
      job_title: 'Engineer',
      birthday: '1990-01-02',
      notes: 'VIP customer',
      postal_address: { value: '1 Main St, Dublin', locality: 'Dublin', country: 'IE', postal_code: 'D01' },
      im: [
        { value: 'ann.skype', primary: true, label: 'skype' },
        { value: 'ann.wa', primary: false }
      ],
      marketing_status: 'subscribed',
      track_open: 'consent_given',
      track_click: 'no_preference_set',
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    })
  })

  it('prefers a field of its own over the same key in custom_fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      name: 'New',
      job_title: 'New title',
      notes: 'New notes',
      custom_fields: { name: 'Old', job_title: 'Old title', notes: 'Old notes' }
    }

    expect(buildPersonV2(payload, null)).toEqual({ name: 'New', job_title: 'New title', notes: 'New notes' })
  })

  it('sends name instead of a lone first_name or last_name when creating a person', () => {
    expect(buildPersonV2({ match_value: 'u1', name: 'Ann Smith', first_name: 'Ann' }, null)).toEqual({
      name: 'Ann Smith'
    })
    expect(buildPersonV2({ match_value: 'u1', name: 'Ann Smith', last_name: 'Smith' }, null)).toEqual({
      name: 'Ann Smith'
    })
  })

  it('sends name instead of a lone first_name or last_name when updating a person', () => {
    expect(buildPersonV2({ match_value: 'u1', name: 'Ann Smith', first_name: 'Ann' }, PERSON_ID)).toEqual({
      name: 'Ann Smith'
    })
    expect(buildPersonV2({ match_value: 'u1', name: 'Ann Smith', last_name: 'Smith' }, PERSON_ID)).toEqual({
      name: 'Ann Smith'
    })
  })

  it('sends a lone first_name or last_name alone when updating a person with no name', () => {
    expect(buildPersonV2({ match_value: 'u1', first_name: 'Ann' }, PERSON_ID)).toEqual({ first_name: 'Ann' })
  })

  it('writes the match value over the mapped value when creating a person', () => {
    expect(buildPersonV2({ match_field: 'name', match_value: 'Match', name: 'Mapped' }, null)).toEqual({
      name: 'Match'
    })
    expect(
      buildPersonV2({ match_field: CUSTOM_KEY, match_value: 'v', custom_fields: { [CUSTOM_KEY]: 'other' } }, null)
    ).toEqual({ custom_fields: { [CUSTOM_KEY]: 'v' } })
    expect(
      buildPersonV2({ match_field: 'email', match_value: 'match@example.com', email: ['other@example.com'] }, null)
    ).toEqual({ emails: [{ value: 'match@example.com', primary: true }] })
  })

  it('does not write the match value when updating a person', () => {
    expect(buildPersonV2({ match_field: 'email', match_value: 'ann@example.com', name: 'Ann' }, PERSON_ID)).toEqual({
      name: 'Ann'
    })
  })

  it('does not write id as the match field', () => {
    expect(buildPersonV2({ match_field: 'id', match_value: '5', name: 'Ann' }, null)).toEqual({ name: 'Ann' })
  })

  it('does not write an empty match value over the mapped value', () => {
    expect(buildPersonV2({ match_field: 'name', match_value: '', name: 'Mapped' }, null)).toEqual({ name: 'Mapped' })
  })

  it('sends add_time only when creating a person', () => {
    const payload: Payload = { match_value: 'u1', add_time: '2021-01-02 03:04:05' }

    expect(buildPersonV2(payload, null)).toEqual({ add_time: '2021-01-02T03:04:05Z' })
    expect(buildPersonV2(payload, PERSON_ID)).toEqual({})
  })

  it('drops postal_address and im from custom_fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      custom_fields: { postal_address: '1 Main St', im: 'ann.skype', [CUSTOM_KEY]: 'Gold' }
    }

    expect(buildPersonV2(payload, null)).toEqual({ custom_fields: { [CUSTOM_KEY]: 'Gold' } })
  })

  // Pipedrive's v2 API accepts owner, organization and labels, but this action does not support them yet.
  // Support may be added later. Until then they are in NON_CUSTOM_KEYS, so they are stripped from
  // custom_fields instead of being sent inside it, where Pipedrive would reject the whole request.
  it('strips owner_id, org_id, label and label_ids from custom_fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      name: 'Ann',
      custom_fields: { owner_id: 9, org_id: '7', label: ['4'], label_ids: [4], [CUSTOM_KEY]: 'Gold' }
    }

    expect(buildPersonV2(payload, null)).toEqual({ name: 'Ann', custom_fields: { [CUSTOM_KEY]: 'Gold' } })
  })

  it('keeps null custom field values so they can be cleared, and drops empty standard fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      name: '',
      custom_fields: { [CUSTOM_KEY]: null, notes: '', job_title: null }
    }

    expect(buildPersonV2(payload, null)).toEqual({ custom_fields: { [CUSTOM_KEY]: null } })
  })

  it('returns an empty person when nothing has a value', () => {
    expect(buildPersonV2({ match_value: 'u1' }, PERSON_ID)).toEqual({})
  })

  it.each([
    [{ job_title: { a: 1 } }, 'job_title must be text.'],
    [{ marketing_status: 'maybe' }, 'marketing_status must be one of: no_consent, unsubscribed, subscribed, archived.'],
    [{ notes: 'x'.repeat(10001) }, 'notes must be 10000 characters or fewer.']
  ])('rejects an invalid hoisted value %j', (custom_fields: Record<string, unknown>, message: string) => {
    expect(() => buildPersonV2({ match_value: 'u1', custom_fields }, null)).toThrow(message)
  })
})

describe('createOrUpdatePersonByIdV2', () => {
  const person = { name: 'Ann' }

  it('creates the person with POST when there is no id', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200 })

    await createOrUpdatePersonByIdV2(request as unknown as RequestClient, 'companydomain', null, person)

    expect(request).toHaveBeenCalledWith('https://companydomain.pipedrive.com/api/v2/persons', {
      method: 'post',
      json: person
    })
  })

  it('updates the person with PATCH when there is an id', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200 })

    await createOrUpdatePersonByIdV2(request as unknown as RequestClient, 'companydomain', PERSON_ID, person)

    expect(request).toHaveBeenCalledWith(`https://companydomain.pipedrive.com/api/v2/persons/${PERSON_ID}`, {
      method: 'patch',
      json: person
    })
  })
})

describe('toContacts', () => {
  it('returns undefined when there is no value', () => {
    expect(toContacts('email', undefined)).toBeUndefined()
    expect(toContacts('email', null)).toBeUndefined()
    expect(toContacts('email', '')).toBeUndefined()
  })

  it('wraps a single value as the primary contact', () => {
    expect(toContacts('email', 'ann@example.com')).toEqual([{ value: 'ann@example.com', primary: true }])
  })

  it('trims values, drops blank ones and makes the first one primary', () => {
    expect(toContacts('email', [' ', ' ann@example.com ', '', 'a@example.com'])).toEqual([
      { value: 'ann@example.com', primary: true },
      { value: 'a@example.com', primary: false }
    ])
  })

  it('returns undefined when every value is blank', () => {
    expect(toContacts('email', ['', ' '])).toBeUndefined()
  })

  it('sends a number as text', () => {
    expect(toContacts('phone', 353851234567)).toEqual([{ value: '353851234567', primary: true }])
  })

  it('rejects a value that is not text', () => {
    expect(() => toContacts('email', [{ value: 'ann@example.com' }])).toThrow('email must be text.')
  })
})

describe('toNames', () => {
  it('returns nothing when no name is set', () => {
    expect(toNames({}, true)).toEqual({})
    expect(toNames({ name: '', first_name: '', last_name: '' }, false)).toEqual({})
  })

  it('returns name when no first_name or last_name is set', () => {
    expect(toNames({ name: 'Ann Smith' }, true)).toEqual({ name: 'Ann Smith' })
    expect(toNames({ name: 'Ann Smith' }, false)).toEqual({ name: 'Ann Smith' })
  })

  it('returns first_name and last_name instead of name when both are set', () => {
    expect(toNames({ name: 'Ann Smith', first_name: 'Ann', last_name: 'Smith' }, true)).toEqual({
      first_name: 'Ann',
      last_name: 'Smith'
    })
    expect(toNames({ name: 'Ann Smith', first_name: 'Ann', last_name: 'Smith' }, false)).toEqual({
      first_name: 'Ann',
      last_name: 'Smith'
    })
  })

  it('returns name instead of a lone first_name or last_name', () => {
    expect(toNames({ name: 'Ann Smith', first_name: 'Ann' }, true)).toEqual({ name: 'Ann Smith' })
    expect(toNames({ name: 'Ann Smith', last_name: 'Smith' }, true)).toEqual({ name: 'Ann Smith' })
    expect(toNames({ name: 'Ann Smith', first_name: 'Ann' }, false)).toEqual({ name: 'Ann Smith' })
    expect(toNames({ name: 'Ann Smith', last_name: 'Smith' }, false)).toEqual({ name: 'Ann Smith' })
  })

  it('on create without name, pairs a lone first_name or last_name with an empty part', () => {
    expect(toNames({ first_name: 'Ann' }, true)).toEqual({ first_name: 'Ann', last_name: '' })
    expect(toNames({ last_name: 'Smith' }, true)).toEqual({ first_name: '', last_name: 'Smith' })
  })

  it('on update without name, returns a lone first_name or last_name', () => {
    expect(toNames({ first_name: 'Ann' }, false)).toEqual({ first_name: 'Ann' })
    expect(toNames({ last_name: 'Smith' }, false)).toEqual({ last_name: 'Smith' })
  })

  it('throws when a name part is not text', () => {
    expect(() => toNames({ first_name: { a: 1 } }, true)).toThrow('first_name must be text.')
    expect(() => toNames({ name: ['Ann'] }, true)).toThrow('name must be text.')
  })
})

describe('toText', () => {
  it('returns undefined when there is no value', () => {
    expect(toText('job_title', undefined)).toBeUndefined()
    expect(toText('job_title', null)).toBeUndefined()
    expect(toText('job_title', '')).toBeUndefined()
  })

  it('returns text, numbers and booleans as text', () => {
    expect(toText('job_title', 'Engineer')).toBe('Engineer')
    expect(toText('job_title', 42)).toBe('42')
    expect(toText('job_title', false)).toBe('false')
  })

  it('rejects objects and lists', () => {
    expect(() => toText('job_title', { a: 1 })).toThrow('job_title must be text.')
    expect(() => toText('job_title', ['Engineer'])).toThrow('job_title must be text.')
  })
})

describe('toChoice', () => {
  it('returns undefined when there is no value', () => {
    expect(toChoice('marketing_status', undefined, MARKETING_STATUSES)).toBeUndefined()
    expect(toChoice('marketing_status', '', MARKETING_STATUSES)).toBeUndefined()
  })

  it('returns a value that is one of the choices', () => {
    expect(toChoice('marketing_status', 'archived', MARKETING_STATUSES)).toBe('archived')
    expect(toChoice('track_open', 'consent_declined', TRACKING_CONSENTS)).toBe('consent_declined')
  })

  it('rejects any other value, including a different case or the display label', () => {
    expect(() => toChoice('track_click', 'Consent_Given', TRACKING_CONSENTS)).toThrow(
      'track_click must be one of: no_preference_set, consent_given, consent_declined.'
    )
    expect(() => toChoice('marketing_status', 'Subscribed', MARKETING_STATUSES)).toThrow(
      'marketing_status must be one of: no_consent, unsubscribed, subscribed, archived.'
    )
  })
})

describe('toNotes', () => {
  it('returns undefined when there is no value', () => {
    expect(toNotes(undefined)).toBeUndefined()
    expect(toNotes('')).toBeUndefined()
  })

  it('returns notes up to the maximum length', () => {
    expect(toNotes('VIP')).toBe('VIP')
    expect(toNotes('x'.repeat(10000))).toHaveLength(10000)
  })

  it('rejects notes over the maximum length', () => {
    expect(() => toNotes('x'.repeat(10001))).toThrow('notes must be 10000 characters or fewer.')
  })
})

describe('toPostalAddress', () => {
  it('returns undefined when there is no address', () => {
    expect(toPostalAddress(undefined)).toBeUndefined()
  })

  it('keeps every part that has a value', () => {
    const address = {
      value: '123 Main St, Apt 1, Sunnyvale, CA 94085, USA',
      country: 'USA',
      admin_area_level_1: 'CA',
      admin_area_level_2: 'Santa Clara',
      locality: 'Sunnyvale',
      sublocality: 'Downtown',
      route: 'Main St',
      street_number: '123',
      subpremise: 'Apt 1',
      postal_code: '94085'
    }

    expect(toPostalAddress(address)).toEqual(address)
  })

  it('drops blank parts', () => {
    expect(toPostalAddress({ value: '1 Main St', country: '', postal_code: 'D01' })).toEqual({
      value: '1 Main St',
      postal_code: 'D01'
    })
  })

  it('returns undefined when every part is blank', () => {
    expect(toPostalAddress({ value: '', country: '' })).toBeUndefined()
  })
})

describe('toInstantMessengers', () => {
  it('returns undefined when there are no accounts', () => {
    expect(toInstantMessengers(undefined)).toBeUndefined()
    expect(toInstantMessengers([])).toBeUndefined()
    expect(toInstantMessengers([{ value: '' }])).toBeUndefined()
  })

  it('makes the first account primary when none is marked', () => {
    expect(toInstantMessengers([{ value: 'a' }, { value: 'b' }])).toEqual([
      { value: 'a', primary: true },
      { value: 'b', primary: false }
    ])
  })

  it('makes the first account primary when every account is marked false', () => {
    expect(
      toInstantMessengers([
        { value: 'a', primary: false },
        { value: 'b', primary: false }
      ])
    ).toEqual([
      { value: 'a', primary: true },
      { value: 'b', primary: false }
    ])
  })

  it('keeps the account marked primary', () => {
    expect(toInstantMessengers([{ value: 'a' }, { value: 'b', primary: true }])).toEqual([
      { value: 'a', primary: false },
      { value: 'b', primary: true }
    ])
  })

  it('keeps only the first account marked primary when several are marked', () => {
    expect(toInstantMessengers([{ value: 'a' }, { value: 'b', primary: true }, { value: 'c', primary: true }])).toEqual(
      [
        { value: 'a', primary: false },
        { value: 'b', primary: true },
        { value: 'c', primary: false }
      ]
    )
  })

  it('drops blank accounts before choosing the primary', () => {
    expect(toInstantMessengers([{ value: '' }, { value: 'a' }])).toEqual([{ value: 'a', primary: true }])
  })

  it('sends the label only when it has a value', () => {
    expect(
      toInstantMessengers([
        { value: 'a', label: 'skype' },
        { value: 'b', label: '' }
      ])
    ).toEqual([
      { value: 'a', primary: true, label: 'skype' },
      { value: 'b', primary: false }
    ])
  })
})

describe('hasValue', () => {
  it.each([undefined, null, ''])('is false for %j', (value: unknown) => {
    expect(hasValue(value)).toBe(false)
  })

  it.each([' ', 0, false, [], {}])('is true for %j', (value: unknown) => {
    expect(hasValue(value)).toBe(true)
  })
})

describe('hasContent', () => {
  it.each([undefined, null, '', [], {}, { a: '' }, { a: null }])('is false for %j', (value: unknown) => {
    expect(hasContent(value)).toBe(false)
  })

  it.each(['a', 0, false, [''], { a: '', b: 'x' }])('is true for %j', (value: unknown) => {
    expect(hasContent(value)).toBe(true)
  })
})

describe('withContent', () => {
  it('keeps only the entries that have content', () => {
    expect(withContent({ a: '', b: null, c: [], d: { x: '' }, e: 'v', f: 0, g: false, h: { x: 'y' } })).toEqual({
      e: 'v',
      f: 0,
      g: false,
      h: { x: 'y' }
    })
  })
})
