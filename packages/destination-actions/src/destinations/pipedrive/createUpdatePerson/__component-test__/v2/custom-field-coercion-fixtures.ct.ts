import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import type { JSONObject } from '@segment/actions-core'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { CUSTOM_FIELDS, OPTION_IDS } from '../../../__component-test__/suite-hooks'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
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
const features = { [PIPEDRIVE_API_V2_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }
const update = { method: 'PATCH', url: '/api/v2/persons' }

const fixtures: CTFixture[] = [fixtureG1(), fixtureG2(), fixtureG3()]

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

export default fixtures
