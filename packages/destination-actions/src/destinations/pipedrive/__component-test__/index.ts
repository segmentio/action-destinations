/**
 * Component test config and suites for Pipedrive.
 *
 * Required environment variables:
 * - CT_PIPEDRIVE_API_TOKEN: API token of the Pipedrive test account.
 * - CT_PIPEDRIVE_DOMAIN: company domain of the test account (the part before .pipedrive.com).
 */
import type { CTSuite } from '../../../lib/component-test/types'
import definition from '..'
import v1AddTimeFixtures from '../createUpdatePerson/__component-test__/v1/add-time-fixtures.ct'
import v1CreateUpdateFixtures from '../createUpdatePerson/__component-test__/v1/create-update-fixtures.ct'
import v1ErrorsFixtures from '../createUpdatePerson/__component-test__/v1/errors-fixtures.ct'
import v1FieldsFixtures from '../createUpdatePerson/__component-test__/v1/fields-fixtures.ct'
import v1LookupByEmailFixtures from '../createUpdatePerson/__component-test__/v1/lookup-by-email-fixtures.ct'
import v1NamesFixtures from '../createUpdatePerson/__component-test__/v1/names-fixtures.ct'
import v2AddTimeFixtures from '../createUpdatePerson/__component-test__/v2/add-time-fixtures.ct'
import v2BlankOutFixtures from '../createUpdatePerson/__component-test__/v2/blank-out-fixtures.ct'
import v2CustomFieldCoercionFixtures from '../createUpdatePerson/__component-test__/v2/custom-field-coercion-fixtures.ct'
import v2CreateUpdateFixtures from '../createUpdatePerson/__component-test__/v2/create-update-fixtures.ct'
import v2ErrorsFixtures from '../createUpdatePerson/__component-test__/v2/errors-fixtures.ct'
import v2FieldsFixtures from '../createUpdatePerson/__component-test__/v2/fields-fixtures.ct'
import v2LookupByEmailFixtures from '../createUpdatePerson/__component-test__/v2/lookup-by-email-fixtures.ct'
import v2NamesFixtures from '../createUpdatePerson/__component-test__/v2/names-fixtures.ct'
import { deletePersonCustomMatchesHook, ensurePersonCustomFieldsHook } from './suite-hooks'

export const suites: CTSuite[] = [
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: [...v1CreateUpdateFixtures, ...v2CreateUpdateFixtures],
    before: ensurePersonCustomFieldsHook,
    after: deletePersonCustomMatchesHook
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'email'
      }
    },
    fixtures: [...v1LookupByEmailFixtures, ...v2LookupByEmailFixtures]
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: [...v1NamesFixtures, ...v2NamesFixtures]
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: [...v1AddTimeFixtures, ...v2AddTimeFixtures]
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: [...v1FieldsFixtures, ...v2FieldsFixtures],
    before: ensurePersonCustomFieldsHook
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: [...v1ErrorsFixtures, ...v2ErrorsFixtures],
    before: ensurePersonCustomFieldsHook
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: v2CustomFieldCoercionFixtures,
    before: ensurePersonCustomFieldsHook
  },
  {
    destination: 'pipedrive',
    action: 'createUpdatePerson',
    definition,
    config: {
      settings: {
        apiToken: { $env: 'CT_PIPEDRIVE_API_TOKEN' },
        domain: { $env: 'CT_PIPEDRIVE_DOMAIN' },
        personField: 'id'
      }
    },
    fixtures: v2BlankOutFixtures
  }
]
