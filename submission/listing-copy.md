# App Store listing copy

Use this text in the Shopify Partner Dashboard when submitting the app.

## App name

**Custom Checkout Form & Analytics**

## Tagline (subtitle)

Build custom pre-checkout forms and track inventory & sales — payment stays on Shopify.

## Description

Replace the standard add-to-cart flow with a merchant-configurable, multi-step custom form. Collect delivery preferences, gift notes, file uploads, and conditional fields — then **place a pending/COD order** directly or hand off to **Shopify's hosted checkout** for card payment. No card data ever touches the app.

**Form builder**
- Multi-step forms with live preview
- Field types: text, dropdown, radio, checkbox, date, quantity, file upload
- Conditional show/hide logic
- Per-collection or per-product form scopes

**Analytics**
- Inventory snapshots via webhooks + nightly reconciliation
- Sales attribution (`custom_form` vs standard checkout)
- Form response analytics and step drop-off

**Billing**
- Free: 1 form config
- Pro: unlimited forms + full analytics (14-day trial)

**Important:** This app does not process payments. Default flow places a pending order (COD); optional mode sends customers to Shopify checkout for cards.

## Privacy policy URL

`https://YOUR_PRODUCTION_DOMAIN/privacy`

## Support email

Set `APP_SUPPORT_EMAIL` in production and use the same address in the listing.

## Screenshot checklist

1. Form list (admin home)
2. Form builder with live preview
3. Analytics dashboard
4. Form response analytics
5. Billing / plan page
6. Storefront form on product page (mobile + desktop)
7. Thank-you modal after Place order (or Shopify checkout if enabled)

## Demo video script (60–90 sec)

1. Install app → open Setup guide
2. Show auto-created starter form
3. Open theme editor → add Custom Checkout Form block
4. Customer completes form on product page
5. Place order → thank-you (or Shopify checkout if enabled)
6. Show order in admin with custom attributes
7. Show analytics dashboard

## Reviewer notes (paste in submission)

- A **starter form is auto-created and published** on install.
- Open **Setup** in the app nav for form ID, API URL, and theme editor link.
- Default: **Place order** creates a pending/COD order (no checkout redirect). Optional: Shopify hosted checkout for cards.
- GDPR compliance webhooks are implemented.
- Test billing uses Shopify test mode on development stores.
