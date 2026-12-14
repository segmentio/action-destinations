import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { UNKNOWN_PERSON_ID, deletePerson, describe, seedPerson, subscribe, testName, writtenPersonId } from '../helpers'

const VERSION = 1
const create = { method: 'POST', url: '/api/v1/persons' }
const update = { method: 'PUT', url: '/api/v1/persons' }

const fixtures: CTFixture[] = [fixtureB1(), fixtureB2(), fixtureB3(), fixtureB4()]

/*
 * Sets name, and first_name and last_name in custom_fields. v1 sends all three flat.
 * Pipedrive uses first_name and last_name, and builds the name from them.
 */
function fixtureB1(): CTFixture {
  const description = describe('B1', VERSION, 'Creating a Person with name, first_name and last_name uses both parts')
  const firstName = testName('B1', VERSION, 'First')
  const lastName = 'Last'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name: testName('B1', VERSION) }
    }),
    mapping: { custom_fields: { first_name: firstName, last_name: lastName } },
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: { name: `${firstName} ${lastName}`, first_name: firstName, last_name: lastName }
      }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

// Sets only first_name in custom_fields, with no name. Pipedrive needs a name to create a Person, so it rejects the create.
function fixtureB2(): CTFixture {
  const description = describe('B2', VERSION, 'Creating a Person with only first_name fails')
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: {} }),
    mapping: { custom_fields: { first_name: testName('B2', VERSION) } },
    expect: {
      status: 'failure',
      httpStatus: 400,
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: false, error: 'Name must be given.' }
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
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: stored } },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Updates a seeded Person with only first_name in custom_fields, and no name.
 * v1 sends first_name flat, so Pipedrive changes the first name and keeps the last name.
 */
function fixtureB4(): CTFixture {
  const description = describe('B4', VERSION, 'Updating a Person with only first_name keeps the last name')
  const firstName = testName('B4', VERSION, 'New')
  const seededLastName = 'Seed Last'
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with a first and last name. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, { first_name: testName('B4', VERSION, 'Seed'), last_name: seededLastName })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: {} }),
    mapping: { custom_fields: { first_name: firstName } },
    expect: {
      status: 'success',
      exchange: update,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: { name: `${firstName} ${seededLastName}`, first_name: firstName, last_name: seededLastName }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

export default fixtures
