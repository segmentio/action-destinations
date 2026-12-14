import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../../flags'
import { UNKNOWN_PERSON_ID, describe, subscribe, testName } from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }

/*
 * E1 and E2 run on v1 only. On v2 they throw PAYLOAD_VALIDATION_FAILED after the lookup request,
 * and the framework's error expectation allows no partner request. Unit tests cover them.
 * E4 runs on v1 only. On v2 an option label is changed to its id, and G1 covers that.
 */
const fixtures: CTFixture[] = [fixtureE3(), fixtureE5(), fixtureE6()]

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

// Sends a label id that does not exist. The action does not check labels, so Pipedrive rejects it. v1 ignored it.
function fixtureE6(): CTFixture {
  const description = describe('E6', VERSION, 'Creating a Person fails with 400 when a label id does not exist')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('E6', VERSION) }
    }),
    mapping: { custom_fields: { label_ids: [999999901] } },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: false, error: 'Validation failed: label_ids: Label not found.' }
    }
  }
}

export default fixtures
