import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import {
  UNKNOWN_PERSON_ID,
  deletePerson,
  describe,
  expectStored,
  seedPerson,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 1
const features = { [PIPEDRIVE_API_V2_FLAG]: false }
const create = { method: 'POST', url: '/api/v1/persons' }
const update = { method: 'PUT', url: '/api/v1/persons' }

const fixtures: CTFixture[] = [fixtureB1(), fixtureB2(), fixtureB3(), fixtureB4()]

// Sets name, first_name and last_name. v1 sends only name, so first_name and last_name are not used.
function fixtureB1(): CTFixture {
  const description = describe('B1', VERSION, 'Creating a Person with name, first_name and last_name sends only name')
  const name = testName('B1', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { first_name: testName('B1', VERSION, 'First'), last_name: 'Last' },
    features,
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: { name } } },
    // Read the Person back to confirm the name was stored, then delete it.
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

// Sets only first_name, with no name. v1 sends no name, so Pipedrive rejects the create.
function fixtureB2(): CTFixture {
  const description = describe('B2', VERSION, 'Creating a Person with only first_name fails')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: {} }),
    mapping: { first_name: testName('B2', VERSION) },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: false }
    },
    // If Pipedrive created a Person anyway, delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Sets name and a lone last_name in custom_fields. v1 sends both flat.
 * Pipedrive splits "CT Person B3 v1" into first name "CT Person B3" and last name "v1",
 * then the sent last_name replaces "v1".
 */
function fixtureB3(): CTFixture {
  const description = describe(
    'B3',
    VERSION,
    'Creating a Person with name and a lone last_name replaces the last part of the name'
  )
  const firstName = 'CT Person B3'
  const lastName = 'Lone Last'
  const stored = { name: `${firstName} ${lastName}`, first_name: firstName, last_name: lastName }
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('B3', VERSION) }
    }),
    mapping: { custom_fields: { last_name: lastName } },
    features,
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: stored } },
    // Read the Person back to confirm the changed name was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, stored)
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

/*
 * Updates a seeded Person with only first_name and no name.
 * v1 does not send first_name, so the update body is empty and Pipedrive rejects it.
 */
function fixtureB4(): CTFixture {
  const description = describe('B4', VERSION, 'Updating a Person with only first_name fails')
  const seededFirstName = testName('B4', VERSION, 'Seed')
  const seededLastName = 'Seed Last'
  const seededName = `${seededFirstName} ${seededLastName}`
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with a first and last name. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, { first_name: seededFirstName, last_name: seededLastName })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: {} }),
    mapping: { first_name: testName('B4', VERSION, 'New') },
    features,
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: update,
      exchangeCount: 2,
      jsonContains: { success: false, code: 'ERR_BAD_REQUEST' }
    },
    // Read the Person back to confirm the name did not change, then delete it.
    after: async (ctx) => {
      const id = Number(ctx.values.personId)
      try {
        await expectStored(ctx, id, { name: seededName, first_name: seededFirstName, last_name: seededLastName })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

export default fixtures
