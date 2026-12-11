import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import type { JSONObject } from '@segment/actions-core'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { CUSTOM_FIELDS, OPTION_IDS } from '../../../__component-test__/suite-hooks'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import { UNKNOWN_PERSON_ID, deletePerson, describe, subscribe, testName, writtenPersonId } from '../helpers'

const VERSION = 1
const features = { [PIPEDRIVE_API_V2_FLAG]: false }
const create = { method: 'POST', url: '/api/v1/persons' }

const fixtures: CTFixture[] = [fixtureE1(), fixtureE2(), fixtureE3(), fixtureE4(), fixtureE5()]

/*
 * Sends marketing_status 'yes' in custom_fields, with no email.
 * v1 sends it flat, and Pipedrive rejects it because a marketing status needs an email.
 */
function fixtureE1(): CTFixture {
  const description = describe('E1', VERSION, 'Creating a Person with marketing_status and no email fails with 400')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('E1', VERSION) }
    }),
    mapping: { custom_fields: { marketing_status: 'yes' } },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: false, error: 'Email must be given if marketing status is set.' }
    }
  }
}

// Sends notes of 10,001 characters. v1 does not send the notes field, so the Person is created without notes.
function fixtureE2(): CTFixture {
  const description = describe('E2', VERSION, 'Creating a Person with notes too long succeeds without notes')
  const name = testName('E2', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { notes: 'x'.repeat(10001) },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, notes: null } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

// Sends an unknown key in custom_fields. v1 sends it flat, and Pipedrive rejects it.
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
      exchangeCount: 2,
      jsonContains: {
        success: false,
        code: 'ERR_SCHEMA_VALIDATION_FAILED',
        error: 'Invalid field(s) in the payload: not_a_field'
      }
    }
  }
}

// Sends an option label instead of an option id. v1 accepts the label and selects that option.
function fixtureE4(): CTFixture {
  const description = describe('E4', VERSION, 'Creating a Person with an option label selects the option')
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
        exchangeCount: 2,
        jsonContains: { success: true, data: { name, [CUSTOM_FIELDS.option]: String(OPTION_IDS.Alpha) } }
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
 * Matches by a field that does not exist. v1 ignores the lookup error and creates a Person,
 * with the match value in that field, so Pipedrive rejects the create.
 */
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
      exchange: create,
      exchangeCount: 2,
      jsonContains: {
        success: false,
        code: 'ERR_SCHEMA_VALIDATION_FAILED',
        error: 'Invalid field(s) in the payload: not_a_field'
      }
    }
  }
}

export default fixtures
