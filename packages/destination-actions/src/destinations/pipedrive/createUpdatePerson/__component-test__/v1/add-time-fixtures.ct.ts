import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import {
  UNKNOWN_PERSON_ID,
  deletePerson,
  describe,
  expectStored,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 1
const features = { [PIPEDRIVE_API_V2_FLAG]: false }
const create = { method: 'POST', url: '/api/v1/persons' }

const fixtures: CTFixture[] = [fixtureC1(), fixtureC2(), fixtureC3(), fixtureC4()]

// Sends add_time in the v1 format. v1 sends it unchanged and Pipedrive stores it.
function fixtureC1(): CTFixture {
  const description = describe('C1', VERSION, 'Creating a Person with a v1-format add_time stores it unchanged')
  const name = testName('C1', VERSION)
  const addTime = '2021-01-02 03:04:05'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { add_time: addTime },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, add_time: addTime } }
    },
    // Read the Person back to confirm it was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, { name })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

// Sends a 10-digit epoch add_time. v1 sends it as text and Pipedrive stores no add_time.
function fixtureC2(): CTFixture {
  const description = describe('C2', VERSION, 'Creating a Person with a 10-digit epoch add_time stores no add_time')
  const name = testName('C2', VERSION)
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
      jsonContains: { success: true, data: { name, add_time: null } }
    },
    // Read the Person back to confirm it was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, { name })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

/*
 * Sends a 13-digit epoch add_time in custom_fields. v1 sends it flat as add_time,
 * and Pipedrive stores no add_time.
 */
function fixtureC3(): CTFixture {
  const description = describe(
    'C3',
    VERSION,
    'Creating a Person with a 13-digit epoch add_time in custom_fields stores no add_time'
  )
  const name = testName('C3', VERSION)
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
      jsonContains: { success: true, data: { name, add_time: null } }
    },
    // Read the Person back to confirm it was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, { name })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

// Sends add_time '2022'. v1 sends it unchanged and Pipedrive stores no add_time.
function fixtureC4(): CTFixture {
  const description = describe('C4', VERSION, "Creating a Person with add_time '2022' stores no add_time")
  const name = testName('C4', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { add_time: '2022' },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, add_time: null } }
    },
    // Read the Person back to confirm it was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, { name })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

export default fixtures
