# Migration notes

## Recovered from the public deployment

- Home, shop, guide, contact, order enquiry, and staff UI markup and styling.
- Four products, two packages, English/Amharic translations, and two product photographs.
- Public product guide notes and the Telegram/TikTok links shown on the deployed site.
- The deployed staff area exposed a browser-only `demo-api.js` adapter; it is intentionally not shipped. The new staff area uses Express and MongoDB instead.

## Reconstructed / changed

- React components replace the original plain JavaScript DOM rendering.
- Express provides real API routes; Mongoose persists catalog, packages, materials, users, and sessions.
- Staff login uses bcrypt and HTTP-only, server-managed sessions. No public demo password hash or credentials are shipped.
- The bag stays in browser local storage for continuity; checkout still prepares a Telegram draft and does not claim to send an order.
- Legacy `.html` routes redirect to the React routes and preserve query strings and hashes.
- The public demo's five sample materials are optional and off by default.

## Not recoverable from a deployed website

- Original Git history, private source files, database contents, environment variables, and credentials.
- Any private backend or integrations not exposed by the public deployment.
- Any original repository-specific configuration not present in the public site.

The project is therefore a standalone migration. It has not been pushed to the private GitHub repository.
