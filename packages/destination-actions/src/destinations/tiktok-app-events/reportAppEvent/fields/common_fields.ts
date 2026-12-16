import { InputField } from '@segment/actions-core'
import { APP, APP_STATUS } from '../constants'

export const STANDARD_EVENTS = [
  'AchieveLevel',
  'AddPaymentInfo',
  'AddToCart',
  'AddToWishlist',
  'Checkout',
  'CompleteTutorial',
  'CreateGroup',
  'CreateRole',
  'GenerateLead',
  'InAppADClick',
  'InAppADImpr',
  'InstallApp',
  'JoinGroup',
  'LaunchAPP',
  'LoanApplication',
  'LoanApproval',
  'LoanDisbursal',
  'Login',
  'Purchase',
  'Rate',
  'Registration',
  'Search',
  'SpendCredits',
  'StartTrial',
  'Subscribe',
  'UnlockAchievement',
  'ViewContent'
]

export const common_fields: Record<string, InputField> = {
  event_source: {
    label: 'Event Source',
    type: 'string',
    required: true,
    description:
      "The type of events you are uploading through TikTok Events API. For non mobile related events use one of the following Integrations: [TikTok Conversions](https://segment.com/docs/connections/destinations/catalog/tiktok-conversions/), [TikTok Offline Conversions](https://segment.com/docs/connections/destinations/catalog/actions-tiktok-offline-conversions) or [TikTok Pixel](https://segment.com/docs/connections/destinations/catalog/actions-tiktok-pixel).",
    default: APP,
    choices: [
      {
        value: APP,
        label: 'The events took place on a Mobile App.'
      }
    ]
  },
  event: {
    label: 'Event Name',
    type: 'string',
    required: true,
    description:
      'The name of the event. Select a TikTok App Standard Event from the list, or enter a custom event name. Standard event names are case-sensitive. Custom app events can be used for reporting and audiences, but not for campaign optimization. See TikTok’s [Supported events documentation](https://business-api.tiktok.com/portal/docs?id=1771101186666498) for details.',
    dynamic: true
  },
  event_id: {
    label: 'Event ID',
    type: 'string',
    description:
      'A unique ID for this event, such as an order ID. Defaults to the Segment message ID. Use a different value for every event. Hashed or unhashed values are accepted.',
    default: {
      '@path': '$.messageId'
    }
  },
  timestamp: {
    label: 'Event Timestamp',
    type: 'string',
    description: 'Timestamp that the event took place, in ISO 8601 format.',
    default: {
      '@path': '$.timestamp'
    }
  },
  phone_number: {
    label: 'Phone Number',
    description:
      'A single phone number or array of phone numbers, including the country code (e.g. +14155550123). Segment normalizes each number to E.164 format (removes spaces and symbols, removes a leading 00 international prefix, keeps up to 15 digits, and adds a leading +), then hashes it before sending to TikTok. Numbers without a country code will not match.',
    type: 'string',
    multiple: true,
    default: {
      '@if': {
        exists: { '@path': '$.properties.phone' },
        then: { '@path': '$.properties.phone' },
        else: { '@path': '$.context.traits.phone' }
      }
    }
  },
  email: {
    label: 'Email',
    description:
      'A single email address or an array of email addresses. Segment will hash this value before sending to TikTok.',
    type: 'string',
    multiple: true,
    default: {
      '@if': {
        exists: { '@path': '$.properties.email' },
        then: { '@path': '$.properties.email' },
        else: { '@path': '$.context.traits.email' }
      }
    }
  },
  advertising_id: {
    label: 'Mobile Advertising ID',
    description:
      'Identifier for Advertisers (IDFA for iOS devices and AAID for Android devices). Used for mobile app events tracking.',
    type: 'string',
    default: {
      '@path': '$.context.device.advertisingId'
    }
  },
  app: {
    label: 'App Information',
    type: 'object',
    description: 'Information about the mobile app where the event took place.',
    defaultObjectUI: 'keyvalue',
    required: true,
    properties: {
      ios_app_store_id: {
        label: 'iOS App Store ID',
        description: 'The numeric App Store ID of your iOS app, from its App Store URL (e.g. 343200656 from https://apps.apple.com/us/app/angry-birds/id343200656). Required for iOS events.',
        type: 'string'
      },
      android_package_name: {
        label: 'Android Package Name',
        description: 'The package name of your Android app, from its Google Play URL (e.g. com.example.app). Required for Android events.',
        type: 'string'
      },
      app_name: {
        label: 'App Name',
        description: 'The name of the mobile app.',
        type: 'string'
      },
      app_version: {
        label: 'App Version',
        description: 'The version of the mobile app.',
        type: 'string'
      }
    },
    default: {
      android_package_name: {
        '@path': '$.context.app.namespace'
      },
      app_name: {
        '@path': '$.context.app.name'
      },
      app_version: {
        '@path': '$.context.app.version'
      }
    }
  },
  ad: {
    label: 'Ad Information',
    type: 'object',
    description: 'Information about the ad that led to the app event.',
    defaultObjectUI: 'keyvalue',
    properties: {
      callback: {
        label: 'Callback',
        description: 'Callback information to help attribute events.',
        type: 'string'
      },
      campaign_id: {
        label: 'Campaign ID',
        description: 'The TikTok campaign ID, typically parsed from the landing URL or deeplink.',
        type: 'string'
      },
      ad_id: {
        label: 'Ad Group ID',
        description: 'The TikTok ad group ID, typically parsed from the landing URL or deeplink.',
        type: 'string'
      },
      creative_id: {
        label: 'Ad ID',
        description: 'The TikTok ad ID, typically parsed from the landing URL or deeplink.',
        type: 'string'
      },
      is_retargeting: {
        label: 'Is Retargeting',
        description: 'Whether the user is a retargeting user.',
        type: 'boolean'
      },
      attributed: {
        label: 'Attributed',
        description: 'Whether the event is attributed.',
        type: 'boolean'
      },
      attribution_type: {
        label: 'Attribution Type',
        description: 'Attribution type.',
        type: 'string'
      },
      attribution_provider: {
        label: 'Attribution Provider',
        description: 'Attribution provider.',
        type: 'string'
      }
    }, 
    default: {
      attribution_provider: {
        '@path': '$.properties.provider'
      }
    }
  },
  device_details: {
    label: 'Device Details',
    type: 'object',
    defaultObjectUI: 'keyvalue',
    description: 'Mobile device details.',
    properties: {
      device_type: {
        label: 'Device Type',
        description: "The platform of the device: 'ios' or 'android'. Segment uses this value to select the Mobile App ID (iOS App Store ID or Android Package Name), to send the Mobile Advertising ID as IDFA or GAID, to send the Device ID as IDFV, and to set the ATT status when you select AUTO. Segment mobile libraries set this value automatically. For events from server-side sources, map this field to 'ios' or 'android'.",
        type: 'string'
      },
      device_id: {
        label: 'Device ID',
        description: 'The iOS IDFV. Android Device ID is not supported at this time.',
        type: 'string'
      },
      device_version: {
        label: 'Device Version',
        description: 'The operating system version of the device.',
        type: 'string'
      },
      ad_tracking_enabled: {
        label: 'Ad Tracking Enabled',
        description: 'Indicates whether the user permits ad tracking on their device. Used when ATT status is AUTO.',
        type: 'boolean'
      }
    },
    default: {
      device_type: {
        '@path': '$.context.device.type'
      },
      device_id: {
        '@path': '$.context.device.id'
      },
      device_version: {
        '@path': '$.context.os.version'
      },
      ad_tracking_enabled: {
        '@path': '$.context.device.adTrackingEnabled'
      }
    }
  },
  locale: {
    label: 'Locale',
    description:
      'The BCP 47 language identifier. For reference, refer to the [IETF BCP 47 standardized code](https://www.rfc-editor.org/rfc/bcp/bcp47.txt).',
    type: 'string',
    default: {
      '@path': '$.context.locale'
    }
  },
  att_status: {
    label: 'App Tracking Transparency Status',
    description: "The App Tracking Transparency (ATT) status of the user on iOS devices. TikTok requires this field for events from iOS 14.5+ devices. If you select AUTO, Segment sets the value as follows. Events where Device Type is not 'ios', and events from iOS versions below 14, get NOT_APPLICABLE. For other iOS events, AUTO uses the Ad Tracking Enabled field: true sends AUTHORIZED, false sends DENIED, and a missing value sends NOT_DETERMINED. AUTO cannot detect RESTRICTED, and it sends DENIED for users who were never asked. For more accurate results, map this field to the exact ATT status from your app. Use one of these values: AUTHORIZED, DENIED, NOT_DETERMINED, RESTRICTED or NOT_APPLICABLE.",
    type: 'string',
    required: true,
    choices: [
      { label: APP_STATUS.AUTHORIZED, value: APP_STATUS.AUTHORIZED },
      { label: APP_STATUS.DENIED , value: APP_STATUS.DENIED },
      { label: APP_STATUS.NOT_DETERMINED, value: APP_STATUS.NOT_DETERMINED },
      { label: APP_STATUS.RESTRICTED, value: APP_STATUS.RESTRICTED },
      { label: APP_STATUS.NOT_APPLICABLE, value: APP_STATUS.NOT_APPLICABLE },
      { label: APP_STATUS.AUTO, value: APP_STATUS.AUTO }
    ],
    default: APP_STATUS.AUTO
  },
  ip: {
    label: 'IP Address',
    type: 'string',
    description: 'IP address of the device.',
    default: {
      '@path': '$.context.ip'
    }
  },
  user_agent: {
    label: 'User Agent',
    type: 'string',
    description: 'User agent from the user’s device.',
    default: {
      '@path': '$.context.userAgent'
    }
  },
  contents: {
    label: 'Contents',
    type: 'object',
    multiple: true,
    description: 'Products related to the event. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent.',
    defaultObjectUI: 'keyvalue',
    properties: {
      price: {
        label: 'Price',
        description: 'Price of the item.',
        type: 'number'
      },
      quantity: {
        label: 'Quantity',
        description: 'Number of items. Recommended for Checkout.',
        type: 'number'
      },
      content_category: {
        label: 'Content Category',
        description: 'Category of the product item.',
        type: 'string'
      },
      content_id: {
        label: 'Content ID',
        description: 'ID of the product item.',
        type: 'string'
      },
      content_name: {
        label: 'Content Name',
        description: 'Name of the product item.',
        type: 'string'
      },
      brand: {
        label: 'Brand',
        description: 'Brand name of the product item.',
        type: 'string'
      }
    }
  },
  content_ids: {
    label: 'Content IDs',
    description:
      "Product IDs associated with the event, such as SKUs. Do not populate this field if the 'Contents' field is populated. This field accepts a single string value or an array of string values.",
    type: 'string',
    multiple: true,
    default: {
      '@path': '$.properties.content_ids'
    }
  },
  num_items: {
    label: 'Number of Items',
    type: 'integer',
    description: 'The number of items. Used with the Checkout event.',
    default: {
      '@path': '$.properties.num_items'
    }
  },
  content_type: {
    label: 'Content Type',
    description:
      'Type of the product item. When the `content_id` in the `Contents` field is specified as a `sku_id`, set this field to `product`. When the `content_id` in the `Contents` field is specified as an `item_group_id`, set this field to `product_group`. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent.',
    type: 'string',
    choices: [
      { label: 'product', value: 'product' },
      { label: 'product_group', value: 'product_group' }
    ],
    default: 'product'
  },
  currency: {
    label: 'Currency',
    type: 'string',
    description: 'ISO 4217 currency code. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent. Needed for TikTok ROAS reporting and value-based optimization.',
    default: {
      '@path': '$.properties.currency'
    }
  },
  value: {
    label: 'Value',
    type: 'number',
    description: 'Total value of the order or items. Recommended for AddToCart, AddToWishlist, Checkout, Purchase and ViewContent. Needed for TikTok ROAS reporting and value-based optimization.',
    default: {
      '@if': {
        exists: { '@path': '$.properties.value' },
        then: { '@path': '$.properties.value' },
        else: { '@path': '$.properties.revenue' }
      }
    }
  },
  description: {
    label: 'Description',
    type: 'string',
    description: 'A string description of the item or page.'
  },
  limited_data_use: {
    label: 'Limited Data Use',
    type: 'boolean',
    description:
      'Use this field to flag an event for limited data processing. TikTok will recognize this parameter as a request for limited data processing, and will limit its processing activities accordingly if the event shared occurred in an eligible location. To learn more about the Limited Data Use feature, refer to [Events API 2.0 - Limited Data Use](https://ads.tiktok.com/marketing_api/docs?id=1771101204435970).',
    default: {
      '@path': '$.properties.limited_data_use'
    }
  },
  test_event_code: {
    label: 'Test Event Code',
    type: 'string',
    description:
      'Use this field to specify that events should be test events rather than actual traffic. You can find your Test Event Code in your TikTok Events Manager under the "Test Event" tab. You\'ll want to remove your Test Event Code when sending real traffic through this integration.'
  },
  search_string: {
    label: 'Search String',
    type: 'string',
    description: 'The text string entered by the user for the search. Optionally used with the Search event.',
    default: {
      '@path': '$.properties.search_string'
    },
    depends_on: {
      conditions: [
        {
          fieldKey: 'event',
          operator: 'is',
          value: 'Search'
        }
      ]
    }
  },
  order_id: {
    label: 'Order ID',
    type: 'string',
    description: 'Order ID of the transaction.',
    default: {
      '@path': '$.properties.order_id'
    }
  },
  shop_id: {
    label: 'Shop ID',
    type: 'string',
    description: 'Shop ID of the transaction.',
    default: {
      '@path': '$.properties.shop_id'
    }
  },
  customer_type: {
    label: 'Customer Type',
    type: 'string',
    description: "Indicates if the customer is new or returning. Accepted values are 'new' and 'returning'. Other values are not sent."
  }
}
