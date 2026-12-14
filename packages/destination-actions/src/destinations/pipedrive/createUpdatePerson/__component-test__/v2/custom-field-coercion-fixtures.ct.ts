import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import type { JSONObject } from '@segment/actions-core'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { CUSTOM_FIELDS, OPTION_IDS } from '../../../__component-test__/suite-hooks'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../../flags'
import {
  UNKNOWN_PERSON_ID,
  deleteOrganization,
  deletePerson,
  describe,
  seedOrganization,
  seedPerson,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }
const update = { method: 'PATCH', url: '/api/v2/persons' }

const fixtures: CTFixture[] = [
  fixtureG1(),
  fixtureG2(),
  fixtureG3(),
  fixtureG4(),
  fixtureG5(),
  fixtureG6(),
  fixtureG7()
]

/*
 * Sends a v1-style value for each of the 16 custom field types. v2 is strict about types,
 * so each value is changed to the v2 type. Address checks only the value: Pipedrive geocodes it later.
 */
function fixtureG1(): CTFixture {
  const description = describe('G1', VERSION, 'Creating a Person changes v1-style values of all 16 field types')
  const name = testName('G1', VERSION)
  // The before hook sets these. The runner reads expect after the before hook.
  const seeded = { userId: 0, orgId: 0, linkedPersonId: 0 }
  return {
    description,
    mode: 'single',
    subscribe,
    // Get the current user, and create an organization and a Person to link to.
    before: async (ctx) => {
      const me = await ctx.request<{ data: { id: number } }>(
        `https://${ctx.settings.domain}.pipedrive.com/api/v1/users/me`
      )
      seeded.userId = me.data.data.id
      seeded.orgId = await seedOrganization(ctx, `CT Org G1 v${VERSION}`)
      seeded.linkedPersonId = await seedPerson(ctx, { name: testName('G1', VERSION, 'Linked') })
      return {
        userId: String(seeded.userId),
        orgId: String(seeded.orgId),
        linkedPersonId: String(seeded.linkedPersonId)
      }
    },
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          [CUSTOM_FIELDS.text]: 42,
          [CUSTOM_FIELDS.autocomplete]: true,
          [CUSTOM_FIELDS.largeText]: 1234.5,
          [CUSTOM_FIELDS.number]: '42.5',
          [CUSTOM_FIELDS.phone]: 15555550601,
          [CUSTOM_FIELDS.option]: 'Alpha',
          [CUSTOM_FIELDS.multipleOptions]: 'Gamma, Delta',
          [CUSTOM_FIELDS.user]: '$before:userId',
          [CUSTOM_FIELDS.organization]: '$before:orgId',
          [CUSTOM_FIELDS.person]: '$before:linkedPersonId',
          [CUSTOM_FIELDS.date]: '03/15/2024',
          [CUSTOM_FIELDS.monetary]: '500',
          [`${CUSTOM_FIELDS.monetary}_currency`]: ' usd ',
          [CUSTOM_FIELDS.dateRange]: '2024-03-15T10:00:00Z',
          [`${CUSTOM_FIELDS.dateRange}_until`]: '03/20/2024',
          [CUSTOM_FIELDS.time]: '14:30',
          [`${CUSTOM_FIELDS.time}_timezone_name`]: 'Europe/Dublin',
          [CUSTOM_FIELDS.timeRange]: '09:00',
          [`${CUSTOM_FIELDS.timeRange}_until`]: '17:30',
          [`${CUSTOM_FIELDS.timeRange}_timezone_name`]: 'Europe/Dublin',
          [CUSTOM_FIELDS.address]: '1 Main St, Springfield',
          [`${CUSTOM_FIELDS.address}_locality`]: 'Springfield'
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: create,
        jsonContains: {
          success: true,
          data: {
            name,
            custom_fields: {
              [CUSTOM_FIELDS.text]: '42',
              [CUSTOM_FIELDS.autocomplete]: 'true',
              [CUSTOM_FIELDS.largeText]: '1234.5',
              [CUSTOM_FIELDS.number]: 42.5,
              [CUSTOM_FIELDS.phone]: '15555550601',
              [CUSTOM_FIELDS.option]: OPTION_IDS.Alpha,
              [CUSTOM_FIELDS.multipleOptions]: [OPTION_IDS.Gamma, OPTION_IDS.Delta],
              [CUSTOM_FIELDS.user]: seeded.userId,
              [CUSTOM_FIELDS.organization]: seeded.orgId,
              [CUSTOM_FIELDS.person]: seeded.linkedPersonId,
              [CUSTOM_FIELDS.date]: '2024-03-15',
              [CUSTOM_FIELDS.monetary]: { value: 500, currency: 'USD' },
              [CUSTOM_FIELDS.dateRange]: { value: '2024-03-15', until: '2024-03-20' },
              [CUSTOM_FIELDS.time]: { value: '14:30:00', timezone_name: 'Europe/Dublin' },
              [CUSTOM_FIELDS.timeRange]: { value: '09:00:00', until: '17:30:00', timezone_name: 'Europe/Dublin' },
              [CUSTOM_FIELDS.address]: { value: '1 Main St, Springfield' }
            }
          }
        }
      }
    },
    // Delete the created Person, the linked Person and the organization.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
      await deletePerson(ctx, Number(ctx.values.linkedPersonId))
      await deleteOrganization(ctx, Number(ctx.values.orgId))
    }
  }
}

