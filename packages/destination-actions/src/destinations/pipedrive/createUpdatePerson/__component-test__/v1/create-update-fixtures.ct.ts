import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import type { JSONObject } from '@segment/actions-core'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { CUSTOM_FIELDS } from '../../../__component-test__/suite-hooks'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import {
  UNKNOWN_PERSON_ID,
  customMatchValue,
  deletePerson,
  describe,
  email,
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

const fixtures: CTFixture[] = [fixtureA1(), fixtureA2(), fixtureA3(), fixtureA4(), fixtureA5(), fixtureA6()]

/*
 * Creates a Person with name, 2 emails, 1 phone, visible_to and add_time.
 * Checks the v1 response: email and phone arrays, visible_to as text, add_time rounded to the second.
 */
function fixtureA1(): CTFixture {
  const description = describe(
    'A1',
    VERSION,
    'Creating a Person with name, 2 emails, 1 phone, visible_to and add_time succeeds'
  )
  const name = testName('A1', VERSION)
  const [first, second] = [email('A1', VERSION, 'a'), email('A1', VERSION, 'b')]
  const phone = '+15555550101'
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, {
      userId: UNKNOWN_PERSON_ID,
      traits: { name, email: [first, second], phone: [phone] }
    }),
    mapping: { visible_to: '3', add_time: '2021-01-02T03:04:05.678Z' },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: {
          name,
          email: [
            { value: first, primary: true },
            { value: second, primary: false }
          ],
          phone: [{ value: phone, primary: true }],
          visible_to: '3',
          add_time: '2021-01-02 03:04:06'
        }
      }
    },
    // Read the Person back to confirm it was stored, then delete it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      try {
        await expectStored(ctx, id, { name, visible_to: 3 })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

/*
 * Matches by a custom field and finds no Person, so it creates one with the match value in that field.
 * Empty email and phone come back as empty values. A3 updates this Person; the suite after hook deletes it.
 */
function fixtureA2(): CTFixture {
  const description = describe('A2', VERSION, 'Creating a Person with no custom field match stores the match value')
  const name = testName('A2', VERSION)
  const matchValue = customMatchValue(VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: matchValue, traits: { name, email: '', phone: [] } }),
    get mapping(): JSONObject {
      return { match_field: CUSTOM_FIELDS.text }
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
            name,
            [CUSTOM_FIELDS.text]: matchValue,
            email: [{ value: '', primary: true }],
            phone: [{ value: '', primary: true }]
          }
        }
      }
    }
  }
}

/*
 * Uses A2's match value, so it finds A2's Person and updates it.
 * Adds a number custom field and keeps the text field.
 */
function fixtureA3(): CTFixture {
  const description = describe('A3', VERSION, 'Updating a Person found by custom field adds a custom field value')
  const name = testName('A2', VERSION)
  const matchValue = customMatchValue(VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: matchValue, traits: { name } }),
    get mapping(): JSONObject {
      return { match_field: CUSTOM_FIELDS.text, custom_fields: { [CUSTOM_FIELDS.number]: 7 } }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        exchangeCount: 2,
        jsonContains: { success: true, data: { name, [CUSTOM_FIELDS.text]: matchValue, [CUSTOM_FIELDS.number]: 7 } }
      }
    },
    // Read the Person back to confirm both custom fields were stored. The suite after hook deletes it.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id === undefined) return
      await expectStored(ctx, id, {
        custom_fields: { [CUSTOM_FIELDS.text]: matchValue, [CUSTOM_FIELDS.number]: 7 }
      })
    }
  }
}

/*
 * Matches a seeded Person by id and updates it.
 * Name, email, phone and visible_to are replaced, a null custom field clears the value, and v1 overwrites add_time.
 */
function fixtureA4(): CTFixture {
  const description = describe(
    'A4',
    VERSION,
    'Updating a Person found by id replaces its fields and clears a null custom field'
  )
  const name = testName('A4', VERSION, 'New')
  const newEmail = email('A4', VERSION, 'new')
  const newPhone = '+15555550401'
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with known values. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, {
        name: testName('A4', VERSION, 'Seed'),
        emails: [
          { value: email('A4', VERSION, 'a'), primary: true },
          { value: email('A4', VERSION, 'b'), primary: false }
        ],
        phones: [{ value: '+15555550400', primary: true }],
        visible_to: 1,
        add_time: '2020-01-01T00:00:00Z',
        custom_fields: { [CUSTOM_FIELDS.text]: 'ct seed text' }
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, {
      userId: '$before:personId',
      traits: { name, email: newEmail, phone: newPhone }
    }),
    get mapping(): JSONObject {
      return {
        visible_to: '3',
        add_time: '2030-01-01T00:00:00Z',
        custom_fields: { [CUSTOM_FIELDS.text]: null }
      }
    },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        exchangeCount: 2,
        jsonContains: {
          success: true,
          data: {
            name,
            email: [{ value: newEmail, primary: true }],
            phone: [{ value: newPhone, primary: true }],
            visible_to: '3',
            add_time: '2030-01-01 00:00:00',
            [CUSTOM_FIELDS.text]: null
          }
        }
      }
    },
    // Read the Person back to confirm the update was stored, then delete it.
    after: async (ctx) => {
      const id = Number(ctx.values.personId)
      try {
        await expectStored(ctx, id, { name, visible_to: 3, custom_fields: { [CUSTOM_FIELDS.text]: null } })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

// Matches by id, but no Person has that id, so it creates one.
function fixtureA5(): CTFixture {
  const description = describe('A5', VERSION, 'Creating a Person succeeds when no Person has the userId as id')
  const name = testName('A5', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: {},
    features,
    expect: { status: 'success', exchange: create, exchangeCount: 2, jsonContains: { success: true, data: { name } } },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

// Matches by id with a text userId. No Person can have a text id, so it creates one.
function fixtureA6(): CTFixture {
  const description = describe('A6', VERSION, 'Creating a Person succeeds when matching by id with a text userId')
  const name = testName('A6', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: `ct-a6-v${VERSION}`, traits: { name } }),
    mapping: {},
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
