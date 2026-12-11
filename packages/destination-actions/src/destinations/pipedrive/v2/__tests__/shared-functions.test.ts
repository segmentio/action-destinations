import { toRfc3339 } from '../shared-functions'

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
