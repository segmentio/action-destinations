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

const VERSION = 1
const features = { [PIPEDRIVE_API_V2_FLAG]: false }
const create = { method: 'POST', url: '/api/v1/persons' }

const fixtures: CTFixture[] = [fixtureD3(), fixtureD4()]

/*
 * Sends one value for each custom field type, and a name in custom_fields.
 * v1 sends custom_fields flat after the action's own fields, so the custom_fields name wins.
 * The v1 response gives the option id as text.
 */
function fixtureD3(): CTFixture {
  const description = describe(
    'D3',
    VERSION,
    'Creating a Person writes each custom field type; custom_fields name wins'
  )
  const customName = testName('D3', VERSION, 'Custom')
  const phone = '+15555550301'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('D3', VERSION, 'Own') }
    }),
    get mapping(): JSONObject {
      return {
        custom_fields: {
          name: customName,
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
            name: customName,
            [CUSTOM_FIELDS.text]: 'ct d3 text',
            [CUSTOM_FIELDS.number]: 42,
            [CUSTOM_FIELDS.date]: '2024-03-15',
            [CUSTOM_FIELDS.option]: String(OPTION_IDS.Beta),
            [CUSTOM_FIELDS.phone]: phone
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
 * Sends standard Person keys inside custom_fields. v1 sends them all flat, so Pipedrive stores
 * email, phone, visible_to, the organization, and the text postal_address and im.
 * The unknown label id is ignored.
 */
function fixtureD4(): CTFixture {
  const description = describe('D4', VERSION, 'Creating a Person sends standard keys in custom_fields flat')
  const name = testName('D4', VERSION)
  const orgName = `CT Org D4 v${VERSION}`
  const personEmail = email('D4', VERSION)
  const phone = '+15555550401'
  const postalAddress = '1 Main St, Springfield'
  const im = 'ct-d4-im'
  return {
    description,
    mode: 'single',
    subscribe,
    // Create an organization for the Person to join.
    before: async (ctx) => ({ orgId: String(await seedOrganization(ctx, orgName)) }),
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: {
      custom_fields: {
        email: personEmail,
        phone,
        visible_to: '3',
        org_id: '$before:orgId',
        label_ids: [999999901],
        postal_address: postalAddress,
        im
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
          email: [{ value: personEmail, primary: true }],
          phone: [{ value: phone, primary: true }],
          visible_to: '3',
          org_id: { name: orgName },
          label_ids: [],
          postal_address: postalAddress,
          im: [{ value: im, primary: true }]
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
