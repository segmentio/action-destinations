import type { RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import {
  buildPersonV2,
  createOrUpdatePersonByIdV2,
  hasContent,
  hasValue,
  isEmpty,
  toChoice,
  toContacts,
  toId,
  toLabelIds,
  toNames,
  toNotes,
  toRfc3339,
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
      name: 'Ann Smith',
      email: ['ann@example.com', ' a@example.com '],
      phone: ['+353851234567'],
      add_time: '2021-01-02T03:04:05.678Z',
      visible_to: '3',
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      name: 'Ann Smith',
      emails: [
        { value: 'ann@example.com', primary: true },
        { value: 'a@example.com', primary: false }
      ],
      phones: [{ value: '+353851234567', primary: true }],
      add_time: '2021-01-02T03:04:05Z',
      visible_to: 3,
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    })
  })

  it('prefers a field of its own over the same key in custom_fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      name: 'New',
      email: ['new@example.com'],
      custom_fields: { name: 'Old', email: 'old@example.com', job_title: 'Title' }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      name: 'New',
      emails: [{ value: 'new@example.com', primary: true }],
      job_title: 'Title'
    })
  })

  it('sends name instead of a lone first_name or last_name when creating a person', () => {
    expect(buildPersonV2({ match_value: 'u1', name: 'Ann Smith', custom_fields: { first_name: 'Ann' } }, null)).toEqual(
      { name: 'Ann Smith' }
    )
    expect(
      buildPersonV2({ match_value: 'u1', name: 'Ann Smith', custom_fields: { last_name: 'Smith' } }, null)
    ).toEqual({ name: 'Ann Smith' })
  })

  it('sends name instead of a lone first_name or last_name when updating a person', () => {
    expect(
      buildPersonV2({ match_value: 'u1', name: 'Ann Smith', custom_fields: { first_name: 'Ann' } }, PERSON_ID)
    ).toEqual({ name: 'Ann Smith' })
    expect(
      buildPersonV2({ match_value: 'u1', name: 'Ann Smith', custom_fields: { last_name: 'Smith' } }, PERSON_ID)
    ).toEqual({ name: 'Ann Smith' })
  })

  it('sends a lone first_name or last_name alone when updating a person with no name', () => {
    expect(buildPersonV2({ match_value: 'u1', custom_fields: { first_name: 'Ann' } }, PERSON_ID)).toEqual({
      first_name: 'Ann'
    })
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

  it('moves owner_id, org_id, label and label_ids out of custom_fields', () => {
    const payload: Payload = {
      match_value: 'u1',
      name: 'Ann',
      custom_fields: { owner_id: 9, org_id: '7', label: '5', label_ids: [4], [CUSTOM_KEY]: 'Gold' }
    }

    expect(buildPersonV2(payload, null)).toEqual({
      name: 'Ann',
      owner_id: 9,
      org_id: 7,
      label_ids: [5, 4],
      custom_fields: { [CUSTOM_KEY]: 'Gold' }
    })
  })

  it('fails when owner_id or org_id is not a positive whole number', () => {
    expect(() => buildPersonV2({ match_value: 'u1', custom_fields: { owner_id: 'abc' } }, null)).toThrow(
      'owner_id must be a positive whole number.'
    )
    expect(() => buildPersonV2({ match_value: 'u1', custom_fields: { org_id: 'Acme' } }, null)).toThrow(
      'org_id must be a positive whole number.'
    )
    expect(() => buildPersonV2({ match_value: 'u1', custom_fields: { owner_id: 0 } }, PERSON_ID)).toThrow(
      'owner_id must be a positive whole number.'
    )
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

  it.each([null, '', []])('on update, blanks out standard fields in custom_fields set to %j', (empty: unknown) => {
    const keys = ['last_name', 'email', 'phone', 'org_id', 'label_ids', 'job_title', 'birthday', 'notes']
    const payload: Payload = { match_value: 'u1', custom_fields: Object.fromEntries(keys.map((key) => [key, empty])) }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({
      last_name: '',
      emails: [],
      phones: [],
      org_id: null,
      label_ids: [],
      job_title: null,
      birthday: null,
      notes: null
    })
  })

  it('on create, leaves out standard fields in custom_fields that are empty', () => {
    const payload: Payload = {
      match_value: 'u1',
      custom_fields: { first_name: null, email: [], phone: '', org_id: null, label: [], job_title: [], notes: '' }
    }

    expect(buildPersonV2(payload, null)).toEqual({})
  })

  it('does not blank out a field that has a value of its own', () => {
    const payload: Payload = { match_value: 'u1', email: ['ann@example.com'], custom_fields: { email: null } }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({ emails: [{ value: 'ann@example.com', primary: true }] })
  })

  it('sends label ids when one label key is empty and the other has ids', () => {
    const payload: Payload = { match_value: 'u1', custom_fields: { label: null, label_ids: [4] } }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({ label_ids: [4] })
  })

  it('does not blank out labels when the other label key has a value that gives no id', () => {
    const payload: Payload = { match_value: 'u1', custom_fields: { label: null, label_ids: ['Hot lead'] } }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({})
  })

  it('blanks out labels when both label keys are empty', () => {
    const payload: Payload = { match_value: 'u1', custom_fields: { label: '', label_ids: [] } }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({ label_ids: [] })
  })

  it('does not blank out fields that Pipedrive v2 cannot clear', () => {
    const payload: Payload = {
      match_value: 'u1',
      custom_fields: { name: null, owner_id: null, visible_to: '', marketing_status: null, track_open: '' }
    }

    expect(buildPersonV2(payload, PERSON_ID)).toEqual({})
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

  it('drops values that are objects and keeps the rest', () => {
    expect(toContacts('email', [{ value: 'a@example.com' }, 'ann@example.com', ['b@example.com']])).toEqual([
      { value: 'ann@example.com', primary: true }
    ])
  })

  it('returns undefined when every value is an object', () => {
    expect(toContacts('email', { value: 'ann@example.com' })).toBeUndefined()
    expect(toContacts('phone', [{ value: '123', primary: true }])).toBeUndefined()
  })
})

describe('toNames', () => {
  it('returns nothing when no name is set', () => {
    expect(toNames(undefined, undefined, undefined, true)).toEqual({})
    expect(toNames('', '', '', false)).toEqual({})
  })

  it('returns name when no first_name or last_name is set', () => {
    expect(toNames('Ann Smith', undefined, undefined, true)).toEqual({ name: 'Ann Smith' })
    expect(toNames('Ann Smith', undefined, undefined, false)).toEqual({ name: 'Ann Smith' })
  })

  it('returns first_name and last_name instead of name when both are set', () => {
    expect(toNames('Ann Smith', 'Ann', 'Smith', true)).toEqual({ first_name: 'Ann', last_name: 'Smith' })
    expect(toNames('Ann Smith', 'Ann', 'Smith', false)).toEqual({ first_name: 'Ann', last_name: 'Smith' })
  })

  it('returns name instead of a lone first_name or last_name', () => {
    expect(toNames('Ann Smith', 'Ann', undefined, true)).toEqual({ name: 'Ann Smith' })
    expect(toNames('Ann Smith', undefined, 'Smith', true)).toEqual({ name: 'Ann Smith' })
    expect(toNames('Ann Smith', 'Ann', undefined, false)).toEqual({ name: 'Ann Smith' })
    expect(toNames('Ann Smith', undefined, 'Smith', false)).toEqual({ name: 'Ann Smith' })
  })

  it('on create without name, pairs a lone first_name or last_name with an empty part', () => {
    expect(toNames(undefined, 'Ann', undefined, true)).toEqual({ first_name: 'Ann', last_name: '' })
    expect(toNames(undefined, undefined, 'Smith', true)).toEqual({ first_name: '', last_name: 'Smith' })
  })

  it('on update without name, returns a lone first_name or last_name', () => {
    expect(toNames(undefined, 'Ann', undefined, false)).toEqual({ first_name: 'Ann' })
    expect(toNames(undefined, undefined, 'Smith', false)).toEqual({ last_name: 'Smith' })
  })

  it('on update, blanks out an empty part with an empty string', () => {
    expect(toNames(undefined, null, undefined, false)).toEqual({ first_name: '' })
    expect(toNames(undefined, undefined, [], false)).toEqual({ last_name: '' })
    expect(toNames(undefined, '', 'Smith', false)).toEqual({ first_name: '', last_name: 'Smith' })
  })

  it('on update, sends neither part when both are empty, because Pipedrive rejects that', () => {
    expect(toNames(undefined, null, '', false)).toEqual({})
    expect(toNames('Ann Smith', null, null, false)).toEqual({ name: 'Ann Smith' })
  })

  it('on create, leaves out an empty part', () => {
    expect(toNames(undefined, 'Ann', null, true)).toEqual({ first_name: 'Ann', last_name: '' })
    expect(toNames(undefined, [], null, true)).toEqual({})
  })

  it('throws when a name part is not text', () => {
    expect(() => toNames(undefined, { a: 1 }, undefined, true)).toThrow('first_name must be text.')
    expect(() => toNames(['Ann'], undefined, undefined, true)).toThrow('name must be text.')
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

describe('toId', () => {
  it('returns undefined when there is no value', () => {
    expect(toId('org_id', undefined)).toBeUndefined()
    expect(toId('org_id', null)).toBeUndefined()
    expect(toId('org_id', '')).toBeUndefined()
  })

  it('returns a whole number or whole-number text as an integer', () => {
    expect(toId('org_id', 7)).toBe(7)
    expect(toId('org_id', ' 7 ')).toBe(7)
  })

  it('throws for a value that is not a whole number', () => {
    expect(() => toId('owner_id', 'abc')).toThrow('owner_id must be a positive whole number.')
    expect(() => toId('owner_id', 1.5)).toThrow('owner_id must be a positive whole number.')
    expect(() => toId('org_id', { value: 7 })).toThrow('org_id must be a positive whole number.')
  })

  it('throws for zero and negative ids', () => {
    expect(() => toId('owner_id', 0)).toThrow('owner_id must be a positive whole number.')
    expect(() => toId('owner_id', '0')).toThrow('owner_id must be a positive whole number.')
    expect(() => toId('org_id', -5)).toThrow('org_id must be a positive whole number.')
    expect(() => toId('org_id', ' -5 ')).toThrow('org_id must be a positive whole number.')
  })
})

describe('toLabelIds', () => {
  it('returns undefined when there are no label ids', () => {
    expect(toLabelIds(undefined, null)).toBeUndefined()
    expect(toLabelIds('', [' '], [])).toBeUndefined()
  })

  it('joins single values and arrays, and changes whole-number text to integers', () => {
    expect(toLabelIds(' 5 ', [4, '6'])).toEqual([5, 4, 6])
  })

  it('drops values that are not positive whole numbers', () => {
    expect(toLabelIds('Hot lead', [4, 0, -1, 1.5, { id: 5 }, true])).toEqual([4])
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

describe('isEmpty', () => {
  it.each([null, '', []])('is true for %j', (value: unknown) => {
    expect(isEmpty(value)).toBe(true)
  })

  it.each([undefined, ' ', 0, false, [''], {}])('is false for %j', (value: unknown) => {
    expect(isEmpty(value)).toBe(false)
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

// toRfc3339 returns the format Pipedrive API v2 accepts for add_time:
// UTC, no milliseconds, ending in Z. For example '2026-12-07T12:09:39Z'.
// It returns undefined when the input cannot be turned into a date.

describe('toRfc3339', () => {
  describe('Segment datetime strings (ISO 8601)', () => {
    it.each([
      ['milliseconds are removed', '2026-12-07T12:09:39.225Z', '2026-12-07T12:09:39Z'],
      ['milliseconds are cut off, not rounded up', '2026-12-07T12:09:39.999Z', '2026-12-07T12:09:39Z'],
      ['zero milliseconds are removed', '2026-12-07T12:09:39.000Z', '2026-12-07T12:09:39Z'],
      ['a value with no milliseconds is unchanged', '2026-12-07T12:09:39Z', '2026-12-07T12:09:39Z'],
      ['a positive timezone offset is converted to UTC', '2026-12-07T12:09:39+02:00', '2026-12-07T10:09:39Z'],
      ['a negative timezone offset is converted to UTC', '2026-12-07T12:09:39-05:00', '2026-12-07T17:09:39Z'],
      ['a date with no time becomes midnight UTC', '2026-12-07', '2026-12-07T00:00:00Z']
    ])('%s', (_description, input, expected) => {
      expect(toRfc3339(input)).toBe(expected)
    })
  })

  describe('v1 format: "YYYY-MM-DD HH:MM:SS" (space, no timezone)', () => {
    it('is read as UTC', () => {
      expect(toRfc3339('2021-01-02 03:04:05')).toBe('2021-01-02T03:04:05Z')
    })

    it('ignores spaces before and after', () => {
      expect(toRfc3339('  2021-01-02 03:04:05  ')).toBe('2021-01-02T03:04:05Z')
    })

    it('returns undefined when the date does not exist', () => {
      expect(toRfc3339('2021-13-45 03:04:05')).toBeUndefined()
    })
  })

  describe('epoch timestamps, read by length', () => {
    it.each([
      ['a 10-digit number is epoch seconds', 1700000000, '2023-11-14T22:13:20Z'],
      ['a 13-digit number is epoch milliseconds', 1700000000000, '2023-11-14T22:13:20Z'],
      ['milliseconds are removed', 1700000000999, '2023-11-14T22:13:20Z'],
      ['a 10-digit string is epoch seconds', '1700000000', '2023-11-14T22:13:20Z'],
      ['a 13-digit string is epoch milliseconds', '1700000000000', '2023-11-14T22:13:20Z'],
      ['spaces around a digit string are ignored', ' 1700000000 ', '2023-11-14T22:13:20Z']
    ])('%s', (_description, input, expected) => {
      expect(toRfc3339(input)).toBe(expected)
    })

    it.each([
      ['a 9-digit number', 170000000],
      ['an 11-digit number', 17000000000],
      ['a decimal number', 1700000000.5],
      ['a negative number', -1700000000],
      ['zero', 0],
      ['a 2-digit string', '12'],
      ['a 4-digit string', '2022'],
      ['a 5-digit string', '10000'],
      ['an 11-digit string', '17000000000']
    ])('returns undefined for %s', (_description, input) => {
      expect(toRfc3339(input)).toBeUndefined()
    })
  })

  describe('Date objects', () => {
    it('formats a Date object', () => {
      expect(toRfc3339(new Date('2026-12-07T12:09:39.225Z'))).toBe('2026-12-07T12:09:39Z')
    })
  })

  describe('invalid input returns undefined, so add_time is left out of the request', () => {
    it.each([
      ['text that is not a date', 'nope'],
      ['an empty string', ''],
      ['a string of spaces', '   '],
      ['a date with an invalid month', '2026-13-01T00:00:00Z'],
      ['NaN', NaN],
      ['an invalid Date object', new Date('nope')]
    ])('%s', (_description, input) => {
      expect(toRfc3339(input)).toBeUndefined()
    })
  })

  describe('input that is not a string, number or Date returns undefined', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['true', true],
      ['false', false],
      ['an object', {}],
      ['an array', ['2026-12-07T12:09:39Z']]
    ])('%s', (_description, input) => {
      expect(toRfc3339(input)).toBeUndefined()
    })
  })

  describe('output', () => {
    it.each([
      '2026-12-07T12:09:39.225Z',
      '2021-01-02 03:04:05',
      '2026-12-07T12:09:39+02:00',
      '2026-12-07',
      1700000000,
      1700000000000,
      new Date('2026-12-07T12:09:39.225Z')
    ])('is always YYYY-MM-DDTHH:MM:SSZ for %s', (input) => {
      expect(toRfc3339(input)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    })
  })
})
