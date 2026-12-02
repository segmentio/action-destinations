// Generated file. DO NOT MODIFY IT BY HAND.

export interface Settings {
  /**
   * Your Twilio API Key. You can find this in your [Twilio Console](https://console.twilio.com/) under Account > API Keys & Tokens.
   */
  username: string
  /**
   * Your Twilio API Secret. This is provided when you create an API Key in your [Twilio Console](https://console.twilio.com/) under Account > API Keys & Tokens.
   */
  password: string
  /**
   * Your Twilio Account ID. This can be found at the top of your [Twilio Console Dashboard](https://console.twilio.com/).
   */
  twilioAccount: string
  /**
   * The ID of the Twilio Event Producer that Track Event sends behavioral events to (starts with `events_producer_`). Required only for the Track Event action.
   */
  producerId?: string
  /**
   * The write key of the Twilio Event Producer (starts with `events_writekey_`). Required only for the Track Event action.
   */
  producerWriteKey?: string
  /**
   * For internal Twilio testing only. Leave empty. Selects the Twilio environment this destination calls; it is ignored in production, where the destination always uses Twilio production.
   */
  twilioEnvironment?: string
}
