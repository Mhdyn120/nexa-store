# NEXA DIGITAL API

## Payment-by-receipt workflow (manual verification)
The API supports creating an order, uploading one bank/TON receipt, and reviewing submissions in the protected admin API. A submitted receipt is **not proof of settled funds**; the administrator must independently confirm the bank credit or on-chain transaction before marking an order paid.

Required payment environment variables:
- `BANK_CARD_NUMBER`: destination card number (digits only)
- `BANK_ACCOUNT_NAME`: account holder display name
- `TON_WALLET_ADDRESS`: destination TON wallet address

Optional customer fields are accepted at order creation. Receipt uploads are limited to 5 MB and JPEG, PNG, WebP or PDF.

## Existing required environment variables
- DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD_HASH, RP_ID, ORIGIN
- PORT supplied by host

## Payment endpoints
- GET /api/payment/methods
- POST /api/orders (JSON: items, total, currency, optional customerEmail/customerTelegram)
- POST /api/orders/:orderNumber/payment-proof (multipart: method=bank|ton, reference, receipt)
- GET /api/admin/payment-submissions
- GET /api/admin/payment-submissions/:id/receipt

Order line items and totals submitted by a public browser are customer-provided values, not trusted accounting records. Reconcile them against the product catalogue and independently verify the transfer before marking paid. Payment provider integration, automatic settlement verification, automated delivery, CSRF hardening for admin cookie sessions, and production monitoring are not included. Do not mark an order paid based only on an uploaded receipt.
