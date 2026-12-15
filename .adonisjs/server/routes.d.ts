import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'marketing.sitemap': { paramsTuple?: []; params?: {} }
    'locale.update': { paramsTuple?: []; params?: {} }
    'translations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'lang': ParamValue,'version': ParamValue} }
    'health.show': { paramsTuple?: []; params?: {} }
    'health.details': { paramsTuple?: []; params?: {} }
    'webhooks.stripe': { paramsTuple?: []; params?: {} }
    'webhooks.inbound_mail': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.contact': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.contact.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.legal': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.thanks': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'search.preview': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'search.suggestions': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'ads.click': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'email.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quoteEmail.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'new_account.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'new_account.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'agency_signup.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'agency_signup.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'session.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'session.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'passkey.login.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'passkey.login': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.forgot': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.email': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.reset': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'password.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'session.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'email.notice': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'email.verification.resend': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.password.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'account.passkeys.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'products.image_search': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'onboarding.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'onboarding.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.invitations.accept': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'dashboard.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'dashboard.widgets.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.settings': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.settings.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.switch': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.leave': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.archive': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.members': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.members.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.members.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.invitations.resend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.profile': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.profile.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.profile.quoteEmail.resend': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.documents.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.documents.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.documents.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.documents.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'documentId': ParamValue} }
    'rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.items.from_product': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.suppliers.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.suppliers.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'supplierId': ParamValue} }
    'rfqs.messages.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'supplierId': ParamValue} }
    'rfqs.publish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.send': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.deadline.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.decline': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.messages.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.accept': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.reject': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_documents.select': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quote_documents.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.quotes.create': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'rfqId': ParamValue} }
    'supplier.quotes.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'rfqId': ParamValue} }
    'supplier.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.submit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'quote_cart.items.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'quote_cart.items.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.items.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.checkout': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'orders.deliver': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'orders.cancel': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.produce': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.ship': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.cancel': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'notifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'notifications.read': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'notifications.readAll': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'messages.report': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.wallet.top_up': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.status': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.subscription.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.subscription.checkout': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.subscription.portal': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.settings': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.contacts.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.contacts.move': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.insights.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.dashboard': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.dashboard.widgets.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.wallets.adjust': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.suspend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ads.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.background_tasks.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.organizations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.archive': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.change_type': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.member_role': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'membershipId': ParamValue} }
    'admin.organizations.remove_member': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'membershipId': ParamValue} }
    'admin.organizations.revoke_invitation': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'invitationId': ParamValue} }
    'admin.organizations.resend_invitation': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'invitationId': ParamValue} }
    'admin.organizations.subscriptions.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.subscriptions.extend': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'subscriptionId': ParamValue} }
    'admin.organizations.subscriptions.cancel': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'subscriptionId': ParamValue} }
    'admin.users.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.users.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.platform_role.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.suspend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.reactivate': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.resend_verification': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.password_reset': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.audit.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.imports.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.errors': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ai.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ai.backfill': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ai.translations': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ai.translations.correct': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'entity': ParamValue,'id': ParamValue,'translationLocale': ParamValue} }
    'admin.queue.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.queue.retry': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.queue.cancel': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.queue.schedules.run': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.search.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.search.reindex': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.search.evaluate': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.retryAll': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.mail.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.inbound_mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.attach': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.replay': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.storage.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.storage.recover': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.health.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.hide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.unhide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.unpublish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.publish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.archive': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.reindex': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.moderation.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.moderation.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'type': ParamValue,'id': ParamValue} }
    'admin.moderation.decide': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'type': ParamValue,'id': ParamValue} }
    'admin.supplier_links.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.supplier_links.link': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.supplier_links.unlink': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.agency_reviews.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.agency_reviews.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.agency_reviews.decide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.expire': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.remind': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.reports': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.block': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.unblock': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.hide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.unhide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.warn': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.demand.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.demand.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.translate': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.move': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attribute_values.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attribute_values.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.attribute_values.move': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.attribute_values.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.certifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.certifications.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.certifications.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue} }
    'admin.categories.attributes.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.ranges.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
  }
  GET: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'marketing.sitemap': { paramsTuple?: []; params?: {} }
    'translations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'lang': ParamValue,'version': ParamValue} }
    'health.show': { paramsTuple?: []; params?: {} }
    'health.details': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.contact': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.legal': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.thanks': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'search.preview': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'search.suggestions': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'ads.click': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'email.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quoteEmail.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'new_account.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'agency_signup.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'session.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'passkey.login.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.forgot': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.reset': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'email.notice': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'onboarding.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'dashboard.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.settings': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.members': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.profile': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.quotes.create': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'rfqId': ParamValue} }
    'supplier.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'notifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.subscription.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.insights.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.dashboard': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.organizations.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.organizations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.users.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.audit.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.imports.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.imports.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.errors': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ai.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ai.translations': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.search.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.inbound_mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.storage.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.health.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.moderation.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.moderation.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'type': ParamValue,'id': ParamValue} }
    'admin.supplier_links.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.agency_reviews.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.agency_reviews.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.reports': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.demand.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.demand.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.certifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
  }
  HEAD: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'marketing.sitemap': { paramsTuple?: []; params?: {} }
    'translations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'lang': ParamValue,'version': ParamValue} }
    'health.show': { paramsTuple?: []; params?: {} }
    'health.details': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.contact': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.legal': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'marketing.thanks': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'suppliers.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'slug': ParamValue} }
    'search.preview': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'search.suggestions': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'ads.click': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'email.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quoteEmail.verify': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'new_account.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'agency_signup.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'session.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'passkey.login.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.forgot': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.reset': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'email.notice': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.options': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'onboarding.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'dashboard.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.settings': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.members': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.profile': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quote_documents.download': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.quotes.create': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'rfqId': ParamValue} }
    'supplier.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'notifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.subscription.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.insights.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.dashboard': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.organizations.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.organizations.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.users.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.audit.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.consents.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.imports.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.imports.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.errors': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ai.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ai.translations': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.search.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.inbound_mail.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.storage.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.health.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.moderation.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.moderation.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'type': ParamValue,'id': ParamValue} }
    'admin.supplier_links.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.agency_reviews.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.agency_reviews.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.rfqs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.quotes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.quotes.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.orders.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.orders.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.reports': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.messaging.show': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.demand.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.demand.export': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.certifications.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.certifications.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
  }
  POST: {
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'locale.update': { paramsTuple?: []; params?: {} }
    'webhooks.stripe': { paramsTuple?: []; params?: {} }
    'webhooks.inbound_mail': { paramsTuple?: []; params?: {} }
    'marketing.contact.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'new_account.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'agency_signup.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'session.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'passkey.login': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.email': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'password.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'session.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'email.verification.resend': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'products.image_search': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'onboarding.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.invitations.accept': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.settings.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.switch': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.archive': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.invitations.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.invitations.resend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.profile.quoteEmail.resend': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.documents.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.products.documents.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.items.from_product': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.suppliers.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.messages.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'supplierId': ParamValue} }
    'rfqs.publish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.send': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.decline': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.rfqs.messages.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_documents.select': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quote_documents.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'rfqId': ParamValue} }
    'supplier.quotes.submit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.items.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'quote_cart.checkout': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'notifications.readAll': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'messages.report': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.ads.wallet.top_up': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.subscription.checkout': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.subscription.portal': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.move': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ads.wallets.adjust': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.ads.suspend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ads.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.background_tasks.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.archive': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.resend_invitation': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'invitationId': ParamValue} }
    'admin.organizations.subscriptions.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.subscriptions.cancel': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'subscriptionId': ParamValue} }
    'admin.users.suspend': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.reactivate': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.resend_verification': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.users.password_reset': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.announcements.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.announcements.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.imports.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ai.backfill': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.queue.retry': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.queue.cancel': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'queue': ParamValue,'id': ParamValue} }
    'admin.queue.schedules.run': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.search.reindex': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.search.evaluate': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.retryAll': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.mail.retry': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.attach': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.replay': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.inbound_mail.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.storage.recover': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.products.hide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.unhide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.unpublish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.publish': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.archive': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.restore': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.products.reindex': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.moderation.decide': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'type': ParamValue,'id': ParamValue} }
    'admin.supplier_links.link': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.agency_reviews.decide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.expire': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.rfqs.remind': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.block': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.unblock': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.hide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.unhide': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.warn': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.messaging.dismiss': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.translate': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attributes.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.attribute_values.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.certifications.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.marking_techniques.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.categories.attributes.store': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue} }
  }
  PATCH: {
    'account.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.password.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.members.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.profile.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'rfqs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.deadline.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.accept': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quotes.reject': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.quotes.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.items.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'orders.deliver': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'orders.cancel': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.produce': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.ship': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.orders.cancel': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'notifications.read': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.status': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.contacts.settings': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'supplier.contacts.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.change_type': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.member_role': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'membershipId': ParamValue} }
    'admin.organizations.subscriptions.extend': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'subscriptionId': ParamValue} }
    'admin.users.platform_role.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.ai.translations.correct': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'entity': ParamValue,'id': ParamValue,'translationLocale': ParamValue} }
    'admin.categories.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.move': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attribute_values.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.attribute_values.move': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.certifications.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.update': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.ranges.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
  }
  DELETE: {
    'account.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'account.passkeys.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.leave': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'organization.members.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'organization.invitations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.documents.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.products.documents.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'documentId': ParamValue} }
    'rfqs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'rfqs.suppliers.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'supplierId': ParamValue} }
    'supplier.quotes.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'quote_cart.items.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.ads.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'supplier.contacts.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.organizations.remove_member': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'membershipId': ParamValue} }
    'admin.organizations.revoke_invitation': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'invitationId': ParamValue} }
    'admin.users.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.supplier_links.unlink': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attributes.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.attribute_values.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue,'valueId': ParamValue} }
    'admin.certifications.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.marking_techniques.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'admin.categories.attributes.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'locale': ParamValue,'categoryId': ParamValue,'id': ParamValue} }
  }
  PUT: {
    'dashboard.widgets.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'admin.dashboard.widgets.update': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}