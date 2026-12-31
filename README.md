# NEXA DIGITAL

**SMART DIGITAL PRODUCTS**

Live storefront: https://mhdyn120.github.io/nexa-store/

## Store contents

- 502 catalog entries: 2 existing digital-file offers and 500 niche-specific made-to-order offers.
- Persian RTL / English storefront.
- Search, category filters, product detail modals and shopping cart.
- Mixed-currency carts are blocked to prevent incorrect totals.
- Product cards distinguish made-to-order services from existing files.
- Order requests are sent manually through WhatsApp; payment is not verified automatically.

## Fulfilment status

The 500-item catalog consists of made-to-order offers. The final deliverable format and scope must be agreed with the buyer before payment. These offers are not instant-download files.

The two original products have source documents prepared separately. They are delivered by support after the order is confirmed; automated file delivery is not configured.

## Payment status

The storefront currently displays manual payment instructions. It does not have a payment gateway, server-side transaction verification, or automated order fulfilment. Do not mark an order as paid until a person verifies the transfer.

## Management

The current page does not provide secure shared administration. Product data is seeded in the storefront and browser-local edits are not a shared database.

## Deployment

GitHub Actions deploys the root directory to GitHub Pages on every push to `main`. The workflow runs a JavaScript syntax check before deployment.
