# Migration notes

## Recovered and current shop-supplied content

- Home, shop, guide, contact, order enquiry, and staff UI markup and styling.
- The current shop-supplied catalog contains seven listed products and seven packages, English/Amharic translations, and two product photographs. The legacy Hair Butter record is retained but hidden pending staff review; it has not been replaced by Moisturizer Cream.
- Public product guide notes and the Telegram/TikTok links shown on the deployed site.
- The deployed staff area exposed a browser-only `demo-api.js` adapter; it is intentionally not shipped. The new staff area uses Express and MongoDB instead.

## Reconstructed / changed

- React components replace the original plain JavaScript DOM rendering.
- Express provides real API routes; Mongoose persists catalog, packages, materials, users, and sessions.
- Staff login uses bcrypt and HTTP-only, server-managed sessions. No public demo password hash or credentials are shipped.
- The bag stays in browser local storage until checkout creates a server-side order request. Customers receive a private access link, staff confirm the total and manual payment instructions, and customers can upload private payment proof for staff review.
- Payment receipts are stored in MongoDB GridFS in production (in memory for local development), restricted to staff-only proof routes, and limited to JPG, PNG, WebP, or PDF files up to 5 MB. Optional Telegram bot notifications alert admins when a proof is uploaded.
- Legacy `.html` routes redirect to the React routes and preserve query strings and hashes.
- The public demo's five sample materials are optional and off by default.

## Not recoverable from a deployed website

- Original Git history, private source files, database contents, environment variables, and credentials.
- Any private backend or integrations not exposed by the public deployment.
- Any original repository-specific configuration not present in the public site.

The project is therefore a standalone migration. It has not been pushed to the private GitHub repository.
