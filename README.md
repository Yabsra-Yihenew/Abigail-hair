# Abigail Hair Food — MERN migration

A working React + Express + MongoDB project reconstructed from the public storefront at [abigail-hair-food-store.pages.dev](https://abigail-hair-food-store.pages.dev/). The private GitHub repository and its Git history were not accessible, so this is a standalone migration of the recoverable public site, not a Git patch against the original repository. No original backend, credentials, database records, or private files were recovered.

## Stack

- **React 18 + Vite:** home, shop, product guides, contact, bag/order enquiry, and staff workspace; English/Amharic toggle and responsive layout.
- **Node.js + Express:** `/api` endpoints, input validation, staff authentication, HTTP-only sessions, rate limiting, and static hosting for the built client.
- **MongoDB + Mongoose:** products, packages, materials, staff accounts, and sessions. The public catalog and packages are seeded from the deployed site. Sample materials are opt-in.
- The recovered public CSS, translations, and two product photos are included. Google Fonts are self-hosted with their OFL licenses. The original browser-only demo adapter and its public demo password hash are **not** included.

## Run locally

Requirements: Node.js 20.19+ and npm. MongoDB is optional for a development preview, required in production.

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:3000`
- API: `http://localhost:4000/api`
- Without `MONGODB_URI`, development uses an explicitly labeled **in-memory** store. It resets when the API stops; it is not a production database.
- Set `MONGODB_URI` to a local MongoDB instance or MongoDB Atlas for persistent data. The initial catalog is seeded automatically once. To seed manually: `npm run seed`. Optional local MongoDB: `docker compose up -d mongo` (data is kept in a named volume).
- To enable staff access, set `STAFF_USERNAME`, `STAFF_PASSWORD`, and a strong `SESSION_SECRET` in `.env`. For production, passwords must be at least 12 characters and the session secret at least 32. An existing staff account is never overwritten by seeding. Run `npm run staff:create` to provision it explicitly.
- `SEED_SAMPLE_MATERIALS=true` adds the five clearly labeled sample materials from the public demo. It is off by default.

## Production / hosting

The simplest deployment is a Node host that runs Express and serves the Vite build from the same origin:

```bash
npm ci
npm run build
NODE_ENV=production npm start
```

Set `MONGODB_URI`, `SESSION_SECRET`, `STAFF_USERNAME`, `STAFF_PASSWORD`, and `PORT` (if the host requires it). Use HTTPS; secure cookies are enabled by default in production. `TRUST_PROXY=1` is the production default for a single reverse proxy; adjust if your host differs. The app binds to `0.0.0.0`.

Cloudflare Pages can still host the static React build, but **it cannot run this Express/MongoDB server by itself**. Deploy the API separately to a Node host and set:

- Frontend build environment: `VITE_API_URL=https://your-api.example/api`
- API environment: `CLIENT_ORIGIN=https://your-frontend.example`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`
- Cloudflare Pages build command: `npm run build`; output directory: `client/dist`; add an SPA fallback for client-side routes (`/*` → `/index.html`). The included `client/public/_redirects` file provides that fallback.

The frontend uses relative `/api` by default when hosted with Express. All client-side routes have legacy `.html` redirects for the deployed site's URLs.

## API

| Method | Route | Access |
|---|---|---|
| GET | `/api/health`, `/api/config` | Public |
| GET | `/api/catalog`, `/api/packages` | Public |
| GET | `/products.json` | Public compatibility alias |
| POST | `/api/auth/login`, `/api/auth/logout` | Login / logout |
| GET | `/api/auth/me` | Staff session |
| GET, POST, PATCH | `/api/inventory` | Staff |
| PATCH, DELETE | `/api/inventory/:id` | Staff |
| GET, POST | `/api/materials` | Staff |
| PUT, PATCH, DELETE | `/api/materials/:id` | Staff |
| GET | `/api/guides` | Staff |
| PATCH | `/api/guides/:id` | Staff |
| GET | `/api/staff/packages` | Staff (includes hidden packages) |
| POST | `/api/packages` | Staff |
| PUT, DELETE | `/api/packages/:id` | Staff |

The old `/.netlify/functions/api/*` paths are also forwarded to the same Express router for compatibility. The live storefront’s checkout prepares a Telegram draft; it does **not** send messages automatically, store customer details, process payments, or claim an order was submitted.

## Tests

```bash
npm test                  # API, auth, CRUD, validation and configuration tests
npm run test:mongo        # same tests plus a real temporary MongoDB process
npm run build             # production React build
```

The MongoDB integration test downloads a temporary MongoDB binary the first time; it requires network access and Linux/macOS/Windows support. No database or staff credentials are committed.

## Applying to your private repository

Copy the project files into your local clone (or replace the old frontend/backend files), review the changes, and commit/push from your authenticated GitHub account. The original Git history and private files were unavailable here, so no push was attempted. Keep `.env` and any real credentials out of Git.
.
