import type { CTFixture } from '../../../../../lib/component-test/types'
import { createCTEvent } from '../../../../../lib/component-test/helpers'
import { PIPEDRIVE_API_V2_FLAG } from '../../../flags'
import {
  deletePerson,
  deletePersonsWhere,
  describe,
  email,
  expectStored,
  seedPerson,
  subscribe,
  testName
} from '../helpers'

const VERSION = 2

const fixtures: CTFixture[] = [fixtureF1()]

/*
 * With the personField setting at 'email', the userId is matched against email.
 * It finds the seeded Person by email and updates its name.
 */
function fixtureF1(): CTFixture {
  const description = describe('F1', VERSION, 'Updating a Person found by email uses the personField setting')
  const name = testName('F1', VERSION, 'New')
  const seededEmail = email('F1', VERSION)
  return {
    description,
    mode: 'single',
    subscribe,
    // Delete any Person with this email left from an earlier run, then seed a new one.
    before: async (ctx) => {
      await deletePersonsWhere(ctx, 'email', seededEmail)
      const personId = await seedPerson(ctx, {
        name: testName('F1', VERSION, 'Seed'),
        emails: [{ value: seededEmail, primary: true }]
      })
      return { personId: String(personId) }
    },
    event: createCTEvent('identify', undefined, { userId: seededEmail, traits: { name } }),
    mapping: {},
    features: { [PIPEDRIVE_API_V2_FLAG]: true },
    expect: {
      status: 'success',
      exchange: { method: 'PATCH', url: '/api/v2/persons' },
      exchangeCount: 2,
      jsonContains: { success: true, data: { name, emails: [{ value: seededEmail, primary: true }] } }
    },
    // Read the Person back to confirm the new name was stored, then delete it.
    after: async (ctx) => {
      const id = Number(ctx.values.personId)
      try {
        await expectStored(ctx, id, { name })
      } finally {
        await deletePerson(ctx, id)
      }
    }
  }
}

export default fixtures
