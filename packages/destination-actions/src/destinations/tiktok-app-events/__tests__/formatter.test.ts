import { formatEmails, formatPhones, formatAdvertisingId } from '../reportAppEvent/formatter'

describe('Tiktok Conversions Formatter', () => {
  describe('formatEmails', () => {
    it('should hash and encode email addresses', () => {
      const emails = ['bugsbunny@warnerbros.com', 'daffyduck@warnerbros.com']
      const result = formatEmails(emails, { 'smart-hashing': true })
      expect(result).toEqual([
        '67e28cdcc3e845d3a4da05ca9fe5ddb7320a83b4cc2167f0555a3b04f63511e3',
        '2d2fb2388f17f86affee71d632978425a3037fa8eed5b3f2baaa458c80d495ed'
      ])
    })

    it('should not hash and encode already hashed email addresses', () => {
      const emails = [
        '67e28cdcc3e845d3a4da05ca9fe5ddb7320a83b4cc2167f0555a3b04f63511e3',
        '2d2fb2388f17f86affee71d632978425a3037fa8eed5b3f2baaa458c80d495ed'
      ]
      const result = formatEmails(emails, { 'smart-hashing': true })
      expect(result).toEqual(emails)
    })

    it('should trim and lowercase email addresses before hashing', () => {
      const result = formatEmails([' BugsBunny@WarnerBros.com '])
      expect(result).toEqual(['67e28cdcc3e845d3a4da05ca9fe5ddb7320a83b4cc2167f0555a3b04f63511e3'])
    })

    it('should drop empty and whitespace-only email addresses', () => {
      const result = formatEmails(['', '   ', 'bugsbunny@warnerbros.com'])
      expect(result).toEqual(['67e28cdcc3e845d3a4da05ca9fe5ddb7320a83b4cc2167f0555a3b04f63511e3'])
    })
  })

  describe('formatPhones', () => {
    it('should hash and encode phone numbers', () => {
      const phones = ['12345678901234', '98765432109876']
      const result = formatPhones(phones, { 'smart-hashing': true })
      expect(result).toEqual([
        '00a63bd0437d6ca0fa7b95c00ab2e7c020faa71440e5246750d6b517689e6777',
        'ce7b12d132a021393e793d21d6e8e673ac06042922b73cc10f2d7db597657a4a'
      ])
    })

    it('should not hash and encode already hashed phone numbers', () => {
      const phones = [
        'c17c025fb9ed44eae8a9d5c9df0312af5c6161bd79bd669692364fc5ecaf108a',
        '5a1b78d720b151af8e69fde486784c1c279996813d20d23badbcce1e1037ee91'
      ]
      const result = formatPhones(phones, { 'smart-hashing': true })
      expect(result).toEqual(phones)
    })

    it('should normalize phone numbers to E.164 before hashing', () => {
      const expected = ['36a2cef4ff9bf7a1abd2a93359136b870393be4106e6c5d19b72ff564f9deca4'] // sha256('+14155550123')
      expect(formatPhones(['+14155550123'])).toEqual(expected)
      expect(formatPhones(['+1 (415) 555-0123'])).toEqual(expected)
      expect(formatPhones(['001 415.555.0123'])).toEqual(expected)
    })

    it('should keep a single leading 0 so national numbers cannot match another country', () => {
      expect(formatPhones(['07700 900123'])).toEqual([
        '3809ebb019acc249e8f02cc25d195cc443f44a9c28f41a83bdd2ed21313bfb88' // sha256('+07700900123')
      ])
      expect(formatPhones(['07700 900123'])).not.toEqual(formatPhones(['+7700900123']))
    })

    it('should keep up to 15 digits', () => {
      expect(formatPhones(['+123456789012345'])).not.toEqual(formatPhones(['+12345678901234']))
      expect(formatPhones(['+1234567890123456'])).toEqual(formatPhones(['+123456789012345']))
    })

    it('should drop phone numbers with no digits', () => {
      expect(formatPhones(['', '   ', 'n/a', '+'])).toEqual([])
    })
  })

  describe('formatAdvertisingId', () => {
    it('should lowercase and trim advertising IDs before hashing', () => {
      const result = formatAdvertisingId(" 7A3CBEA0-BDF5-11E4-8DFC-AA07A5B093DB ")
      expect(result).toEqual('08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1')
    })

    it('should not hash and encode already hashed advertising IDs', () => {
      const result = formatAdvertisingId("08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1")
      expect(result).toEqual('08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1')
    })

    it('should drop all-zero advertising IDs', () => {
      expect(formatAdvertisingId('00000000-0000-0000-0000-000000000000')).toBeUndefined()
    })
  })
})
