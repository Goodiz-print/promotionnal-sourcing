 
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractRawResponse, ExtractResponse } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'event_stream': {
    methods: ["GET","HEAD"]
    pattern: '/__transmit/events'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'subscribe': {
    methods: ["POST"]
    pattern: '/__transmit/subscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'unsubscribe': {
    methods: ["POST"]
    pattern: '/__transmit/unsubscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'marketing.sitemap': {
    methods: ["GET","HEAD"]
    pattern: '/sitemap.xml'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sitemap']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sitemap']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sitemap']>>>
    }
  }
  'locale.update': {
    methods: ["POST"]
    pattern: '/locale'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/locale').updateLocaleValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/locale').updateLocaleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/locale_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/locale_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/locale_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'translations.show': {
    methods: ["GET","HEAD"]
    pattern: '/i18n/:lang/:version'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { lang: ParamValue; version: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/translations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/translations_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/translations_controller').default['show']>>>
    }
  }
  'health.show': {
    methods: ["GET","HEAD"]
    pattern: '/health'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
    }
  }
  'health.details': {
    methods: ["GET","HEAD"]
    pattern: '/health/details'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_details_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_details_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/health_details_controller').default['show']>>>
    }
  }
  'webhooks.stripe': {
    methods: ["POST"]
    pattern: '/webhooks/stripe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/stripe_webhook_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/stripe_webhook_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/stripe_webhook_controller').default['store']>>>
    }
  }
  'webhooks.inbound_mail': {
    methods: ["POST"]
    pattern: '/webhooks/inbound-mail'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inbound_mail_webhook_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inbound_mail_webhook_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inbound_mail_webhook_controller').default['store']>>>
    }
  }
  'home': {
    methods: ["GET","HEAD"]
    pattern: '/:locale'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
    }
  }
  'marketing.contact': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/contact'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
    }
  }
  'marketing.contact.store': {
    methods: ["POST"]
    pattern: '/:locale/contact'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/contact').contactRequestValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/contact').contactRequestValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sendContact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sendContact']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['sendContact']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'marketing.legal': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/legal'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legal']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legal']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legal']>>>
    }
  }
  'marketing.privacy': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/privacy'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
    }
  }
  'marketing.thanks': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/thanks'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['thanks']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['thanks']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['thanks']>>>
    }
  }
  'suppliers.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/suppliers'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['index']>>>
    }
  }
  'suppliers.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/suppliers/:slug'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; slug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['show']>>>
    }
  }
  'products.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/products'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/products_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/products_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/products_controller').default['index']>>>
    }
  }
  'products.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/products/:slug'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; slug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/products_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/products_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/products_controller').default['show']>>>
    }
  }
  'search.preview': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/search/preview'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/search_preview').searchPreviewValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/search_preview_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/search_preview_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/search_preview_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'search.suggestions': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/search/suggestions'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/search_suggestions_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/search_suggestions_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/search_suggestions_controller').default['show']>>>
    }
  }
  'ads.click': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/ads/click/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ad_clicks_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ad_clicks_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/ad_clicks_controller').default['show']>>>
    }
  }
  'organization.invitations.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/organization/invitations/:id/accept'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['show']>>>
    }
  }
  'email.verify': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/email/verify/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['verify']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['verify']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['verify']>>>
    }
  }
  'supplier.quoteEmail.verify': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/quote-email/verify/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_email_verification_controller').default['verify']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_email_verification_controller').default['verify']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_email_verification_controller').default['verify']>>>
    }
  }
  'new_account.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/signup'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['create']>>>
    }
  }
  'new_account.store': {
    methods: ["POST"]
    pattern: '/:locale/signup'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').signupValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/user').signupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'agency_signup.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/signup/agency'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['create']>>>
    }
  }
  'agency_signup.store': {
    methods: ["POST"]
    pattern: '/:locale/signup/agency'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/agency_signup').agencySignupValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/agency_signup').agencySignupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/agency_signup_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/login'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['create']>>>
    }
  }
  'session.store': {
    methods: ["POST"]
    pattern: '/:locale/login'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
    }
  }
  'passkey.login.options': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/passkeys/options'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['options']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['options']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['options']>>>
    }
  }
  'passkey.login': {
    methods: ["POST"]
    pattern: '/:locale/passkeys/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/passkey').authenticatePasskeyValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/passkey').authenticatePasskeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_session_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'password.forgot': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/password/forgot'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['create']>>>
    }
  }
  'password.email': {
    methods: ["POST"]
    pattern: '/:locale/password/forgot'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password').forgotPasswordValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/password').forgotPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'password.reset': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/password/reset/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['edit']>>>
    }
  }
  'password.update': {
    methods: ["POST"]
    pattern: '/:locale/password/reset/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/password').resetPasswordValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/password').resetPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.destroy': {
    methods: ["POST"]
    pattern: '/:locale/logout'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
    }
  }
  'email.notice': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/email/verify'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['notice']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['notice']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['notice']>>>
    }
  }
  'email.verification.resend': {
    methods: ["POST"]
    pattern: '/:locale/email/verification/resend'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['resend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['resend']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['resend']>>>
    }
  }
  'account.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/account'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['show']>>>
    }
  }
  'account.update': {
    methods: ["PATCH"]
    pattern: '/:locale/account'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').updateAccountValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/account').updateAccountValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'account.password.update': {
    methods: ["PATCH"]
    pattern: '/:locale/account/password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').updatePasswordValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/account').updatePasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['updatePassword']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['updatePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['updatePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'account.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/account'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').destroyAccountValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/account').destroyAccountValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'account.passkeys.options': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/account/passkeys/options'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['options']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['options']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['options']>>>
    }
  }
  'account.passkeys.store': {
    methods: ["POST"]
    pattern: '/:locale/account/passkeys'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/passkey').registerPasskeyValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/passkey').registerPasskeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'account.passkeys.update': {
    methods: ["PATCH"]
    pattern: '/:locale/account/passkeys/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/passkey').renamePasskeyValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/passkey').renamePasskeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'account.passkeys.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/account/passkeys/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/passkey_controller').default['destroy']>>>
    }
  }
  'products.image_search': {
    methods: ["POST"]
    pattern: '/:locale/products/image-search'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/image_search').imageSearchValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/image_search').imageSearchValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/product_image_search_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/product_image_search_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/product_image_search_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'onboarding.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/onboarding'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['show']>>>
    }
  }
  'onboarding.store': {
    methods: ["POST"]
    pattern: '/:locale/onboarding'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').onboardingValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').onboardingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.invitations.accept': {
    methods: ["POST"]
    pattern: '/:locale/organization/invitations/:id/accept'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['accept']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['accept']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/invitation_acceptance_controller').default['accept']>>>
    }
  }
  'dashboard.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/dashboard'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dashboard_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dashboard_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/dashboard_controller').default['show']>>>
    }
  }
  'dashboard.widgets.update': {
    methods: ["PUT"]
    pattern: '/:locale/dashboard/widgets'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/dashboard_preference').updateOrganizationDashboardWidgetsValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/dashboard_preference').updateOrganizationDashboardWidgetsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateOrganization']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateOrganization']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateOrganization']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.settings': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/organization/settings'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['show']>>>
    }
  }
  'organization.settings.update': {
    methods: ["POST"]
    pattern: '/:locale/organization/settings'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization').updateOrganizationValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/organization').updateOrganizationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/settings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.switch': {
    methods: ["POST"]
    pattern: '/:locale/organization/switch/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['switch']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['switch']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['switch']>>>
    }
  }
  'organization.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/organization/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['create']>>>
    }
  }
  'organization.store': {
    methods: ["POST"]
    pattern: '/:locale/organization/new'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').onboardingValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').onboardingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.leave': {
    methods: ["DELETE"]
    pattern: '/:locale/organization/leave'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['leave']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['leave']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['leave']>>>
    }
  }
  'organization.archive': {
    methods: ["POST"]
    pattern: '/:locale/organization/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['archive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['archive']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/lifecycle_controller').default['archive']>>>
    }
  }
  'organization.members': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/organization/members'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['index']>>>
    }
  }
  'organization.members.update': {
    methods: ["PATCH"]
    pattern: '/:locale/organization/members/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').updateMemberRoleValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').updateMemberRoleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.members.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/organization/members/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/members_controller').default['destroy']>>>
    }
  }
  'organization.invitations.store': {
    methods: ["POST"]
    pattern: '/:locale/organization/invitations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_invitation').inviteMemberValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_invitation').inviteMemberValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.invitations.resend': {
    methods: ["POST"]
    pattern: '/:locale/organization/invitations/:id/resend'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['resend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['resend']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['resend']>>>
    }
  }
  'organization.invitations.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/organization/invitations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/organization/invitations_controller').default['destroy']>>>
    }
  }
  'supplier.profile': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/profile'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['show']>>>
    }
  }
  'supplier.profile.update': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/profile'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_profile').updateSupplierProfileValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_profile').updateSupplierProfileValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.profile.quoteEmail.resend': {
    methods: ["POST"]
    pattern: '/:locale/supplier/profile/quote-email/resend'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['resendQuoteEmailVerification']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['resendQuoteEmailVerification']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/profile_controller').default['resendQuoteEmailVerification']>>>
    }
  }
  'supplier.products.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/products'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/supplier_product').supplierProductIndexValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.products.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/products/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['create']>>>
    }
  }
  'supplier.products.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/products'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_product').createSupplierProductValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_product').createSupplierProductValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.products.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/products/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['edit']>>>
    }
  }
  'supplier.products.update': {
    methods: ["POST"]
    pattern: '/:locale/supplier/products/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_product').updateSupplierProductValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_product').updateSupplierProductValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.products.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/products/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_controller').default['destroy']>>>
    }
  }
  'supplier.documents.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/profile/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/document').organizationDocumentValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/document').organizationDocumentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.documents.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/profile/documents/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/document_controller').default['destroy']>>>
    }
  }
  'supplier.products.documents.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/products/:id/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/document').productDocumentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/document').productDocumentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.products.documents.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/products/:id/documents/:documentId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; documentId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/product_document_controller').default['destroy']>>>
    }
  }
  'rfqs.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/rfqs'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['index']>>>
    }
  }
  'rfqs.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/rfqs/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['create']>>>
    }
  }
  'rfqs.store': {
    methods: ["POST"]
    pattern: '/:locale/rfqs'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq').rfqValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq').rfqValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'rfqs.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/rfqs/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['show']>>>
    }
  }
  'rfqs.update': {
    methods: ["PATCH"]
    pattern: '/:locale/rfqs/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq').rfqValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq').rfqValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'rfqs.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/rfqs/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['destroy']>>>
    }
  }
  'rfqs.items.from_product': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/items/from-product'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq').rfqProductValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq').rfqProductValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addProduct']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addProduct']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addProduct']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'rfqs.suppliers.store': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/suppliers'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq').rfqSuppliersValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq').rfqSuppliersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addSuppliers']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addSuppliers']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['addSuppliers']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'rfqs.suppliers.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/rfqs/:id/suppliers/:supplierId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; supplierId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['removeSupplier']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['removeSupplier']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['removeSupplier']>>>
    }
  }
  'rfqs.messages.store': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/suppliers/:supplierId/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq_message').rfqMessageValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; supplierId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq_message').rfqMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfq_messages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfq_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfq_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'rfqs.publish': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/publish'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['publish']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['publish']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['publish']>>>
    }
  }
  'rfqs.send': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/send'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['send']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['send']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['send']>>>
    }
  }
  'rfqs.close': {
    methods: ["POST"]
    pattern: '/:locale/rfqs/:id/close'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['close']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['close']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['close']>>>
    }
  }
  'rfqs.deadline.update': {
    methods: ["PATCH"]
    pattern: '/:locale/rfqs/:id/deadline'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq').rfqDeadlineValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq').rfqDeadlineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['extendDeadline']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['extendDeadline']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/rfqs_controller').default['extendDeadline']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.rfqs.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/rfqs'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['index']>>>
    }
  }
  'supplier.rfqs.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/rfqs/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['show']>>>
    }
  }
  'supplier.rfqs.decline': {
    methods: ["POST"]
    pattern: '/:locale/supplier/rfqs/:id/decline'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['decline']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['decline']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/rfqs_controller').default['decline']>>>
    }
  }
  'supplier.rfqs.messages.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/rfqs/:id/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rfq_message').rfqMessageValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rfq_message').rfqMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/rfq_messages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/rfq_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/rfq_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'quotes.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/quotes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['show']>>>
    }
  }
  'quotes.accept': {
    methods: ["PATCH"]
    pattern: '/:locale/quotes/:id/accept'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['accept']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['accept']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['accept']>>>
    }
  }
  'quotes.reject': {
    methods: ["PATCH"]
    pattern: '/:locale/quotes/:id/reject'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['reject']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['reject']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quotes_controller').default['reject']>>>
    }
  }
  'quote_documents.download': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/quote-documents/:id/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['download']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['download']>>>
    }
  }
  'quote_documents.select': {
    methods: ["POST"]
    pattern: '/:locale/quote-documents/:id/select'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['select']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['select']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_documents_controller').default['select']>>>
    }
  }
  'supplier.quote_documents.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/rfqs/:id/quote-documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_quote_document').supplierQuoteDocumentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_quote_document').supplierQuoteDocumentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.quote_documents.download': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/quote-documents/:id/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['download']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quote_documents_controller').default['download']>>>
    }
  }
  'supplier.quotes.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/quotes'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['index']>>>
    }
  }
  'supplier.quotes.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/rfqs/:rfqId/quotes/new'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; rfqId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['create']>>>
    }
  }
  'supplier.quotes.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/rfqs/:rfqId/quotes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/quote').quoteValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; rfqId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/quote').quoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.quotes.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/quotes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['show']>>>
    }
  }
  'supplier.quotes.update': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/quotes/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/quote').quoteValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/quote').quoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.quotes.submit': {
    methods: ["POST"]
    pattern: '/:locale/supplier/quotes/:id/submit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['submit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['submit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['submit']>>>
    }
  }
  'supplier.quotes.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/quotes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/quotes_controller').default['destroy']>>>
    }
  }
  'quote_cart.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/quote-cart'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['show']>>>
    }
  }
  'quote_cart.items.store': {
    methods: ["POST"]
    pattern: '/:locale/quote-cart/items'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/quote_cart').quoteCartItemValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/quote_cart').quoteCartItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'quote_cart.items.update': {
    methods: ["PATCH"]
    pattern: '/:locale/quote-cart/items/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/quote_cart').quoteCartItemUpdateValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/quote_cart').quoteCartItemUpdateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'quote_cart.items.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/quote-cart/items/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['destroy']>>>
    }
  }
  'quote_cart.checkout': {
    methods: ["POST"]
    pattern: '/:locale/quote-cart/checkout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/quote_cart').quoteCartCheckoutValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/quote_cart').quoteCartCheckoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['checkout']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['checkout']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/quote_cart_controller').default['checkout']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'orders.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/orders'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['index']>>>
    }
  }
  'orders.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/orders/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['show']>>>
    }
  }
  'orders.deliver': {
    methods: ["PATCH"]
    pattern: '/:locale/orders/:id/deliver'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['deliver']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['deliver']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['deliver']>>>
    }
  }
  'orders.cancel': {
    methods: ["PATCH"]
    pattern: '/:locale/orders/:id/cancel'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['cancel']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/orders_controller').default['cancel']>>>
    }
  }
  'supplier.orders.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/orders'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['index']>>>
    }
  }
  'supplier.orders.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/orders/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['show']>>>
    }
  }
  'supplier.orders.confirm': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/orders/:id/confirm'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['confirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['confirm']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['confirm']>>>
    }
  }
  'supplier.orders.produce': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/orders/:id/produce'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['produce']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['produce']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['produce']>>>
    }
  }
  'supplier.orders.ship': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/orders/:id/ship'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['ship']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['ship']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['ship']>>>
    }
  }
  'supplier.orders.cancel': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/orders/:id/cancel'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['cancel']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/orders_controller').default['cancel']>>>
    }
  }
  'notifications.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/notifications'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['index']>>>
    }
  }
  'notifications.read': {
    methods: ["PATCH"]
    pattern: '/:locale/notifications/:id/read'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['read']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['read']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['read']>>>
    }
  }
  'notifications.readAll': {
    methods: ["POST"]
    pattern: '/:locale/notifications/read-all'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['readAll']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['readAll']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['readAll']>>>
    }
  }
  'messages.report': {
    methods: ["POST"]
    pattern: '/:locale/messages/:id/report'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/message_report').reportMessageValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/message_report').reportMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/message_report_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/message_report_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/message_report_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.ads.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/ads'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['index']>>>
    }
  }
  'supplier.ads.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/ads/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['create']>>>
    }
  }
  'supplier.ads.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/ads'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ads').adCampaignValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ads').adCampaignValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.ads.wallet.top_up': {
    methods: ["POST"]
    pattern: '/:locale/supplier/ads/wallet/top-up'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ads').adTopUpValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ads').adTopUpValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_wallet_controller').default['topUp']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_wallet_controller').default['topUp']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_wallet_controller').default['topUp']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.ads.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/ads/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['edit']>>>
    }
  }
  'supplier.ads.update': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/ads/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ads').adCampaignUpdateValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ads').adCampaignUpdateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.ads.status': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/ads/:id/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ads').adCampaignStatusValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ads').adCampaignStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['updateStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['updateStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['updateStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.ads.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/ads/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/ad_campaign_controller').default['destroy']>>>
    }
  }
  'supplier.subscription.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/subscription'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['show']>>>
    }
  }
  'supplier.subscription.checkout': {
    methods: ["POST"]
    pattern: '/:locale/supplier/subscription/checkout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/subscription').subscriptionCheckoutValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/subscription').subscriptionCheckoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['checkout']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['checkout']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['checkout']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.subscription.portal': {
    methods: ["POST"]
    pattern: '/:locale/supplier/subscription/portal'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['portal']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['portal']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/subscription_controller').default['portal']>>>
    }
  }
  'supplier.contacts.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/contacts'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['index']>>>
    }
  }
  'supplier.contacts.store': {
    methods: ["POST"]
    pattern: '/:locale/supplier/contacts'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_contact').supplierContactValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_contact').supplierContactValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.contacts.settings': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/contacts/settings'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_contact').supplierContactSettingsValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_contact').supplierContactSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['settings']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['settings']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['settings']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.contacts.update': {
    methods: ["PATCH"]
    pattern: '/:locale/supplier/contacts/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_contact').supplierContactValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_contact').supplierContactValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.contacts.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/supplier/contacts/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['destroy']>>>
    }
  }
  'supplier.contacts.move': {
    methods: ["POST"]
    pattern: '/:locale/supplier/contacts/:id/move'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/supplier_contact').supplierContactMoveValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/supplier_contact').supplierContactMoveValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['move']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/contacts_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'supplier.insights.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/supplier/insights'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/supplier/insights_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/supplier/insights_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/supplier/insights_controller').default['index']>>>
    }
  }
  'admin.dashboard': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/dashboard_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/dashboard_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/dashboard_controller').default['index']>>>
    }
  }
  'admin.dashboard.widgets.update': {
    methods: ["PUT"]
    pattern: '/:locale/admin/widgets'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/dashboard_preference').updateAdminDashboardWidgetsValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/dashboard_preference').updateAdminDashboardWidgetsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateAdmin']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateAdmin']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/dashboard_widgets_controller').default['updateAdmin']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.ads.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/ads'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/ads').adminAdListValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.ads.wallets.adjust': {
    methods: ["POST"]
    pattern: '/:locale/admin/ads/wallets/adjust'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ads').adminAdWalletAdjustmentValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ads').adminAdWalletAdjustmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['adjustWallet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['adjustWallet']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['adjustWallet']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.ads.suspend': {
    methods: ["POST"]
    pattern: '/:locale/admin/ads/:id/suspend'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['suspend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['suspend']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['suspend']>>>
    }
  }
  'admin.ads.restore': {
    methods: ["POST"]
    pattern: '/:locale/admin/ads/:id/restore'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['restore']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['restore']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ad_controller').default['restore']>>>
    }
  }
  'admin.background_tasks.dismiss': {
    methods: ["POST"]
    pattern: '/:locale/admin/background-tasks/:id/dismiss'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/background_task_controller').default['dismiss']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/background_task_controller').default['dismiss']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/background_task_controller').default['dismiss']>>>
    }
  }
  'admin.organizations.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/organizations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_organization').adminOrganizationFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/organizations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_controller').default['show']>>>
    }
  }
  'admin.organizations.archive': {
    methods: ["POST"]
    pattern: '/:locale/admin/organizations/:id/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['archive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['archive']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['archive']>>>
    }
  }
  'admin.organizations.restore': {
    methods: ["POST"]
    pattern: '/:locale/admin/organizations/:id/restore'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['restore']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['restore']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['restore']>>>
    }
  }
  'admin.organizations.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/organizations/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOrganizationUpdateValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOrganizationUpdateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.change_type': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/organizations/:id/type'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOrganizationTypeValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOrganizationTypeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeType']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeType']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeType']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.member_role': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/organizations/:id/members/:membershipId/role'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOrganizationMemberRoleValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; membershipId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOrganizationMemberRoleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeMemberRole']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeMemberRole']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['changeMemberRole']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.remove_member': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/organizations/:id/members/:membershipId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; membershipId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['removeMember']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['removeMember']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['removeMember']>>>
    }
  }
  'admin.organizations.revoke_invitation': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/organizations/:id/invitations/:invitationId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; invitationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['revokeInvitation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['revokeInvitation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['revokeInvitation']>>>
    }
  }
  'admin.organizations.resend_invitation': {
    methods: ["POST"]
    pattern: '/:locale/admin/organizations/:id/invitations/:invitationId/resend'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; invitationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['resendInvitation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['resendInvitation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_management_controller').default['resendInvitation']>>>
    }
  }
  'admin.organizations.subscriptions.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/organizations/:id/subscriptions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_subscription').adminSubscriptionCreateValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_subscription').adminSubscriptionCreateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.subscriptions.extend': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/organizations/:id/subscriptions/:subscriptionId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_subscription').adminSubscriptionExtendValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; subscriptionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_subscription').adminSubscriptionExtendValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['extend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['extend']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['extend']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.subscriptions.cancel': {
    methods: ["POST"]
    pattern: '/:locale/admin/organizations/:id/subscriptions/:subscriptionId/cancel'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; subscriptionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['cancel']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/organization_subscription_controller').default['cancel']>>>
    }
  }
  'admin.users.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/users'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_user').adminUserFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/users/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_controller').default['show']>>>
    }
  }
  'admin.users.platform_role.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/users/:id/platform-role'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_user').updatePlatformRoleValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_user').updatePlatformRoleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/platform_role_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/platform_role_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/platform_role_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.suspend': {
    methods: ["POST"]
    pattern: '/:locale/admin/users/:id/suspend'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_user').suspendUserValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_user').suspendUserValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['suspend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['suspend']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['suspend']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.reactivate': {
    methods: ["POST"]
    pattern: '/:locale/admin/users/:id/reactivate'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['reactivate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['reactivate']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['reactivate']>>>
    }
  }
  'admin.users.resend_verification': {
    methods: ["POST"]
    pattern: '/:locale/admin/users/:id/resend-verification'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['resendVerification']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['resendVerification']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['resendVerification']>>>
    }
  }
  'admin.users.password_reset': {
    methods: ["POST"]
    pattern: '/:locale/admin/users/:id/password-reset'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['passwordReset']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['passwordReset']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['passwordReset']>>>
    }
  }
  'admin.users.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/users/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/user_account_controller').default['destroy']>>>
    }
  }
  'admin.audit.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/audit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_audit').auditFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/audit_log_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/audit_log_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/audit_log_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.consents.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/consents'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_consent').adminConsentFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.consents.export': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/consents/export'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_consent').adminConsentExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['export']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['export']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/consent_controller').default['export']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.announcements.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/announcements'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.announcements.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/announcements/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['create']>>>
    }
  }
  'admin.announcements.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/announcements'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.announcements.retry': {
    methods: ["POST"]
    pattern: '/:locale/admin/announcements/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['retry']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['retry']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/announcement_controller').default['retry']>>>
    }
  }
  'admin.imports.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/imports'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_import').adminImportFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.imports.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/imports/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['show']>>>
    }
  }
  'admin.imports.retry': {
    methods: ["POST"]
    pattern: '/:locale/admin/imports/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['retry']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['retry']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['retry']>>>
    }
  }
  'admin.imports.errors': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/imports/:id/errors'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['errors']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['errors']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/import_controller').default['errors']>>>
    }
  }
  'admin.ai.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/ai'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['index']>>>
    }
  }
  'admin.ai.backfill': {
    methods: ["POST"]
    pattern: '/:locale/admin/ai/backfill'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_ai').adminAiBackfillValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_ai').adminAiBackfillValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['backfill']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['backfill']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['backfill']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.ai.translations': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/ai/translations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_ai').adminAiTranslationFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['translations']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['translations']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['translations']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.ai.translations.correct': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/ai/translations/:entity/:id/:translationLocale'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_ai').adminAiCorrectionValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; entity: ParamValue; id: ParamValue; translationLocale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_ai').adminAiCorrectionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['correct']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['correct']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/ai_controller').default['correct']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.queue.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/queue'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_queue').adminQueueFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.queue.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/queue/jobs/:queue/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; queue: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['show']>>>
    }
  }
  'admin.queue.retry': {
    methods: ["POST"]
    pattern: '/:locale/admin/queue/jobs/:queue/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; queue: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['retry']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['retry']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['retry']>>>
    }
  }
  'admin.queue.cancel': {
    methods: ["POST"]
    pattern: '/:locale/admin/queue/jobs/:queue/:id/cancel'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; queue: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['cancel']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['cancel']>>>
    }
  }
  'admin.queue.schedules.run': {
    methods: ["POST"]
    pattern: '/:locale/admin/queue/schedules/:id/run'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['runSchedule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['runSchedule']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/queue_controller').default['runSchedule']>>>
    }
  }
  'admin.search.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/search'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['index']>>>
    }
  }
  'admin.search.reindex': {
    methods: ["POST"]
    pattern: '/:locale/admin/search/reindex'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_search').adminSearchReindexValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_search').adminSearchReindexValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['reindex']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['reindex']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['reindex']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.search.evaluate': {
    methods: ["POST"]
    pattern: '/:locale/admin/search/evaluate'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['evaluate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['evaluate']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/search_controller').default['evaluate']>>>
    }
  }
  'admin.mail.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/mail'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_mail').adminMailFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.mail.retryAll': {
    methods: ["POST"]
    pattern: '/:locale/admin/mail/retry'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_mail').adminMailRetryAllValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_mail').adminMailRetryAllValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retryAll']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retryAll']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retryAll']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.mail.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/mail/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['show']>>>
    }
  }
  'admin.mail.retry': {
    methods: ["POST"]
    pattern: '/:locale/admin/mail/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retry']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retry']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/mail_controller').default['retry']>>>
    }
  }
  'admin.inbound_mail.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/inbound-mail'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_inbound_mail').adminInboundMailFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.inbound_mail.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/inbound-mail/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_inbound_mail').adminInboundMailShowValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.inbound_mail.attach': {
    methods: ["POST"]
    pattern: '/:locale/admin/inbound-mail/:id/attach'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_inbound_mail').adminInboundMailAttachValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_inbound_mail').adminInboundMailAttachValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['attach']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['attach']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['attach']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.inbound_mail.replay': {
    methods: ["POST"]
    pattern: '/:locale/admin/inbound-mail/:id/replay'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['replay']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['replay']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['replay']>>>
    }
  }
  'admin.inbound_mail.dismiss': {
    methods: ["POST"]
    pattern: '/:locale/admin/inbound-mail/:id/dismiss'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['dismiss']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['dismiss']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/inbound_mail_controller').default['dismiss']>>>
    }
  }
  'admin.storage.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/storage'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['index']>>>
    }
  }
  'admin.storage.recover': {
    methods: ["POST"]
    pattern: '/:locale/admin/storage/recover'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['recover']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['recover']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/storage_controller').default['recover']>>>
    }
  }
  'admin.health.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/health'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/health_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/health_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/health_controller').default['index']>>>
    }
  }
  'admin.products.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/products'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_product').adminProductFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.products.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/products/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_controller').default['show']>>>
    }
  }
  'admin.products.hide': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/hide'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_product').adminProductHideValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_product').adminProductHideValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['hide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['hide']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['hide']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.products.unhide': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/unhide'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unhide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unhide']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unhide']>>>
    }
  }
  'admin.products.unpublish': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/unpublish'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unpublish']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unpublish']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['unpublish']>>>
    }
  }
  'admin.products.publish': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/publish'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['publish']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['publish']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['publish']>>>
    }
  }
  'admin.products.archive': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['archive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['archive']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['archive']>>>
    }
  }
  'admin.products.restore': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/restore'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['restore']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['restore']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['restore']>>>
    }
  }
  'admin.products.reindex': {
    methods: ["POST"]
    pattern: '/:locale/admin/products/:id/reindex'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['reindex']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['reindex']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/product_management_controller').default['reindex']>>>
    }
  }
  'admin.moderation.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/moderation'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_moderation').moderationFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.moderation.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/moderation/:type/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; type: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['show']>>>
    }
  }
  'admin.moderation.decide': {
    methods: ["POST"]
    pattern: '/:locale/admin/moderation/:type/:id/decision'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_moderation').moderationDecisionValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; type: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_moderation').moderationDecisionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['decide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['decide']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/moderation_controller').default['decide']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.supplier_links.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/supplier-links'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_supplier_link').supplierLinkFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.supplier_links.link': {
    methods: ["POST"]
    pattern: '/:locale/admin/supplier-links/:id/link'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_supplier_link').supplierLinkValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_supplier_link').supplierLinkValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['link']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['link']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['link']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.supplier_links.unlink': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/supplier-links/:id/link'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['unlink']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['unlink']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/supplier_link_controller').default['unlink']>>>
    }
  }
  'admin.agency_reviews.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/agency-reviews'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_agency_review').agencyReviewFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.agency_reviews.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/agency-reviews/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['show']>>>
    }
  }
  'admin.agency_reviews.decide': {
    methods: ["POST"]
    pattern: '/:locale/admin/agency-reviews/:id/decision'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_agency_review').agencyReviewDecisionValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_agency_review').agencyReviewDecisionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['decide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['decide']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/agency_review_controller').default['decide']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.rfqs.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/rfqs'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_trade').adminRfqFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.rfqs.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/rfqs/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['show']>>>
    }
  }
  'admin.rfqs.close': {
    methods: ["POST"]
    pattern: '/:locale/admin/rfqs/:id/close'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['close']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['close']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['close']>>>
    }
  }
  'admin.rfqs.expire': {
    methods: ["POST"]
    pattern: '/:locale/admin/rfqs/:id/expire'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['expire']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['expire']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['expire']>>>
    }
  }
  'admin.rfqs.remind': {
    methods: ["POST"]
    pattern: '/:locale/admin/rfqs/:id/remind'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['remind']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['remind']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/rfq_controller').default['remind']>>>
    }
  }
  'admin.quotes.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/quotes'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_trade').adminQuoteFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.quotes.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/quotes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/quote_controller').default['show']>>>
    }
  }
  'admin.orders.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/orders'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_trade').adminOrderFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.orders.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/orders/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/order_controller').default['show']>>>
    }
  }
  'admin.messaging.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/messaging'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_messaging').adminConversationFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.messaging.reports': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/messaging/reports'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/admin_messaging').adminReportFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['reports']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['reports']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['reports']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.messaging.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/messaging/conversations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['show']>>>
    }
  }
  'admin.messaging.block': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/conversations/:id/block'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_messaging').adminBlockConversationValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_messaging').adminBlockConversationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['block']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['block']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['block']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.messaging.unblock': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/conversations/:id/unblock'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unblock']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unblock']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unblock']>>>
    }
  }
  'admin.messaging.hide': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/messages/:id/hide'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['hide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['hide']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['hide']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.messaging.unhide': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/messages/:id/unhide'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unhide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unhide']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['unhide']>>>
    }
  }
  'admin.messaging.warn': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/messages/:id/warn'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['warn']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['warn']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['warn']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.messaging.dismiss': {
    methods: ["POST"]
    pattern: '/:locale/admin/messaging/reports/:id/dismiss'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_messaging').adminModerationNoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['dismiss']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['dismiss']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/messaging_controller').default['dismiss']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.demand.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/demand'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['index']>>>
    }
  }
  'admin.demand.export': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/demand/export'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['export']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['export']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/demand_controller').default['export']>>>
    }
  }
  'admin.categories.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/categories'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['index']>>>
    }
  }
  'admin.categories.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/categories/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['create']>>>
    }
  }
  'admin.categories.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/categories'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category').createCategoryValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category').createCategoryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.categories.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/categories/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['edit']>>>
    }
  }
  'admin.categories.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/categories/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category').updateCategoryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category').updateCategoryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.categories.translate': {
    methods: ["POST"]
    pattern: '/:locale/admin/categories/translate'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['translate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['translate']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['translate']>>>
    }
  }
  'admin.categories.move': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/categories/:id/move'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category').moveCategoryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category').moveCategoryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['move']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.categories.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/categories/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_controller').default['destroy']>>>
    }
  }
  'admin.attributes.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/attributes'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['index']>>>
    }
  }
  'admin.attributes.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/attributes/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['create']>>>
    }
  }
  'admin.attributes.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/attributes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/attribute').createAttributeValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/attribute').createAttributeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.attributes.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/attributes/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['edit']>>>
    }
  }
  'admin.attributes.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/attributes/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/attribute').updateAttributeValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/attribute').updateAttributeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.attributes.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/attributes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_controller').default['destroy']>>>
    }
  }
  'admin.attribute_values.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/attributes/:id/values'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/attribute').createAttributeValueValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/attribute').createAttributeValueValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.attribute_values.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/attributes/:id/values/:valueId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/attribute').updateAttributeValueValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; valueId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/attribute').updateAttributeValueValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.attribute_values.move': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/attributes/:id/values/:valueId/move'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/attribute').moveAttributeValueValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; valueId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/attribute').moveAttributeValueValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['move']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['move']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.attribute_values.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/attributes/:id/values/:valueId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue; valueId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/attribute_value_controller').default['destroy']>>>
    }
  }
  'admin.certifications.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/certifications'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['index']>>>
    }
  }
  'admin.certifications.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/certifications/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['create']>>>
    }
  }
  'admin.certifications.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/certifications'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/certification').createCertificationValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/certification').createCertificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.certifications.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/certifications/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['edit']>>>
    }
  }
  'admin.certifications.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/certifications/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/certification').updateCertificationValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/certification').updateCertificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.certifications.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/certifications/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/certification_controller').default['destroy']>>>
    }
  }
  'admin.marking_techniques.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/marking-techniques'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['index']>>>
    }
  }
  'admin.marking_techniques.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/marking-techniques/new'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['create']>>>
    }
  }
  'admin.marking_techniques.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/marking-techniques'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marking_technique').createMarkingTechniqueValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marking_technique').createMarkingTechniqueValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.marking_techniques.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/admin/marking-techniques/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['edit']>>>
    }
  }
  'admin.marking_techniques.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/marking-techniques/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marking_technique').updateMarkingTechniqueValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marking_technique').updateMarkingTechniqueValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.marking_techniques.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/marking-techniques/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/marking_technique_controller').default['destroy']>>>
    }
  }
  'admin.categories.attributes.store': {
    methods: ["POST"]
    pattern: '/:locale/admin/categories/:categoryId/attributes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category_attribute').addCategoryAttributeValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; categoryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category_attribute').addCategoryAttributeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.categories.attributes.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/categories/:categoryId/attributes/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category_attribute').updateCategoryAttributeValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; categoryId: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category_attribute').updateCategoryAttributeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.categories.attributes.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/admin/categories/:categoryId/attributes/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; categoryId: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['destroy']>>>
    }
  }
  'admin.categories.attributes.ranges.update': {
    methods: ["PATCH"]
    pattern: '/:locale/admin/categories/:categoryId/attributes/:id/ranges'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/category_attribute').updateCategoryAttributeRangesValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { locale: ParamValue; categoryId: ParamValue; id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/category_attribute').updateCategoryAttributeRangesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['updateRanges']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['updateRanges']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/category_attribute_controller').default['updateRanges']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
}
