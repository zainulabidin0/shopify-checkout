# Phase 5 — App Store submission checklist

Cross-reference: `01-product-requirements.md` Section 7 and `05-roadmap-and-acceptance-criteria.md` Phase 5.

## Pre-submission (automated)

```bash
npm run audit:submission
npm test
npm run typecheck
```

## Compliance (PRD Section 7)

| Item | Status | Notes |
|------|--------|-------|
| GDPR webhooks | Done | `customers/data_request`, `customers/redact`, `shop/redact` in toml + routes |
| Privacy policy | Done | Public `/privacy` route |
| OAuth scopes minimized | Done | 6 scopes, all used in code |
| No payment data on backend | Done | Draft order → pending order or checkout invoice URL |
| Uninstall handling | Done | `app/uninstalled` marks shop inactive, clears sessions |
| App Bridge embedded | Done | `AppProvider embedded` |
| Performance | Done | Lazy-loaded storefront JS (~13KB) |

## Partner Dashboard

See `submission/DEPLOY.md` for hosting (Vercel or Docker) before submitting.

- [ ] Set production `application_url` and redirect URLs (`shopify app deploy`)
- [ ] Paste listing copy from `submission/listing-copy.md`
- [ ] Upload 5+ screenshots (see listing-copy)
- [ ] Add privacy policy URL: `https://<domain>/privacy`
- [ ] Add support email (matches `APP_SUPPORT_EMAIL`)
- [ ] Run automated GDPR webhook checks in Partner Dashboard
- [ ] Submit for review

## Acceptance criteria

- [ ] GDPR webhooks pass Shopify automated checks
- [ ] Scopes match code exactly
- [ ] Fresh install: starter form + Setup guide (minimal manual steps)
- [ ] App approved or actionable feedback addressed
