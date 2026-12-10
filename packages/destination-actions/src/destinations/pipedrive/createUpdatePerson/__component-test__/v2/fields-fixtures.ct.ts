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
  email,
  seedOrganization,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }

const fixtures: CTFixture[] = [fixtureD3(), fixtureD4()]

/*
 * Sends one value for each custom field type, and a name in custom_fields.
 * v2 sends the values in custom_fields, and the action's own name wins over the custom_fields name.
 */
function fixtureD3(): CTFixture {
  const description = describe('D3', VERSION, 'Creating a Person writes each custom field type; own name wins')
  const ownName = testName('D3', VERSION, 'Own')
  const phone = '+15555550301'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name: ownName } }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          name: testName('D3', VERSION, 'Custom'),
          [CUSTOM_FIELDS.text]: 'ct d3 text',
          [CUSTOM_FIELDS.number]: 42,
          [CUSTOM_FIELDS.date]: '2024-03-15',
          [CUSTOM_FIELDS.option]: OPTION_IDS.Beta,
          [CUSTOM_FIELDS.phone]: phone
        }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: create,
        exchangeCount: 2,
        jsonContains: {
          success: true,
          data: {
            name: ownName,
            custom_fields: {
              [CUSTOM_FIELDS.text]: 'ct d3 text',
              [CUSTOM_FIELDS.number]: 42,
              [CUSTOM_FIELDS.date]: '2024-03-15',
              [CUSTOM_FIELDS.option]: OPTION_IDS.Beta,
              [CUSTOM_FIELDS.phone]: phone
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
 * Sends standard Person keys inside custom_fields. v2 moves email, phone and visible_to to the top level.
 * It does not send org_id, label_ids, or the text postal_address and im.
 */
function fixtureD4(): CTFixture {
  const description = describe('D4', VERSION, 'Creating a Person moves standard keys out of custom_fields')
  const name = testName('D4', VERSION)
  const personEmail = email('D4', VERSION)
  const phone = '+15555550401'
  return {
    description,
    mode: 'single',
    subscribe,
    // Create an organization. The test confirms that the Person does not join it.
    before: async (ctx) => ({ orgId: String(await seedOrganization(ctx, `CT Org D4 v${VERSION}`)) }),
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: {
      custom_fields: {
        email: personEmail,
        phone,
        visible_to: '3',
        org_id: '$before:orgId',
        label_ids: [999999901],
        postal_address: '1 Main St, Springfield',
        im: 'ct-d4-im'
      }
    },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: {
          name,
          emails: [{ value: personEmail, primary: true }],
          phones: [{ value: phone, primary: true }],
          visible_to: 3,
          org_id: null,
          label_ids: [],
          postal_address: '$absent',
          im: '$absent'
        }
      }
    },
    // Delete the Person and the organization.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
      await deleteOrganization(ctx, Number(ctx.values.orgId))
    }
  }
}

export default fixtures
