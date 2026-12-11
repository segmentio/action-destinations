import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import type { JSONObject } from '@segment/actions-core'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { CUSTOM_FIELDS, OPTION_IDS } from '../../../__component-test__/suite-hooks'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import { UNKNOWN_PERSON_ID, deletePerson, describe, subscribe, testName, writtenPersonId } from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }

/*
 * E1 and E2 run on v1 only. On v2 they throw PAYLOAD_VALIDATION_FAILED after the lookup request,
 * and the framework's error expectation allows no partner request. Unit tests cover them.
 */
const fixtures: CTFixture[] = [fixtureE3(), fixtureE4(), fixtureE5()]

// Sends an unknown key in custom_fields. v2 sends it in custom_fields, and Pipedrive rejects it.
function fixtureE3(): CTFixture {
  const description = describe('E3', VERSION, 'Creating a Person fails with 400 when custom_fields has an unknown key')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('E3', VERSION) }
    }),
    mapping: { custom_fields: { not_a_field: 'x' } },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: create,
      jsonContains: {
        success: false,
        code: 'ERR_SCHEMA_VALIDATION_FAILED',
        error: "Validation failed: custom_fields: Unknown key 'not_a_field'"
      }
    }
  }
}

// Sends an option label instead of an option id. v2 needs the option id, so the label is changed to its id.
function fixtureE4(): CTFixture {
  const description = describe('E4', VERSION, 'Creating a Person changes an option label to its id')
  const name = testName('E4', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    get mapping(): JSONObject {
      return { custom_fields: { [CUSTOM_FIELDS.option]: 'Alpha' } }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: create,
        jsonContains: {
          success: true,
          data: { name, custom_fields: { [CUSTOM_FIELDS.option]: OPTION_IDS.Alpha } }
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

// Matches by a field that does not exist. The v2 lookup fails with 400, and that fails the event.
function fixtureE5(): CTFixture {
  const description = describe('E5', VERSION, 'The event fails with 400 when match_field does not exist')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: `ct-e5-v${VERSION}`,
      traits: { name: testName('E5', VERSION) }
    }),
    mapping: { match_field: 'not_a_field' },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: { method: 'GET', url: '/api/v2/itemSearch/field' },
      exchangeCount: 1,
      jsonContains: { success: false, error: "Field with code 'not_a_field' not found for person" }
    }
  }
}

export default fixtures
