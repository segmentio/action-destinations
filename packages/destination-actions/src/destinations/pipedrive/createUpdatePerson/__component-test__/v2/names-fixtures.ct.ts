import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../../flags'
import { UNKNOWN_PERSON_ID, deletePerson, describe, seedPerson, subscribe, testName, writtenPersonId } from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }
const update = { method: 'PATCH', url: '/api/v2/persons' }

const fixtures: CTFixture[] = [fixtureB1(), fixtureB2(), fixtureB3(), fixtureB4()]

// Sets name, and first_name and last_name in custom_fields. Both parts together win over name on v2.
function fixtureB1(): CTFixture {
  const description = describe('B1', VERSION, 'Creating a Person with name, first_name and last_name sends both parts')
  const name = testName('B1', VERSION)
  const firstName = testName('B1', VERSION, 'First')
  const lastName = 'Last'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { custom_fields: { first_name: firstName, last_name: lastName } },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: { first_name: firstName, last_name: lastName, name: `${firstName} ${lastName}` }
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
 * Sets only first_name in custom_fields, with no name. v2 create needs both parts, so it sends an empty last_name.
 * v1 sends no name at all, so Pipedrive rejects it.
 */
function fixtureB2(): CTFixture {
  const description = describe('B2', VERSION, 'Creating a Person with only first_name succeeds')
  const firstName = testName('B2', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: {} }),
    mapping: { custom_fields: { first_name: firstName } },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { first_name: firstName, last_name: '', name: firstName } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Sets name and a lone last_name in custom_fields. name wins over a lone part on v2,
 * so only name is sent and the last_name value is not used.
 */
function fixtureB3(): CTFixture {
  const description = describe('B3', VERSION, 'Creating a Person with name and a lone last_name sends only name')
  const name = testName('B3', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: { custom_fields: { last_name: 'Lone Last' } },
    features,
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: { name } } },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Updates a seeded Person with only first_name in custom_fields, and no name.
 * v2 sends first_name alone, so Pipedrive keeps the last name.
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
      const personId = await seedPerson(ctx, {
        first_name: testName('B4', VERSION, 'Seed'),
        last_name: seededLastName
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: {} }),
    mapping: { custom_fields: { first_name: firstName } },
    features,
    expect: {
      status: 'success',
      exchange: update,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: { first_name: firstName, last_name: seededLastName, name: `${firstName} ${seededLastName}` }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

export default fixtures
