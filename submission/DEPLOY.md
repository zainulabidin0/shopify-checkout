# Production deployment

Deploy the app to a **stable HTTPS URL** so the theme block no longer depends on a dev tunnel.

## Option A — Vercel (recommended)

### 1. Prerequisites

- Neon (or other) PostgreSQL — copy `DATABASE_URL` from `.env`
- Shopify API key/secret from Partner Dashboard
- Optional: Upstash Redis for background jobs (`REDIS_URL`)

### 2. Create Vercel project

```bash
cd custom-checkout-app
npx vercel link
```

Or import the repo in the [Vercel dashboard](https://vercel.com/new).

### 3. Environment variables (Production)

| Variable | Value |
|----------|--------|
| `SHOPIFY_API_KEY` | Partner Dashboard → Client ID |
| `SHOPIFY_API_SECRET` | Partner Dashboard → Client secret |
| `SHOPIFY_APP_URL` | `https://your-app.vercel.app` (no trailing slash) |
| `SCOPES` | `read_products,read_inventory,read_locations,write_draft_orders,read_orders,write_files` |
| `DATABASE_URL` | Neon connection string |
| `ENCRYPTION_KEY` | 64-char hex (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `APP_SUPPORT_EMAIL` | Support email for App Store listing |
| `REDIS_URL` | Optional — enables BullMQ worker for inventory jobs |

### 4. Deploy

```bash
npx vercel --prod
```

Build runs `prisma migrate deploy` then `npm run build` (see `vercel.json`).

### 5. Point Shopify at production

```bash
# Set SHOPIFY_APP_URL in Vercel first, then:
shopify app deploy
```

This updates `application_url`, redirect URLs, and webhooks in the Partner Dashboard.

### 6. Update theme block

In the theme editor, set **App API base URL** to your production URL (e.g. `https://your-app.vercel.app`).

---

## Option B — Docker (Railway, Fly.io, Render)

```bash
docker build -t custom-checkout-app .
docker run -p 3000:3000 \
  -e DATABASE_URL=... \
  -e SHOPIFY_API_KEY=... \
  -e SHOPIFY_API_SECRET=... \
  -e SHOPIFY_APP_URL=https://your-domain.com \
  -e SCOPES=read_products,read_inventory,read_locations,write_draft_orders,read_orders,write_files \
  -e ENCRYPTION_KEY=... \
  custom-checkout-app
```

Then run `shopify app deploy` with the same production URL.

For background inventory reconciliation, run a second container:

```bash
npm run worker
```

---

## Post-deploy checklist

```bash
npm run audit:submission
npm test
npm run typecheck
```

- [ ] Install app on dev store from production URL
- [ ] Theme block API URL = production domain
- [ ] Submit test form → order appears in Admin
- [ ] Partner Dashboard → GDPR webhook tests pass
- [ ] Paste listing copy from `listing-copy.md` and submit for review

## Dev vs production

| | Development | Production |
|---|-------------|------------|
| URL | `shopify app dev` tunnel / ngrok | Vercel or Docker host |
| `SHOPIFY_APP_URL` | CLI injects automatically | Must match deployed domain |
| Theme block | Update URL when tunnel changes | Set once |
