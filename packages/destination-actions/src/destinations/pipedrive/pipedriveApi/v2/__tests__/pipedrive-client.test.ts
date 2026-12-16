import nock from 'nock'
import createRequestClient from '../../../../../../../core/src/create-request-client'
import PipedriveClientV2 from '../pipedrive-client'
import { DOMAIN, settings } from '../../../__tests__/__helpers__/versions'

const base = `https://${DOMAIN}.pipedrive.com/api/v2`
const client = new PipedriveClientV2(settings, createRequestClient())

describe('PipedriveClientV2', () => {
  afterEach(() => nock.cleanAll())

  it('returns null without a lookup when there is no term', async () => {
    await expect(client.getId('person', 'email', undefined)).resolves.toBeNull()
  })

  it('reads every page of the field list', async () => {
    nock(base)
      .get('/personFields')
      .query({ limit: 500 })
      .reply(200, { data: [{ field_code: 'a' }], additional_data: { next_cursor: 'c2' } })
    nock(base)
      .get('/personFields')
      .query({ limit: 500, cursor: 'c2' })
      .reply(200, { data: null, additional_data: { next_cursor: 'c3' } })
    nock(base)
      .get('/personFields')
      .query({ limit: 500, cursor: 'c3' })
      .reply(200, { data: [{ field_code: 'b' }], additional_data: { next_cursor: null } })

    await expect(client.getFields('person')).resolves.toEqual([{ field_code: 'a' }, { field_code: 'b' }])
    expect(nock.isDone()).toBe(true)
  })

  it('reads one page when there is no additional_data', async () => {
    nock(base)
      .get('/organizationFields')
      .query({ limit: 500 })
      .reply(200, { data: [{ field_code: 'a' }] })

    await expect(client.getFields('organization')).resolves.toEqual([{ field_code: 'a' }])
  })
})
