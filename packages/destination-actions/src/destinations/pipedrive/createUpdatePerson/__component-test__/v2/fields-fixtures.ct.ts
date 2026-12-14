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
  email,
  seedOrganization,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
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
 * Sends standard Person keys inside custom_fields. v2 moves email, phone, visible_to, owner_id, org_id
 * and label ids to the top level. A label name is not an id, so it is dropped.
 * It does not send the text postal_address and im.
 */
function fixtureD4(): CTFixture {
  const description = describe('D4', VERSION, 'Creating a Person moves standard keys out of custom_fields')
  const name = testName('D4', VERSION)
  const personEmail = email('D4', VERSION)
  const phone = '+15555550401'
  const labelName = 'Hot lead'
  // The before hook sets these. The runner reads expect after the before hook.
  const seeded = { ownerId: 0, orgId: 0, labelId: 0 }
  return {
    description,
    mode: 'single',
    subscribe,
    // Get the current user and the label id, and create an organization for the Person to join.
    before: async (ctx) => {
      const base = `https://${ctx.settings.domain}.pipedrive.com/api`
      const me = await ctx.request<{ data: { id: number } }>(`${base}/v1/users/me`)
      const fields = await ctx.request<{
        data: { field_code: string; options?: { id: number; label: string }[] | null }[]
      }>(`${base}/v2/personFields?limit=500`)
      const labelOptions = fields.data.data.find((field) => field.field_code === 'label_ids')?.options ?? []
      seeded.ownerId = me.data.data.id
      seeded.orgId = await seedOrganization(ctx, `CT Org D4 v${VERSION}`)
      seeded.labelId = labelOptions.find((option) => option.label === labelName)?.id ?? 0
      return { ownerId: String(seeded.ownerId), orgId: String(seeded.orgId), labelId: String(seeded.labelId) }
    },
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: {
      custom_fields: {
        email: personEmail,
        phone,
        visible_to: '3',
        owner_id: '$before:ownerId',
        org_id: '$before:orgId',
        label: '$before:labelId',
        label_ids: [labelName],
        postal_address: '1 Main St, Springfield',
        im: 'ct-d4-im'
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
            emails: [{ value: personEmail, primary: true }],
            phones: [{ value: phone, primary: true }],
            visible_to: 3,
            owner_id: seeded.ownerId,
            org_id: seeded.orgId,
            label_ids: [seeded.labelId],
            postal_address: '$absent',
            im: '$absent'
          }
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
