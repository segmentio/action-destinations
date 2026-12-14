import type { CTExpectation, CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_PERSON_FLAG } from '../../../flags'
import {
  UNKNOWN_PERSON_ID,
  deleteOrganization,
  deletePerson,
  describe,
  email,
  getLabelId,
  getOwnerId,
  seedOrganization,
  seedPerson,
  subscribe,
  testName,
  writtenPersonId
} from '../helpers'

const VERSION = 2
const features = { [PIPEDRIVE_API_V2_PERSON_FLAG]: true }
const create = { method: 'POST', url: '/api/v2/persons' }
const update = { method: 'PATCH', url: '/api/v2/persons' }
const LABEL_NAME = 'Hot lead'

const fixtures: CTFixture[] = [
  fixtureBlankOut('H1', null),
  fixtureBlankOut('H2', ''),
  fixtureBlankOut('H3', []),
  fixtureH4(),
  fixtureH5(),
  fixtureH6(),
  fixtureH7()
]

/*
 * Updates a seeded Person that has a last name, an email, a phone, an organization and a label.
 * custom_fields sets each of these to the same empty value (null, '' or []).
 * v2 blanks out each field: last_name is sent as '', emails, phones and label_ids as [], and org_id as null.
 */
function fixtureBlankOut(id: string, empty: null | '' | []): CTFixture {
  const description = describe(
    id,
    VERSION,
    `Updating a Person blanks out standard fields set to ${JSON.stringify(empty)}`
  )
  const firstName = testName(id, VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with each field set, and an organization for it. The event uses the Person id as the userId.
    before: async (ctx) => {
      const orgId = await seedOrganization(ctx, `CT Org ${id} v${VERSION}`)
      const personId = await seedPerson(ctx, {
        first_name: firstName,
        last_name: 'Seed Last',
        emails: [{ value: email(id, VERSION), primary: true }],
        phones: [{ value: '+15555550801', primary: true }],
        org_id: orgId,
        label_ids: [await getLabelId(ctx, LABEL_NAME)]
      })
      return { personId: String(personId), orgId: String(orgId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: {} }),
    mapping: {
      custom_fields: { last_name: empty, email: empty, phone: empty, org_id: empty, label_ids: empty }
    },
    features,
    expect: {
      status: 'success',
      exchange: update,
      exchangeCount: 2,
      jsonContains: {
        success: true,
        data: {
          name: firstName,
          first_name: firstName,
          last_name: '',
          emails: [],
          phones: [],
          org_id: null,
          label_ids: []
        }
      }
    },
    // Delete the seeded Person and organization.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
      await deleteOrganization(ctx, Number(ctx.values.orgId))
    }
  }
}

/*
 * Updates a seeded Person with first_name set to null and a new last_name in custom_fields.
 * v2 sends first_name as '' with the last_name, so the name becomes the last name only.
 */
function fixtureH4(): CTFixture {
  const description = describe('H4', VERSION, 'Updating a Person blanks out first_name and sets last_name')
  const lastName = testName('H4', VERSION, 'Last')
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with a first and last name. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, { first_name: 'Seed First', last_name: 'Seed Last' })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: {} }),
    mapping: { custom_fields: { first_name: null, last_name: lastName } },
    features,
    expect: {
      status: 'success',
      exchange: update,
      exchangeCount: 2,
      jsonContains: { success: true, data: { first_name: '', last_name: lastName, name: lastName } }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

/*
 * Updates a seeded Person with both name parts set to null in custom_fields, and a name.
 * Pipedrive rejects both parts empty, so v2 sends neither part. It sends name.
 */
function fixtureH5(): CTFixture {
  const description = describe('H5', VERSION, 'Updating a Person with both name parts empty sends name')
  const name = testName('H5', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with a first and last name. The event uses its id as the userId.
    before: async (ctx) => {
      const personId = await seedPerson(ctx, { first_name: 'Seed First', last_name: 'Seed Last' })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    mapping: { custom_fields: { first_name: null, last_name: null } },
    features,
    expect: { status: 'success', exchange: update, exchangeCount: 2, jsonContains: { success: true, data: { name } } },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

/*
 * Creates a Person with first_name, email, phone, org_id and label_ids set to null in custom_fields.
 * There is nothing to blank out on create, so v2 leaves out each empty field and the Person is created with name.
 */
function fixtureH6(): CTFixture {
  const description = describe('H6', VERSION, 'Creating a Person leaves out standard fields set to null')
  const name = testName('H6', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    event: createCTEvent('identify', undefined, { userId: UNKNOWN_PERSON_ID, traits: { name } }),
    mapping: {
      custom_fields: { first_name: null, email: null, phone: null, org_id: null, label_ids: null }
    },
    features,
    expect: {
      status: 'success',
      exchange: create,
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, emails: [], phones: [], org_id: null, label_ids: [] } }
    },
    // Delete the Person that the test created.
    after: async (ctx) => {
      const id = writtenPersonId(ctx.observation)
      if (id !== undefined) await deletePerson(ctx, id)
    }
  }
}

/*
 * Updates a seeded Person with owner_id and visible_to set to null in custom_fields.
 * Pipedrive v2 cannot blank out these fields, so v2 does not send them, and Pipedrive keeps their values.
 */
function fixtureH7(): CTFixture {
  const description = describe('H7', VERSION, 'Updating a Person keeps owner_id and visible_to set to null')
  const name = testName('H7', VERSION)
  // The before hook sets this. The runner reads expect after the before hook.
  const seeded = { ownerId: 0 }
  return {
    description,
    mode: 'single',
    subscribe,
    // Seed a Person with an owner and visible_to 3. The event uses its id as the userId.
    before: async (ctx) => {
      seeded.ownerId = await getOwnerId(ctx)
      const personId = await seedPerson(ctx, { name: 'Seed Name', owner_id: seeded.ownerId, visible_to: 3 })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: '$before:personId', traits: { name } }),
    mapping: { custom_fields: { owner_id: null, visible_to: null } },
    features,
    get expect(): CTExpectation {
      return {
        status: 'success',
        exchange: update,
        exchangeCount: 2,
        jsonContains: { success: true, data: { name, owner_id: seeded.ownerId, visible_to: 3 } }
      }
    },
    // Delete the seeded Person.
    after: async (ctx) => {
      await deletePerson(ctx, Number(ctx.values.personId))
    }
  }
}

export default fixtures
