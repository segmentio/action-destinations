import type PipedriveClientV2 from '../../pipedriveApi/v2/pipedrive-client'
import type { Field, FieldOption } from '../../pipedriveApi/v2/types'
import { coerceCustomFields, fetchAndCoerceCustomFieldsV2 } from '../v2/custom-fields-coercion-functions'

const OPTIONS: FieldOption[] = [
  { id: 1, label: 'Alpha' },
  { id: 2, label: 'Beta' },
  { id: 3, label: 'Red, Blue' }
]
const NUMERIC_OPTIONS: FieldOption[] = [
  { id: 8, label: '9' },
  { id: 9, label: '10' }
]

function field(field_type: string, options: FieldOption[] | null = null): Field {
  return { field_code: 'f', field_type, is_custom_field: true, options }
}

describe('coerceCustomFields', () => {
  describe('all types', () => {
    it('sends a key that is not in the field list as is', () => {
      expect(coerceCustomFields({ other: { any: 'shape' } }, [field('double')])).toEqual({ other: { any: 'shape' } })
    })

    it('drops a key that matches a standard field', () => {
      const standard: Field = { field_code: 'update_time', field_type: 'date', is_custom_field: false }
      expect(coerceCustomFields({ update_time: '2024-03-15' }, [standard])).toEqual({})
    })

    it.each([
      ['an empty string', ''],
      ['null', null]
    ])('clears a known field for %s', (_description, value) => {
      expect(coerceCustomFields({ f: value }, [field('double')])).toEqual({ f: null })
    })

    it('sends a custom field of an unknown type as is', () => {
      expect(coerceCustomFields({ f: { a: 1 } }, [field('json')])).toEqual({ f: { a: 1 } })
    })

    it('does not send sibling keys on their own', () => {
      expect(coerceCustomFields({ f_currency: 'USD' }, [field('monetary')])).toEqual({})
    })
  })

  describe('varchar, varchar_auto and text', () => {
    it.each([
      ['varchar', 'abc', 'abc'],
      ['varchar', 42, '42'],
      ['varchar', true, 'true'],
      ['varchar', 'a'.repeat(300), 'a'.repeat(255)],
      ['varchar_auto', 'a'.repeat(300), 'a'.repeat(255)],
      ['text', 'a'.repeat(70000), 'a'.repeat(65535)]
    ])('%s: %j is sent as %j', (type: string, value: unknown, expected: string) => {
      expect(coerceCustomFields({ f: value }, [field(type)])).toEqual({ f: expected })
    })

    it.each([[{ a: 1 }], [['a']]])('drops %j', (value) => {
      expect(coerceCustomFields({ f: value }, [field('varchar')])).toEqual({})
    })
  })

  describe('double', () => {
    it.each([
      [42, 42],
      [' 42 ', 42],
      ['1e3', 1000],
      ['-1.5', -1.5]
    ])('%j is sent as %j', (value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('double')])).toEqual({ f: expected })
    })

    it.each([['1,234'], ['42abc'], ['abc'], ['  '], ['Infinity'], [true], [[42]]])('drops %j', (value) => {
      expect(coerceCustomFields({ f: value }, [field('double')])).toEqual({})
    })
  })

  describe('phone', () => {
    it.each([
      ['+353 85 123 4567', '+353 85 123 4567'],
      [353851234567, '353851234567'],
      ['1'.repeat(300), '1'.repeat(255)]
    ])('%j is sent as %j', (value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('phone')])).toEqual({ f: expected })
    })

    it.each([[true], [{ value: '+353' }]])('drops %j', (value) => {
      expect(coerceCustomFields({ f: value }, [field('phone')])).toEqual({})
    })
  })

  describe('enum', () => {
    it.each([
      ['a label', 'Beta', 2],
      ['an option id', 2, 2],
      ['an option id as text', '2', 2],
      ['a one-item array', ['Beta'], 2]
    ])('sends the option id for %s', (_description, value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('enum', OPTIONS)])).toEqual({ f: expected })
    })

    it.each([
      ['an unknown label', 'Zzz'],
      ['an unknown id', 99],
      ['a two-item array', ['Alpha', 'Beta']]
    ])('drops %s', (_description, value) => {
      expect(coerceCustomFields({ f: value }, [field('enum', OPTIONS)])).toEqual({})
    })

    it('matches numeric labels as labels, not as ids', () => {
      expect(coerceCustomFields({ f: '10' }, [field('enum', NUMERIC_OPTIONS)])).toEqual({ f: 9 })
      expect(coerceCustomFields({ f: 8 }, [field('enum', NUMERIC_OPTIONS)])).toEqual({})
    })

    it('drops a value when the field has no options', () => {
      expect(coerceCustomFields({ f: 'Alpha' }, [field('enum')])).toEqual({})
    })
  })

  describe('set', () => {
    it.each([
      ['comma separated labels', 'Alpha, Beta', [1, 2]],
      ['labels and ids', ['Alpha', 2], [1, 2]],
      ['a label that has a comma', 'Red, Blue', [3]],
      ['a single label', 'Beta', [2]],
      ['a single id', 2, [2]],
      ['duplicates', ['Alpha', 'Alpha', 1], [1]],
      ['an empty array', [], null]
    ])('sends %s as %j', (_description, value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('set', OPTIONS)])).toEqual({ f: expected })
    })

    it('drops the whole value when one item is unknown', () => {
      expect(coerceCustomFields({ f: 'Alpha, Zzz' }, [field('set', OPTIONS)])).toEqual({})
    })
  })

  describe.each(['user', 'people', 'org'])('%s', (type: string) => {
    it.each([
      [42, 42],
      ['42', 42],
      [' 42 ', 42]
    ])('%j is sent as %j', (value, expected) => {
      expect(coerceCustomFields({ f: value }, [field(type)])).toEqual({ f: expected })
    })

    it.each([['Alice'], [4.5], ['4.0'], [{ value: 42 }], [[42]], [true]])('drops %j', (value) => {
      expect(coerceCustomFields({ f: value }, [field(type)])).toEqual({})
    })
  })

  describe('time', () => {
    it.each([
      ['10:30', '10:30'],
      ['10:30:15', '10:30:15'],
      [' 2:00 pm ', '2:00 pm'],
      ['12:00 AM', '12:00 AM'],
      ['23:59', '23:59']
    ])('%j is sent as %j', (value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('time')])).toEqual({ f: { value: expected } })
    })

    it.each([['25:00'], ['13:00 PM'], ['10:60'], ['10:30:60'], ['abc'], ['2024-03-15T10:30:00Z'], [37800]])(
      'drops %j',
      (value) => {
        expect(coerceCustomFields({ f: value }, [field('time')])).toEqual({})
      }
    )

    it('sends only the time zone name, trimmed, when both a name and an id are given, because the name takes priority', () => {
      expect(
        coerceCustomFields({ f: '10:30', f_timezone_id: 131, f_timezone_name: ' Europe/Dublin ' }, [field('time')])
      ).toEqual({
        f: { value: '10:30', timezone_name: 'Europe/Dublin' }
      })
    })

    it.each([
      ['a number', 131],
      ['text', '131']
    ])('sends a time zone id given as %s', (_description, id) => {
      expect(coerceCustomFields({ f: '10:30', f_timezone_id: id, f_timezone_name: '  ' }, [field('time')])).toEqual({
        f: { value: '10:30', timezone_id: 131 }
      })
    })

    it('leaves out a time zone id that is not an integer', () => {
      expect(coerceCustomFields({ f: '10:30', f_timezone_id: 'abc' }, [field('time')])).toEqual({
        f: { value: '10:30' }
      })
    })
  })

  describe('timerange', () => {
    it('sends the start, the until and the time zone', () => {
      expect(
        coerceCustomFields({ f: '22:00', f_until: '06:00', f_timezone_name: 'Europe/Dublin' }, [field('timerange')])
      ).toEqual({
        f: { value: '22:00', timezone_name: 'Europe/Dublin', until: '06:00' }
      })
    })

    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', '']
    ])('sends only the start when until is %s', (_d, until) => {
      expect(coerceCustomFields({ f: '10:30', f_until: until }, [field('timerange')])).toEqual({
        f: { value: '10:30' }
      })
    })

    it.each([
      ['the start', { f: '25:00', f_until: '11:30' }],
      ['the until', { f: '10:30', f_until: 'abc' }]
    ])('drops the value when %s is not a valid time', (_description: string, input: Record<string, unknown>) => {
      expect(coerceCustomFields(input, [field('timerange')])).toEqual({})
    })
  })

  describe('date', () => {
    it.each([
      ['2024-03-15', '2024-03-15'],
      ['2024-03-15T23:30:00-05:00', '2024-03-16'],
      ['03/15/2024', '2024-03-15'],
      ['March 15, 2024', '2024-03-15']
    ])('%j is sent as %j', (value, expected) => {
      expect(coerceCustomFields({ f: value }, [field('date')])).toEqual({ f: expected })
    })

    it.each([['42'], [' 1710460800 '], ['abc'], [1710460800000], [true]])('drops %j', (value) => {
      expect(coerceCustomFields({ f: value }, [field('date')])).toEqual({})
    })
  })

  describe('daterange', () => {
    it('sends the start and the until', () => {
      expect(coerceCustomFields({ f: '2024-03-15', f_until: '03/20/2024' }, [field('daterange')])).toEqual({
        f: { value: '2024-03-15', until: '2024-03-20' }
      })
    })

    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', '']
    ])('sends only the start when until is %s', (_d, until) => {
      expect(coerceCustomFields({ f: '2024-03-15', f_until: until }, [field('daterange')])).toEqual({
        f: { value: '2024-03-15' }
      })
    })

    it.each([
      ['the start', { f: 'abc', f_until: '2024-03-20' }],
      ['the until', { f: '2024-03-15', f_until: 'abc' }]
    ])('drops the value when %s cannot be read', (_description: string, input: Record<string, unknown>) => {
      expect(coerceCustomFields(input, [field('daterange')])).toEqual({})
    })
  })

  describe('monetary', () => {
    it.each([
      ['a number and a currency', { f: 42, f_currency: ' usd ' }, { value: 42, currency: 'USD' }],
      ['numeric text with no currency', { f: '42.5' }, { value: 42.5 }],
      ['a currency that is not text', { f: 42, f_currency: 5 }, { value: 42 }],
      ['a blank currency', { f: 42, f_currency: '  ' }, { value: 42 }]
    ])('sends %s', (_description: string, input: Record<string, unknown>, expected: Record<string, unknown>) => {
      expect(coerceCustomFields(input, [field('monetary')])).toEqual({ f: expected })
    })

    it('drops a value that is not a number', () => {
      expect(coerceCustomFields({ f: 'abc', f_currency: 'USD' }, [field('monetary')])).toEqual({})
    })
  })

  describe('address', () => {
    it('sends the value and the parts that are text or numbers', () => {
      expect(
        coerceCustomFields(
          {
            f: 'qwzxv plmokn',
            f_locality: 'Paris',
            f_postal_code: 75001,
            f_country: '',
            f_route: true,
            f_subpremise: null
          },
          [field('address')]
        )
      ).toEqual({ f: { value: 'qwzxv plmokn', locality: 'Paris', postal_code: '75001' } })
    })

    it('sends every part', () => {
      expect(
        coerceCustomFields(
          {
            f: '1 Main St',
            f_subpremise: '2',
            f_street_number: '1',
            f_route: 'Main St',
            f_sublocality: 'Old Town',
            f_locality: 'Springfield',
            f_admin_area_level_1: 'IL',
            f_admin_area_level_2: 'Sangamon',
            f_country: 'USA',
            f_postal_code: '62701',
            f_formatted_address: '1 Main St, Springfield, IL 62701, USA'
          },
          [field('address')]
        )
      ).toEqual({
        f: {
          value: '1 Main St',
          subpremise: '2',
          street_number: '1',
          route: 'Main St',
          sublocality: 'Old Town',
          locality: 'Springfield',
          admin_area_level_1: 'IL',
          admin_area_level_2: 'Sangamon',
          country: 'USA',
          postal_code: '62701',
          formatted_address: '1 Main St, Springfield, IL 62701, USA'
        }
      })
    })

    it('sends a number value as text', () => {
      expect(coerceCustomFields({ f: 12345 }, [field('address')])).toEqual({ f: { value: '12345' } })
    })

    it.each([
      ['a boolean', { f: true }],
      ['an object', { f: { value: 'Dublin' } }],
      ['parts with no value', { f_locality: 'Paris', f_country: 'France' }]
    ])('drops %s', (_description: string, input: Record<string, unknown>) => {
      expect(coerceCustomFields(input, [field('address')])).toEqual({})
    })
  })
})

