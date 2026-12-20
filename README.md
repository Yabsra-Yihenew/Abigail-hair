# Abigail Hair Food — MERN migration

A working React + Express + MongoDB project reconstructed from the public storefront at [abigail-hair-food-store.pages.dev](https://abigail-hair-food-store.pages.dev/). At the time of the migration, the original private source and Git history were unavailable, so this is a standalone migration of the recoverable public site rather than a patch against that source. No original backend, credentials, database records, or private files were recovered.

## Stack

- **React 18 + Vite:** home, shop, product guides, contact, customer order/payment pages, and staff workspace; English/Amharic toggle and responsive layout.
- **Node.js + Express:** `/api` endpoints, input validation, staff authentication, HTTP-only sessions, rate limiting, private proof uploads, and static hosting for the built client.
- **MongoDB + Mongoose:** products, packages, materials, orders, payment records, staff accounts, channel-post drafts, sessions, and private payment proofs in GridFS. The current product descriptions, supplied prices, use directions, and package contents are seeded from the shop-provided catalog. Four supplied figures are shown without a confirmed currency; the two prices explicitly marked “br” are listed in ETB. Sample materials are opt-in.
- The recovered public CSS, translations, and two product photos are included. Google Fonts are self-hosted with their OFL licenses. The original browser-only demo adapter and its public demo password hash are **not** included. A separate fictional sample admin panel is available at `/admin?demo=1`; it stores demo edits only in the current browser and never changes live shop data.

## Run locally

Requirements: Node.js 20.19+ and npm. MongoDB is optional for a development preview, required in production.

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:3000`
- API: `http://localhost:4000/api`
- The browser-only sample admin opens at `http://localhost:3000/admin?demo=1` (or use **Open browser-only demo** from `/admin`). It uses fictional sample data in this browser's `localStorage`; it has no login protection and cannot read or change the real store. Do not enter real customer or business data there.
- Without `MONGODB_URI`, development uses an explicitly labeled **in-memory** store, including orders and payment files. It resets when the API stops; it is not a production database. Production requires MongoDB; proof files are stored privately in GridFS and served only to staff.
- Set `MONGODB_URI` to a local MongoDB instance or MongoDB Atlas for persistent data. The catalog is seeded automatically; versioned catalog migrations refresh supplied product copy and packages while preserving stock counts and staff-enabled settings, except that the retained legacy Hair Butter record is hidden for staff review. Catalog v3 refreshes the latest product descriptions, prices, use directions and package notes in databases that already completed v2. To seed manually: `npm run seed`. Optional local MongoDB: `docker compose up -d mongo` (data is kept in a named volume).
- To enable the initial owner login, set `STAFF_USERNAME`, `STAFF_PASSWORD`, and a strong `SESSION_SECRET` in `.env`. Passwords must be at least 12 characters; production session secrets must be at least 32. An existing account is never overwritten by seeding. Run `npm run staff:create` to provision the owner explicitly. Once signed in, the owner can add named staff accounts, reset passwords, or disable access in **Staff management**; password resets and access changes invalidate existing sessions. Staff can update their own profile and password. Only owners can access team management, Telegram settings, and channel-post drafts.
- `SEED_SAMPLE_MATERIALS=true` adds the five clearly labeled sample materials from the public demo. It is off by default.

## Orders and payment proofs

1. A customer submits the items, name, and phone number from the bag. The server snapshots the selected product names and creates a private order link with a random access token; only its hash is stored.
2. Staff signs into `/admin`, reviews the live dashboard, then opens **Orders** to confirm the ETB total and manual bank/mobile-money payment instructions. The customer sees these on the private order page.
3. The customer uploads a JPG, PNG, WebP, or PDF receipt (maximum 5 MB), selects Bank transfer or Telebirr, and may report the amount paid. Proofs are not public; staff must be signed in to view the receipt image/PDF and selected method. Staff can approve or reject a proof, then move paid orders through processing, ready, and completed.
4. The secure dashboard summarizes verified payment revenue, today's orders, stock alerts, top-selling products, recent orders, pending receipt screenshots, and whether Telegram settings are present. The **Payments** queue polls for new proofs and shows a review badge. Only the owner can open **Telegram bot management** to customize the 24/7 customer bot's shop name, username, channel name, welcome message, support phone, Telebirr/CBE checkout details, delivery fee, and free-delivery threshold. The panel lists the available customer commands and retains the owner-only payment-alert connection test. Saving writes settings to the server immediately; when a bot token is connected, the API also updates the Telegram profile, commands, and webhook. Customer replies read the latest saved settings without a restart. The bot token, chat ID, and webhook secret stay server-side and are never displayed in the browser; update credentials in the API host's secret/configuration panel and restart the API. A public HTTPS `PUBLIC_APP_URL` and a dedicated `TELEGRAM_WEBHOOK_SECRET` are required for Telegram's customer webhook (the session secret is used as a fallback). If Telegram is unavailable, settings remain saved and the panel offers **Apply to Telegram** to retry. **Channel post drafts** remain private manual copy/paste drafts and are not sent or published by the bot. The browser-only demo has a clearly labeled local bot preview and reset action; it never changes the real bot or shop. Never put the bot token in frontend variables or Git.

This is a **manual payment workflow**, not an online payment gateway. The catalog shows the supplied figures: Kids Hair Oil and Hair Oil (1500 each), Treatment Oil (1200), and Hair Cleanser + Treatment (2200) are shown without a confirmed currency. Herbal Powder Hair Mask (1200 br) and Moisturizer Cream (1500 br) are listed in ETB. The Anti-Dandruff Oil price and package totals remain unlisted. Staff confirms every final order total and payment instructions, then reviews each receipt before marking an order paid. Product images can be added to the catalog later.

### Catalog details to confirm

The storefront flags unresolved source details rather than silently choosing: Kids Hair Oil age guidance (4 months–6 years vs. “all ages”) and the unclear “Rozmery free” size note; Treatment Oil’s wet-hair vs. roughly three-hour pre-wash directions; Herbal Powder Hair Mask’s 45–90 vs. 45–60 minute timing; and Moisturizer Cream’s 200 g vs. 200 ml size. Confirm these with the shop before relying on the directions or age/size labels. The legacy Hair Butter record is retained but hidden from the public catalog for staff review; it has not been replaced by Moisturizer Cream.

## Production / hosting

The simplest deployment is a Node host that runs Express and serves the Vite build from the same origin:

```bash
npm ci
npm run build
NODE_ENV=production npm start
```

Set `MONGODB_URI`, `SESSION_SECRET`, `STAFF_USERNAME`, `STAFF_PASSWORD`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, and `PUBLIC_APP_URL` (plus `PORT` if the host requires it). For the customer webhook, also set a dedicated `TELEGRAM_WEBHOOK_SECRET`; if it is omitted, the server uses `SESSION_SECRET`. `PUBLIC_APP_URL` must be the public HTTPS origin of this API, without a query string or credentials. Telegram variables are server-only secrets. Without them, the staff dashboard still shows pending proofs but external Telegram alerts and customer replies are disabled. Use HTTPS; secure cookies are enabled by default in production. `TRUST_PROXY=1` is the production default for a single reverse proxy; adjust if your host differs. The app binds to `0.0.0.0`.

Cloudflare Pages can still host the static React build, but **it cannot run this Express/MongoDB server by itself**. Deploy the API separately to a Node host. For a Cloudflare Workers build that runs `npx wrangler deploy`, set the Wrangler static-assets directory to `./dist`; the Vite build now writes there. Cloudflare Pages publishes its output directory directly and does not need a Wrangler deploy command.

- Frontend build environment: `VITE_API_URL=https://your-api.example/api`
- API environment: `CLIENT_ORIGIN=https://your-frontend.example`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`
- Cloudflare Pages build command: `npm run build`; output directory: `dist`. Pages serves `index.html` for client-side routes when there is no top-level `404.html`. For Workers deployed with `npx wrangler deploy`, SPA fallback is configured in `wrangler.jsonc` with `assets.not_found_handling: "single-page-application"`; do not add a catch-all `_redirects` rule, which Wrangler rejects as an infinite loop.

The frontend uses relative `/api` by default when hosted with Express. All client-side routes have legacy `.html` redirects for the deployed site's URLs.

## API

| Method | Route | Access |
|---|---|---|
| GET | `/api/health`, `/api/config` | Public |
| GET | `/api/catalog`, `/api/packages` | Public |
| GET | `/products.json` | Public compatibility alias |
| POST | `/api/orders` | Public, rate-limited; returns a private customer access token |
| GET | `/api/orders/:id` | Customer access token in `X-Order-Token` header |
| POST | `/api/orders/:id/payments` | Customer access token in header; multipart proof upload |
| POST | `/api/auth/login`, `/api/auth/logout` | Login / logout |
| GET | `/api/auth/me` | Staff session |
| PUT | `/api/auth/profile` | Signed-in user; update display name, username, or password (current password required to change password) |
| GET | `/api/staff/users` | Owner; list staff accounts without credential fields |
| POST | `/api/staff/users` | Owner; create a staff account |
| PATCH, DELETE | `/api/staff/users/:id` | Owner; update/reset, deactivate, or remove a staff account |
| GET | `/api/staff/telegram/status` | Owner; reports whether the server-only bot token and chat ID are present |
| GET, PUT | `/api/staff/telegram/settings` | Owner; read or save customer-bot introduction and checkout settings; PUT synchronizes connected Telegram controls immediately |
| POST | `/api/staff/telegram/apply` | Owner; rate-limited retry to synchronize saved settings with Telegram |
| GET | `/api/staff/telegram/commands` | Owner; list available customer bot commands |
| POST | `/api/telegram/webhook` | Telegram; requires the configured webhook secret header and uses the latest saved settings for customer replies |
| POST | `/api/staff/telegram/test` | Owner; rate-limited test message to the configured Telegram admin chat |
| GET, POST | `/api/staff/channel-posts` | Owner; list or create private channel-post drafts |
| PATCH, DELETE | `/api/staff/channel-posts/:id` | Owner; update or remove a draft; no publish endpoint exists |
| GET | `/api/orders` | Staff; latest 200 orders plus any older pending-proof orders, pending-proof count, and total-order count |
| PATCH | `/api/orders/:id` | Staff; confirm total/instructions and fulfillment status |
| GET | `/api/orders/:id/payments/:paymentId/proof` | Staff only |
| PATCH | `/api/payments/:id` | Staff; approve or reject a proof |
| GET, POST, PATCH | `/api/inventory` | Staff |
| PATCH, DELETE | `/api/inventory/:id` | Staff |
| GET, POST | `/api/materials` | Staff |
| PUT, PATCH, DELETE | `/api/materials/:id` | Staff |
| GET | `/api/guides` | Staff |
| PATCH | `/api/guides/:id` | Staff |
| GET | `/api/staff/packages` | Staff (includes hidden packages) |
| POST | `/api/packages` | Staff |
| PUT, DELETE | `/api/packages/:id` | Staff |

The old `/.netlify/functions/api/*` paths are also forwarded to the same Express router for compatibility. Checkout now stores an order request and gives the customer a private status link. Staff confirms the amount and manual payment instructions; customers upload proof and staff approve or reject it. The app does not charge a card or verify transfers automatically.

## Tests

```bash
npm test                  # API, auth, CRUD, order/payment proof, validation and configuration tests
npm run test:mongo        # same tests plus a real temporary MongoDB process
npm run build             # production React build
```

The MongoDB integration test downloads a temporary MongoDB binary the first time; it requires network access and Linux/macOS/Windows support. No database or staff credentials are committed.

## Deployment notes

Set the environment variables on the Node host before creating staff accounts. Keep `.env`, Telegram bot credentials, and all real customer/order data out of Git. Payment proof files are private but contain sensitive information; restrict database access and backups, and define a retention period appropriate for your business.
