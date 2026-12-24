# Dastaket Frontend

رابط کاربری موبایل‌محور و راست‌به‌چپ «دستکت» برای مدیریت فروشگاه، موجودی، فروش‌ها و درخواست مشتریان.

## Live demo

- Frontend: <https://inventory-saas-frontend-evln.onrender.com>
- Backend API: <https://inventory-saas-api-k6wp.onrender.com>
- API documentation: <https://inventory-saas-api-k6wp.onrender.com/api/v1/docs/>

Set `VITE_DEMO_MODE_ENABLED=true` for the portfolio deployment. The login page
then shows **ورود به نسخهٔ نمایشی**, which opens the shared writable demo store
without asking for credentials. A visible in-app notice explains that visitor
changes remain until the backend resets the synthetic tenant.

## Development

```bash
npm install
npm run dev
```

## Quality checks

```bash
npm test
npm run lint
npm run build
```

## Production deployment

Render builds this repository as a Vite Static Site from `main` after the
required GitHub checks pass. The build command is `npm ci && npm run build` and
the publish directory is `dist`. Set `VITE_API_BASE_URL` to the Render API
including `/api/v1`, add the Sentry DSN when monitoring is enabled, and keep
`VITE_PASSWORD_RESET_ENABLED=true` when the production SMS provider is configured.
Set it explicitly to `false` only when password recovery must be hidden. A Render rewrite
from `/*` to `/index.html` preserves direct navigation to React Router paths.

## Current status

- React, TypeScript and Vite foundation
- RTL responsive application shell
- Home, products, sales, requests and more pages
- JWT authentication, registration and store onboarding
- Two-step SMS password reset with privacy-safe responses and rate-limit handling
- Automatic access-token refresh using session storage
- Django API integration through TanStack Query
- Product and variant creation
- Draft sale, line items and checkout flow
- Searchable, server-paginated product and customer pickers in sale creation
- Partial and full credit checkout and retry-safe repayment recording
- Server-ranked debtor list and open invoices by customer for users with `view_sales`
- Store-wide open debt totals, debtor count, and open invoice count in Reports
- Debtor details under More and from the sales list
- Purchase and sale price editing by product variant through `manage_catalog`; existing invoice snapshots are unchanged
- Customer-linked wanted-product requests with per-request history
- Customer, inventory, category and member management
- Customer details and paginated completed purchases (requires `view_sales` for purchase history)
- Manager-configurable sale-completion notification email
- SMS settings, targeted customer campaigns and delivery history for managers
  and employees granted `manage_sms`
- Sale completion timestamps in sale details
- Capability-aware navigation and route protection
- Shared navigation, filters, cards and status components
- Phone-bound employee invitation creation, copy, revoke and resend workflows
- Public invitation registration and existing-account acceptance
- Safe internal login return paths for invitation acceptance
- Financial and inventory analytics reports
- Vitest coverage for API contracts, invitation states, redirects and shared UI
- One-click public demo login and shared-account status banner

During development, Vite proxies `/api` requests to Django at
`http://127.0.0.1:8000`. Set `VITE_API_BASE_URL` when a custom API URL is
needed; `.env.example` documents the complete frontend configuration contract.
