import { RequestClient } from '@segment/actions-core'
import { Settings } from '../generated-types'
import { getCategories } from '../sfmc-operations'
import { SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON, SFMC_CATEGORY_SEARCH_FLAGON } from '../versioning-info'
import { xml2js } from 'xml-js'

jest.mock('xml-js', () => ({
  xml2js: jest.fn()
}))

const settings: Settings = {
  subdomain: 'test123',
  client_id: 'test123',
  client_secret: 'test123',
  account_id: 'test123'
}

describe('Salesforce Marketing Cloud Category List Operations', () => {
  describe('getCategoryList with ContentType filter', () => {
    it('should get categories filtered by ContentType=dataextension', async () => {
      ;(xml2js as jest.Mock).mockImplementation(() => {
        return {
          'soap:Envelope': {
            'soap:Body': {
              RetrieveResponseMsg: {
                Results: [
                  {
                    ID: {
                      _text: '123'
                    },
                    Name: {
                      _text: 'Test Category 1'
                    },
                    ContentType: {
                      _text: 'dataextension'
                    }
                  },
                  {
                    ID: {
                      _text: '456'
                    },
                    Name: {
                      _text: 'Test Category 2'
                    },
                    ContentType: {
                      _text: 'dataextension'
                    }
                  }
                ]
              }
            }
          }
        }
      })

      let soapRequestBody = ''
      const requestSpy = jest.fn().mockImplementation((url, options) => {
        if (url.includes('auth.marketingcloudapis.com/v2/token')) {
          return Promise.resolve({
            data: {
              access_token: 'mock-access-token',
              soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
            }
          })
        } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
          soapRequestBody = options?.body || ''
          return Promise.resolve({
            content: 'mock-xml-content'
          })
        }
        return Promise.resolve({ data: {} })
      }) as unknown as RequestClient

      const response = await getCategories(requestSpy, settings)

      expect(soapRequestBody).toBeDefined()
      expect(soapRequestBody).toContain('<Filter xsi:type="SimpleFilterPart">')
      expect(soapRequestBody).toContain('<Property>ContentType</Property>')
      expect(soapRequestBody).toContain('<SimpleOperator>equals</SimpleOperator>')
      expect(soapRequestBody).toContain('<Value>dataextension</Value>')

      expect(response).toBeDefined()
      expect(response.choices).toHaveLength(2)
      expect(response.choices?.[0].value).toBe('123')
      expect(response.choices?.[0].label).toBe('Test Category 1')
      expect(response.choices?.[0].description).toBe('ContentType: dataextension')
      expect(response.choices?.[1].value).toBe('456')
      expect(response.choices?.[1].label).toBe('Test Category 2')
      expect(response.choices?.[1].description).toBe('ContentType: dataextension')
    })

    it('should include BatchSize in SOAP request body when feature flag is enabled', async () => {
      ;(xml2js as jest.Mock).mockImplementation(() => {
        return {
          'soap:Envelope': {
            'soap:Body': {
              RetrieveResponseMsg: {
                Results: []
              }
            }
          }
        }
      })

      let soapRequestBody = ''
      const requestSpy = jest.fn().mockImplementation((url, options) => {
        if (url.includes('auth.marketingcloudapis.com/v2/token')) {
          return Promise.resolve({
            data: {
              access_token: 'mock-access-token',
              soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
            }
          })
        } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
          soapRequestBody = options?.body || ''
          return Promise.resolve({ content: 'mock-xml-content' })
        }
        return Promise.resolve({ data: {} })
      }) as unknown as RequestClient

      await getCategories(requestSpy, settings, { [SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON]: true })

      expect(soapRequestBody).toContain('<BatchSize>200</BatchSize>')
    })

    it('should NOT include BatchSize in SOAP request body when feature flag is disabled', async () => {
      ;(xml2js as jest.Mock).mockImplementation(() => {
        return {
          'soap:Envelope': {
            'soap:Body': {
              RetrieveResponseMsg: {
                Results: []
              }
            }
          }
        }
      })

      let soapRequestBody = ''
      const requestSpy = jest.fn().mockImplementation((url, options) => {
        if (url.includes('auth.marketingcloudapis.com/v2/token')) {
          return Promise.resolve({
            data: {
              access_token: 'mock-access-token',
              soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
            }
          })
        } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
          soapRequestBody = options?.body || ''
          return Promise.resolve({ content: 'mock-xml-content' })
        }
        return Promise.resolve({ data: {} })
      }) as unknown as RequestClient

      await getCategories(requestSpy, settings)

      expect(soapRequestBody).not.toContain('<BatchSize>')
    })

    it('should handle error when getting categories', async () => {
      ;(xml2js as jest.Mock).mockClear()

      let soapRequestBody = ''
      const requestSpy = jest.fn().mockImplementation((url, options) => {
        if (url.includes('auth.marketingcloudapis.com/v2/token')) {
          return Promise.resolve({
            data: {
              access_token: 'mock-access-token',
              soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
            }
          })
        } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
          soapRequestBody = options?.body || ''
          throw {
            response: {
              data: {
                message: 'Error retrieving categories'
              }
            }
          }
        }
        return Promise.resolve({ data: {} })
      }) as unknown as RequestClient

      const response = await getCategories(requestSpy, settings)

      expect(soapRequestBody).toBeDefined()
      expect(soapRequestBody).toContain('<Filter xsi:type="SimpleFilterPart">')
      expect(soapRequestBody).toContain('<Property>ContentType</Property>')
      expect(soapRequestBody).toContain('<SimpleOperator>equals</SimpleOperator>')
      expect(soapRequestBody).toContain('<Value>dataextension</Value>')

      expect(response).toBeDefined()
      expect(response.choices).toHaveLength(0)
    })

    it('should handle timeout/network error where err.response is undefined', async () => {
      ;(xml2js as jest.Mock).mockClear()

      const requestSpy = jest.fn().mockImplementation((url) => {
        if (url.includes('auth.marketingcloudapis.com/v2/token')) {
          return Promise.resolve({
            data: {
              access_token: 'mock-access-token',
              soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
            }
          })
        } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
          // Simulate a timeout: error has no .response property
          throw new Error('Request timed out')
        }
        return Promise.resolve({ data: {} })
      }) as unknown as RequestClient

      const response = await getCategories(requestSpy, settings)

      expect(response.choices).toHaveLength(0)
      expect(response.error).toBeDefined()
      expect(response.error?.message).toBe('Request timed out')
      expect(response.error?.code).toBe('BAD_REQUEST')
    })
  })

  describe('Results shape handling', () => {
    const mockResults = (results: unknown, overallStatus?: string) =>
      (xml2js as jest.Mock).mockImplementation(() => ({
        'soap:Envelope': {
          'soap:Body': {
            RetrieveResponseMsg: {
              Results: results,
              ...(overallStatus ? { OverallStatus: { _text: overallStatus } } : {})
            }
          }
        }
      }))

    it('returns one choice when SFMC returns a single folder (object, not array)', async () => {
      mockResults({ ID: { _text: '123' }, Name: { _text: 'Only Folder' }, ContentType: { _text: 'dataextension' } })
      const { requestSpy } = makeRequestSpy()

      const response = await getCategories(requestSpy, settings)

      expect(response.error).toBeUndefined()
      expect(response.choices).toEqual([
        { label: 'Only Folder', value: '123', description: 'ContentType: dataextension' }
      ])
    })

    it('returns no choices and no error when SFMC returns no folders', async () => {
      mockResults(undefined)
      const { requestSpy } = makeRequestSpy()

      const response = await getCategories(requestSpy, settings)

      expect(response.error).toBeUndefined()
      expect(response.choices).toEqual([])
    })

    it('returns no choices and no error when SFMC reports OK with no folders', async () => {
      mockResults(undefined, 'OK')
      const { requestSpy } = makeRequestSpy()

      const response = await getCategories(requestSpy, settings)

      expect(response.error).toBeUndefined()
      expect(response.choices).toEqual([])
    })

    it('returns the error, not an empty list, when SFMC rejects the query with an Error status', async () => {
      mockResults(undefined, "Error: The Filter Property 'NoSuchProperty' is not a retrievable property.")
      const { requestSpy } = makeRequestSpy()

      const response = await getCategories(requestSpy, settings)

      expect(response.choices).toEqual([])
      expect(response.error?.message).toContain('not a retrievable property')
    })
  })

  describe('search by folder name (sfmc-category-search flag)', () => {
    beforeEach(() => {
      ;(xml2js as jest.Mock).mockImplementation(() => ({
        'soap:Envelope': { 'soap:Body': { RetrieveResponseMsg: {} } }
      }))
    })

    it('filters by ContentType AND Name like the query, capped at BatchSize, when the flag is on', async () => {
      const { requestSpy, body } = makeRequestSpy()

      await getCategories(requestSpy, settings, { [SFMC_CATEGORY_SEARCH_FLAGON]: true }, '  Marketing  ')

      const soapBody = body()
      expect(soapBody).toContain('<Filter xsi:type="ComplexFilterPart">')
      expect(soapBody).toContain('<Value>dataextension</Value>')
      expect(soapBody).toContain('<LogicalOperator>AND</LogicalOperator>')
      expect(soapBody).toContain('<Property>Name</Property>')
      expect(soapBody).toContain('<SimpleOperator>like</SimpleOperator>')
      expect(soapBody).toContain('<Value>%Marketing%</Value>')
      expect(soapBody).toContain('<BatchSize>200</BatchSize>')
      expect(soapBody).not.toContain('ContinueRequest')
    })

    it('XML-escapes the query', async () => {
      const { requestSpy, body } = makeRequestSpy()

      await getCategories(requestSpy, settings, { [SFMC_CATEGORY_SEARCH_FLAGON]: true }, `A&B <x> "q" 'z'`)

      expect(body()).toContain('<Value>%A&amp;B &lt;x&gt; &quot;q&quot; &apos;z&apos;%</Value>')
    })

    it('lists folders with only the ContentType filter, capped at BatchSize, when the flag is on and the query is empty', async () => {
      const { requestSpy, body } = makeRequestSpy()

      await getCategories(requestSpy, settings, { [SFMC_CATEGORY_SEARCH_FLAGON]: true }, '   ')

      const soapBody = body()
      expect(soapBody).toContain('<Filter xsi:type="SimpleFilterPart">')
      expect(soapBody).not.toContain('ComplexFilterPart')
      expect(soapBody).not.toContain('<SimpleOperator>like</SimpleOperator>')
      expect(soapBody).toContain('<BatchSize>200</BatchSize>')
    })

    it('ignores the query and keeps the old request when the flag is off', async () => {
      const { requestSpy, body } = makeRequestSpy()

      await getCategories(requestSpy, settings, {}, 'Marketing')

      const soapBody = body()
      expect(soapBody).toContain('<Filter xsi:type="SimpleFilterPart">')
      expect(soapBody).not.toContain('Marketing')
      expect(soapBody).not.toContain('<BatchSize>')
    })

    it('keeps the batch-size flag behaviour on its own', async () => {
      const { requestSpy, body } = makeRequestSpy()

      await getCategories(requestSpy, settings, { [SFMC_SOAP_CATEGORY_BATCH_SIZE_FLAGON]: true }, 'Marketing')

      const soapBody = body()
      expect(soapBody).toContain('<BatchSize>200</BatchSize>')
      expect(soapBody).not.toContain('Marketing')
    })
  })
})

function makeRequestSpy(): { requestSpy: RequestClient; body: () => string } {
  let soapRequestBody = ''
  const requestSpy = jest.fn().mockImplementation((url: string, options?: { body?: string }) => {
    if (url.includes('auth.marketingcloudapis.com/v2/token')) {
      return Promise.resolve({
        data: {
          access_token: 'mock-access-token',
          soap_instance_url: 'https://mock-instance.soap.marketingcloudapis.com'
        }
      })
    } else if (url.includes('soap.marketingcloudapis.com/Service.asmx')) {
      soapRequestBody = options?.body || ''
      return Promise.resolve({ content: 'mock-xml-content' })
    }
    return Promise.resolve({ data: {} })
  }) as unknown as RequestClient
  return { requestSpy, body: () => soapRequestBody }
}