describe('fetchAndCoerceCustomFieldsV2', () => {
  function client(fields: Field[] | Error) {
    const getFields =
      fields instanceof Error ? jest.fn().mockRejectedValue(fields) : jest.fn().mockResolvedValue(fields)
    return { getFields } as unknown as PipedriveClientV2 & { getFields: jest.Mock }
  }

  it.each([
    ['undefined', undefined],
    ['empty', {}]
  ])(
    'returns undefined and reads no fields when custom_fields is %s',
    async (_description: string, input?: Record<string, unknown>) => {
      const fake = client([])
      await expect(fetchAndCoerceCustomFieldsV2(fake, 'domain-empty', 'person', input)).resolves.toBeUndefined()
      expect(fake.getFields).not.toHaveBeenCalled()
    }
  )

  it('reads the field list once for each domain and entity', async () => {
    const fake = client([field('double')])
    await expect(fetchAndCoerceCustomFieldsV2(fake, 'domain-cache', 'person', { f: '42' })).resolves.toEqual({ f: 42 })
    await expect(fetchAndCoerceCustomFieldsV2(fake, 'domain-cache', 'person', { f: '7' })).resolves.toEqual({ f: 7 })
    expect(fake.getFields).toHaveBeenCalledTimes(1)
    expect(fake.getFields).toHaveBeenCalledWith('person')

    await fetchAndCoerceCustomFieldsV2(fake, 'domain-cache', 'organization', { f: '1' })
    await fetchAndCoerceCustomFieldsV2(fake, 'domain-cache-2', 'person', { f: '1' })
    expect(fake.getFields).toHaveBeenCalledTimes(3)
  })

  it('returns undefined when every value is dropped', async () => {
    const fake = client([field('double')])
    await expect(fetchAndCoerceCustomFieldsV2(fake, 'domain-dropped', 'person', { f: 'abc' })).resolves.toBeUndefined()
  })

  it('fails when the field list cannot be read, and reads it again next time', async () => {
    const failing = client(new Error('boom'))
    await expect(fetchAndCoerceCustomFieldsV2(failing, 'domain-error', 'person', { f: '1' })).rejects.toThrow('boom')

    const working = client([field('double')])
    await expect(fetchAndCoerceCustomFieldsV2(working, 'domain-error', 'person', { f: '1' })).resolves.toEqual({ f: 1 })
    expect(working.getFields).toHaveBeenCalledTimes(1)
  })
})