/*
 * Updates a seeded Person and sends '' or null for each custom field that has a value.
 * Like v1, both clear the field.
 */
function fixtureG2(): CTFixture {
  const description = describe('G2', VERSION, "Updating a Person clears custom fields that get '' or null")
  const name = testName('G2', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with values in the custom fields. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, {
        name,
        custom_fields: {
          [CUSTOM_FIELDS.text]: 'ct f2 text',
          [CUSTOM_FIELDS.number]: 7,
          [CUSTOM_FIELDS.option]: OPTION_IDS.Beta,
          [CUSTOM_FIELDS.multipleOptions]: [OPTION_IDS.Gamma],
          [CUSTOM_FIELDS.date]: '2024-01-01',
          [CUSTOM_FIELDS.monetary]: { value: 10, currency: 'USD' },
          [CUSTOM_FIELDS.time]: { value: '08:00' }
        }
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          [CUSTOM_FIELDS.text]: '',
          [CUSTOM_FIELDS.number]: null,
          [CUSTOM_FIELDS.option]: '',
          [CUSTOM_FIELDS.multipleOptions]: null,
          [CUSTOM_FIELDS.date]: '',
          [CUSTOM_FIELDS.monetary]: '',
          [CUSTOM_FIELDS.time]: null
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        jsonContains: {
          success: true,
          data: {
            name,
            custom_fields: {
              [CUSTOM_FIELDS.text]: null,
              [CUSTOM_FIELDS.number]: null,
              [CUSTOM_FIELDS.option]: null,
              [CUSTOM_FIELDS.multipleOptions]: null,
              [CUSTOM_FIELDS.date]: null,
              [CUSTOM_FIELDS.monetary]: null,
              [CUSTOM_FIELDS.time]: null
            }
          }
        }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

/*
 * Updates a seeded Person with values that cannot change to the v2 type.
 * The values are not sent, so the event succeeds and the old values stay.
 */
function fixtureG3(): CTFixture {
  const description = describe('G3', VERSION, 'Updating a Person keeps the old values when the new values are bad')
  const name = testName('G3', VERSION)
  // The before hook sets this. The runner reads expect after the before hook.
  const seeded = { orgId: 0 }
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed an organization, and a Person with values in the custom fields. The event uses its id as the userId.
    before: async (ctx) => {
      seeded.orgId = await seedOrganization(ctx, `CT Org G3 v${VERSION}`)
      const personId = await seedPerson(ctx, {
        name,
        custom_fields: {
          [CUSTOM_FIELDS.number]: 7,
          [CUSTOM_FIELDS.option]: OPTION_IDS.Beta,
          [CUSTOM_FIELDS.multipleOptions]: [OPTION_IDS.Gamma],
          [CUSTOM_FIELDS.date]: '2024-01-01',
          [CUSTOM_FIELDS.organization]: seeded.orgId,
          [CUSTOM_FIELDS.time]: { value: '08:00' }
        }
      })
      return { personId: String(personId), orgId: String(seeded.orgId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          [CUSTOM_FIELDS.number]: 'abc',
          [CUSTOM_FIELDS.option]: 'Zeta',
          [CUSTOM_FIELDS.multipleOptions]: 'Gamma, Zeta',
          [CUSTOM_FIELDS.date]: 'not a date',
          [CUSTOM_FIELDS.organization]: 'CT Org By Name',
          [CUSTOM_FIELDS.time]: '25:00'
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        jsonContains: {
          success: true,
          data: {
            name,
            custom_fields: {
              [CUSTOM_FIELDS.number]: 7,
              [CUSTOM_FIELDS.option]: OPTION_IDS.Beta,
              [CUSTOM_FIELDS.multipleOptions]: [OPTION_IDS.Gamma],
              [CUSTOM_FIELDS.date]: '2024-01-01',
              [CUSTOM_FIELDS.organization]: seeded.orgId,
              [CUSTOM_FIELDS.time]: { value: '08:00:00' }
            }
          }
        }
      }
    },
    // Delete the seeded Person and the organization.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
      await deleteOrganization(ctx, Number(ctx.values.orgId))
    }
  }
}

/*
 * Sends 12-hour times, a time with seconds, and a time zone id. v2 must store them as HH:MM:SS,
 * not as '00:00:00'.
 */
function fixtureG4(): CTFixture {
  const description = describe('G4', VERSION, 'Creating a Person writes 12-hour times and a time zone id')
  const name = testName('G4', VERSION)
  // The before hook sets this. The runner reads expect after the before hook.
  const seeded = { timezoneId: 0 }
  return {
    description,
    mode: 'single',
    subscribe,
    // Get the time zone id of Europe/Dublin from a Person that uses it, then delete that Person.
    before: async (ctx) => {
      const response = await ctx.request<{
        data: { id: number; custom_fields: Record<string, { timezone_id: number }> }
      }>(`https://${ctx.settings.domain}.pipedrive.com/api/v2/persons`, {
        method: 'POST',
        json: {
          name: testName('G4', VERSION, 'Time Zone'),
          custom_fields: { [CUSTOM_FIELDS.time]: { value: '08:00', timezone_name: 'Europe/Dublin' } }
        }
      })
      seeded.timezoneId = response.data.data.custom_fields[CUSTOM_FIELDS.time].timezone_id
      await deletePerson(ctx, response.data.data.id)
      return { timezoneId: String(seeded.timezoneId) }
    },
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          [CUSTOM_FIELDS.time]: '2:00 pm',
          [`${CUSTOM_FIELDS.time}_timezone_id`]: '$before:timezoneId',
          [CUSTOM_FIELDS.timeRange]: '10:30:15',
          [`${CUSTOM_FIELDS.timeRange}_until`]: '11:45 PM'
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: create,
        jsonContains: {
          success: true,
          data: {
            name,
            custom_fields: {
              [CUSTOM_FIELDS.time]: { value: '14:00:00', timezone_id: seeded.timezoneId },
              [CUSTOM_FIELDS.timeRange]: { value: '10:30:15', until: '23:45:00' }
            }
          }
        }
      }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Sends an address with all 10 v1 flat parts. v2 takes them in the field's object.
 * A number part is sent as text. Pipedrive geocodes the address later, so only the create response is checked.
 */
function fixtureG5(): CTFixture {
  const description = describe('G5', VERSION, 'Creating a Person writes all address parts')
  const name = testName('G5', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    get mapping(): JSONObject {
      const address = CUSTOM_FIELDS.address
      return {
        custom_fields: {
          [address]: '1 Main St, Apt 5, Springfield, IL 62701',
          [`${address}_subpremise`]: 'Apt 5',
          [`${address}_street_number`]: 1,
          [`${address}_route`]: 'Main St',
          [`${address}_sublocality`]: 'Downtown',
          [`${address}_locality`]: 'Springfield',
          [`${address}_admin_area_level_1`]: 'Illinois',
          [`${address}_admin_area_level_2`]: 'Sangamon County',
          [`${address}_country`]: 'United States',
          [`${address}_postal_code`]: 62701,
          [`${address}_formatted_address`]: '1 Main St, Apt 5, Springfield, IL 62701, USA'
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: create,
        jsonContains: {
          success: true,
          data: {
            name,
            custom_fields: {
              [CUSTOM_FIELDS.address]: {
                value: '1 Main St, Apt 5, Springfield, IL 62701',
                subpremise: 'Apt 5',
                street_number: '1',
                route: 'Main St',
                sublocality: 'Downtown',
                locality: 'Springfield',
                admin_area_level_1: 'Illinois',
                admin_area_level_2: 'Sangamon County',
                country: 'United States',
                postal_code: '62701',
                formatted_address: '1 Main St, Apt 5, Springfield, IL 62701, USA'
              }
            }
          }
        }
      }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Updates a seeded EUR amount with a value and no currency.
 * v2 resets the currency to the account default (v1 kept the old currency).
 */
function fixtureG6(): CTFixture {
  const description = describe('G6', VERSION, 'Updating an amount with no currency resets the currency')
  const name = testName('G6', VERSION)
  // The before hook sets this. The runner reads expect after the before hook.
  const seeded = { defaultCurrency: '' }
  return {
    description,
    mode: 'single',
    subscribe,
    // Get the account's default currency, and seed a Person with an amount in EUR. The event uses its id as the userId.
    before: async (ctx) => {
      const me = await ctx.request<{ data: { default_currency: string } }>(
        `https://${ctx.settings.domain}.pipedrive.com/api/v1/users/me`
      )
      seeded.defaultCurrency = me.data.data.default_currency
      const personId = await seedPerson(ctx, {
        name,
        custom_fields: { [CUSTOM_FIELDS.monetary]: { value: 10, currency: 'EUR' } }
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    get mapping(): JSONObject {
      return { custom_fields: { [CUSTOM_FIELDS.monetary]: '20' } }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        jsonContains: {
          success: true,
          data: { name, custom_fields: { [CUSTOM_FIELDS.monetary]: { value: 20, currency: seeded.defaultCurrency } } }
        }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

/*
 * Updates a seeded date range with a start date and no end date.
 * v2 clears the end date (v1 kept the old end date).
 */
function fixtureG7(): CTFixture {
  const description = describe('G7', VERSION, 'Updating a date range with no end date clears the end date')
  const name = testName('G7', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with a date range. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, {
        name,
        custom_fields: { [CUSTOM_FIELDS.dateRange]: { value: '2024-01-01', until: '2024-01-10' } }
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    get mapping(): JSONObject {
      return { custom_fields: { [CUSTOM_FIELDS.dateRange]: '2024-02-01' } }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        jsonContains: {
          success: true,
          data: { name, custom_fields: { [CUSTOM_FIELDS.dateRange]: { value: '2024-02-01', until: null } } }
        }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

export default fixtures
