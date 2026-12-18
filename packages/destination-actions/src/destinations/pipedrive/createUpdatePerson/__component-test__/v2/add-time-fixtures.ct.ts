import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../../flags'
import { UNKNOWN_PERSON_ID, deletePerson, describe, subscribe, testName, writtenPersonId } from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }

const fixtures: CTFixture[] = [fixtureC1(), fixtureC2(), fixtureC3(), fixtureC4()]

// Sends add_time in the v1 format. v2 converts it to RFC 3339 in UTC.
function fixtureC1(): CTFixture {
  const description = describe('C1', VERSION, 'Creating a Person converts a v1-format add_time to RFC 3339')
  const name = testName('C1', VERSION)
  const addTime = '2021-01-02T03:04:05Z'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { add_time: '2021-01-02 03:04:05' },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, add_time: addTime } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

// Sends a 10-digit epoch add_time. v2 reads it as seconds and converts it to RFC 3339.
function fixtureC2(): CTFixture {
  const description = describe('C2', VERSION, 'Creating a Person converts a 10-digit epoch add_time')
  const name = testName('C2', VERSION)
  const addTime = '2023-11-14T22:13:20Z'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { add_time: 1700000000 },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, add_time: addTime } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Sends a 13-digit epoch add_time in custom_fields. v2 moves it to the top level,
 * reads it as milliseconds and converts it to RFC 3339.
 */
function fixtureC3(): CTFixture {
  const description = describe('C3', VERSION, 'Creating a Person converts a 13-digit epoch add_time in custom_fields')
  const name = testName('C3', VERSION)
  const addTime = '2023-11-14T22:13:20Z'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { custom_fields: { add_time: '1700000000000' } },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, add_time: addTime } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Sends add_time '2022'. v2 does not read it as a date, so it does not send add_time.
 * Pipedrive then sets add_time to the time of the run.
 */
function fixtureC4(): CTFixture {
  const description = describe('C4', VERSION, "Creating a Person leaves out add_time '2022'")
  const name = testName('C4', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { add_time: '2022' },
    features,
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: { name } } },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

export default fixtures
