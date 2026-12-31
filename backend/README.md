# NEXA DIGITAL API (Stage 1)

This service is the server-side foundation for the store. It is not production-ready until deployed with a managed PostgreSQL database and all required secrets.

## Required environment variables
- DATABASE_URL: PostgreSQL connection string
- SESSION_SECRET: long random secret (32+ bytes)
- ADMIN_EMAIL: dedicated administrator login email
- ADMIN_PASSWORD_HASH: bcrypt hash generated with `npm run hash-password -- 'your-long-password'`
- RP_ID: exact WebAuthn relying-party domain (for the current GitHub Pages site: `mhdyn120.github.io`)
- ORIGIN: exact browser origin (for the current site: `https://mhdyn120.github.io`)
- PORT: supplied by the hosting provider

Never commit passwords, tokens, database URLs, private keys, or session secrets.

## Endpoints
- `GET /healthz`
- `POST /api/auth/password`
- `POST /api/auth/passkey/register-options`
- `POST /api/auth/passkey/register-verify`
- `POST /api/auth/passkey/options`
- `POST /api/auth/passkey/verify`
- `POST /api/auth/logout`
- `GET/POST /api/admin/products`
- `PUT /api/admin/products/:id`
- `GET /api/admin/orders`
- `PATCH /api/admin/orders/:id/status`

Passkeys use WebAuthn with required user verification. The server stores public credential keys only; biometric templates remain on the user's device.

## Current limitations
- The storefront has not yet been connected to these endpoints.
- Product import, public order creation, payment verification, file delivery, Telegram bot integration, audit logs, CSRF protection, and operational monitoring remain later stages.
- Payment status must never be set to paid without independent provider verification.
- Deploy only after configuring secrets and a durable database.
