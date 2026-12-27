# Bechedaw Server

Bechedaw.com backend API (marketplace platform) built with **Node.js, Express.js, TypeScript, MongoDB/Mongoose**.

## Current Status

- [x] **Part 1** - Project initialization and base setup
- [x] **Part 2** - Environment config, DB connection, app bootstrap
- [x] **Part 3** - Error handling, API response helpers, validation middleware
- [x] **Part 4** - Mongoose models and collection indexes (8 collections)
- [x] **Part 5** - BetterAuth (MongoDB adapter + JWT), register/login/me, RBAC, demo admin seed
- [x] **Part 6** - Categories + listings CRUD with server-side search/filter/sort/pagination
- [x] **Part 7** - Seller applications + admin moderation (seller approval, listing moderation queue)
- [x] **Part 8** - Orders lifecycle (create, buyer/seller/admin views, status transitions, shipping address)
- [x] **Part 9** - Payments (Stripe PaymentIntent + webhook, SSLCommerz initiation + IPN verification flow)
- [x] **Part 10** - Reviews (delivered-order one-review rule, seller/listing ratings summary)
- [x] **Part 11** - Analytics (MongoDB aggregation) + Gemini AI marketplace assistant
- [x] **Part 12** - User profile + wishlist + admin user management (ban/unban)
- [x] **Part 13** - Final hardening (rate limiting, DB-aware health, graceful shutdown, docs)
- [x] **Part 14** - Buyer-seller messaging (conversations/messages/read receipts) + notifications
- [x] **Part 15** - OpenAPI 3.0 docs, demo data seeder, automated smoke tests & GitHub Actions CI

## Stack

- Node.js + Express.js (TypeScript, modular structure)
- MongoDB + Mongoose
- BetterAuth (MongoDB adapter) + JWT bearer verification (`jose`)
- Zod request validation
- Stripe SDK (payments)
- Google Gemini (`@google/generative-ai`)

## Project Structure

```text
src/
  app.ts
  server.ts
  config/
  middlewares/
  modules/
    ai/
    analytics/
    auth/
    categories/
    docs/
    health/
    listings/
    messaging/
    notifications/
    orders/
    payments/
    reviews/
    sellerApplications/
    users/
  types/
  utils/
docs/
  openapi.json
tests/
  smoke.test.js
.github/workflows/ci.yml
```

## Setup

```bash
npm install
cp .env.example .env   # fill real values locally (never commit .env)
npm run dev
```

## Scripts

- `npm run dev` - Start dev server (tsx watch)
- `npm run typecheck` - TypeScript type check
- `npm run build` - Compile to `dist/`
- `npm start` - Run compiled server
- `npm run seed:demo` - Idempotently seed demo admin, buyer, seller, 6 categories and 4 approved listings (requires `DATABASE_URL`)
- `npm test` - Build and run Node.js smoke tests (`tests/smoke.test.js`)
- CI: `.github/workflows/ci.yml` runs typecheck, build and tests on Node 20/22 for pushes and PRs to `main`

## Environment

Copy `.env.example` to `.env` and fill in real values (never commit `.env`). All supported variables:

| Variable | Required | Default / Notes |
| --- | --- | --- |
| `PORT` | No | `5000` |
| `NODE_ENV` | No | `development` (`development` \| `test` \| `production`) |
| `CLIENT_URL` | No | `http://localhost:3000` (CORS + BetterAuth trusted origin) |
| `BETTER_AUTH_URL` | No | Defaults to `http://localhost:PORT` |
| `DATABASE_URL` | **Yes** | MongoDB connection string |
| `BETTER_AUTH_SECRET` | Production only | Dev-only fallback with warning; =16 chars |
| `JWT_SECRET` | Production only | Dev-only fallback with warning; =16 chars |
| `DEMO_ADMIN_EMAIL` | No | `admin@bechedaw.demo` |
| `DEMO_ADMIN_PASSWORD` | No | `Demo123` |
| `STRIPE_SECRET_KEY` | No | Enables Stripe PaymentIntent initiation |
| `STRIPE_WEBHOOK_SECRET` | No | Verifies Stripe webhook signatures |
| `SSLCOMMERZ_MODE` | No | `sandbox` or `live`; defaults to `live` when `NODE_ENV=production`, otherwise `sandbox`. Controls the gateway host independently of `NODE_ENV` |
| `SSLCOMMERZ_STORE_ID` | No | Required with `SSLCOMMERZ_STORE_PASS` for SSLCommerz |
| `SSLCOMMERZ_STORE_PASS` | No | Required with `SSLCOMMERZ_STORE_ID` for SSLCommerz |
| GEMINI_API_KEY | No | Enables `POST /api/v1/ai/ask` |
| GOOGLE_CLIENT_ID | No | Google OAuth client ID (enables Google sign-in when paired with secret) |
| GOOGLE_CLIENT_SECRET | No | Google OAuth client secret |

Payment and AI endpoints return `503` when their keys are not configured.

### SSLCommerz credential troubleshooting

"Store Password credential mismatch" or "Store Credential Error Or Store is De-active" means the Store ID / Store Password pair is not valid for the host selected by `SSLCOMMERZ_MODE`:

1. Copy the exact Store ID and Store Password from the **same** SSLCommerz merchant panel (sandbox vs live) and set `SSLCOMMERZ_MODE` to match.
2. Remove surrounding quotes/trailing spaces from `.env` values. The server trims values and strips accidental wrapping quotes automatically.
3. Confirm the store is active and approved for card/net banking methods in the merchant panel.
4. Restart the server after changing `.env`. The API returns a clear 503 with the active mode/host when credentials are mismatched.
5. For deployed IPN callbacks, set `BETTER_AUTH_URL` to the public HTTPS origin of this API.
6. Failed initiation attempts are recorded with `status: "failed"` and do not block the buyer from retrying.

## Demo Accounts

- Admin (seeded on startup): `admin@bechedaw.demo` / `Demo123`
- Demo buyer, approved seller, categories and listings: `npm run seed:demo`
  - `buyer@bechedaw.demo` and `seller@bechedaw.demo` use `DEMO_ADMIN_PASSWORD`
- Override credentials with `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`

## API Documentation (Part 15)

- `GET /api/v1/docs` - Built-in HTML API explorer with search
- `GET /api/v1/openapi.json` - OpenAPI 3.0.3 specification (`docs/openapi.json`)

Base: `/api/v1`

### Health (Part 13)
- `GET /health` and `GET /api/v1/health` - API + MongoDB connection status

### Auth (Part 5/13)
- `POST /auth/register` - `{ name, email, password, intent: "buy"|"sell", image?, businessName?, businessDescription? }`
  - `buy` -> `role=user`, `sellerStatus=none`
  - `sell` -> `role=seller`, `sellerStatus=pending`
  - Password: minimum 6 characters with at least one uppercase and one lowercase letter
- `POST /auth/login` - `{ email, password }` -> returns JWT + user
- `GET /auth/me` - Bearer JWT required
- Register/login are rate-limited (30 attempts / 15 min / IP).

### Users (Part 12)
- `GET /users/me/profile` - auth profile
- `PATCH /users/me/profile` - update name/phone/shippingAddress/avatar/business info
- `GET /users/me/wishlist` - wishlist listings
- `POST /users/me/wishlist` - `{ listingId }`
- `DELETE /users/me/wishlist/:listingId`
- `GET /users` - admin list/search/filter users
- `GET /users/:id` - admin user detail (with listings/sales stats and recent orders)
- `PATCH /users/:id/ban` - admin ban/unban (`{ isBanned: boolean }`, cannot ban admin/self)
- `PATCH /users/:id/verify` - admin verify an account
- `PATCH /users/:id/promote-seller` - admin promote a user to approved seller

### Categories (Part 6)
- `GET /categories` - public (supports `isActive` filter)
- `POST /categories` - admin
- `PATCH /categories/:id` - admin
- `DELETE /categories/:id` - admin (returns `409` if listings are still attached)

### Listings (Part 6/7)
- `GET /listings` - public browse with search/filter/sort/pagination
  - query: `search, categoryId, sellerId, minPrice, maxPrice, condition, location, isFeatured, sort=newest|oldest|price_asc|price_desc|popular, page, limit`
- `GET /listings/:id` - public (increments views for public listings)
- `GET /listings/mine` - approved seller (own listings)
- `POST /listings` - approved seller (creates pending listing)
- `PATCH /listings/:id` - owner/admin (owner edits reset to pending)
- `DELETE /listings/:id` - owner/admin (soft delete: historical orders/reviews keep the listing data)
- `GET /listings/admin/pending` - admin moderation queue
- `PATCH /listings/:id/approve` - admin
- `PATCH /listings/:id/reject` - admin
- `PATCH /listings/:id/feature` - admin `{ isFeatured: boolean }`

### Seller Applications (Part 7)
- `POST /seller-applications` - authenticated user applies/resubmits as seller
- `GET /seller-applications/mine` - own latest application
- `GET /seller-applications` - admin list (filter by status)
- `PATCH /seller-applications/:id/approve` - admin (sets `role=seller`, `sellerStatus=approved`, records `reviewedBy`/`reviewedAt`)
- `PATCH /seller-applications/:id/reject` - admin (sets `role=user`, `sellerStatus=rejected`)

### Orders (Part 8)
- `POST /orders` - authenticated buyer creates order for an approved/active listing
- `GET /orders/mine` - buyer's orders (filter/sort/pagination)
- `GET /orders/seller` - approved seller's received orders
- `GET /orders/admin/all` - admin all orders (filters: `search` by order id/buyer/seller, `status`, `paymentStatus`, `dateFrom`, `dateTo`)
- `GET /orders/:id` - buyer/seller/admin (owner-guarded)
- `PATCH /orders/:id/status` - seller/admin status transition
  - seller allowed: `pending->confirmed|cancelled`, `confirmed->shipped|cancelled`, `shipped->delivered`
  - admin can set any valid status; cancelled/refunded releases listing back to active

### Payments (Part 9)
- `POST /payments/stripe/initiate` - auth buyer, creates PaymentIntent + pending payment record
- `POST /payments/stripe/webhook` - Stripe webhook (raw body, signature verified); marks payment/order paid/failed
- `POST /payments/sslcommerz/initiate` - auth buyer, creates a real SSLCommerz session and returns `GatewayPageURL`
- `POST /payments/sslcommerz/ipn` - SSLCommerz IPN callback; re-validates `val_id` with the gateway API, checks amount/currency/tran_id, then updates payment/order
- `GET /payments/mine` - buyer payment history
- `GET /payments/seller` - approved seller payment history for received orders
- `GET /payments/admin/all` - admin payments (with buyer/seller info)
- `GET /payments/:id` - buyer/seller/admin (owner-guarded)
- `POST /payments/:id/refund` - admin refund (Stripe API refund, or manual record for SSLCommerz)
- One successful payment per order is enforced in code and by a unique partial index; a second initiation while a payment is pending returns `409`.

### Reviews (Part 10)
- `POST /reviews` - auth buyer; only for own **delivered** order; **one review per order** (enforced by service + unique index)
- `GET /reviews/mine` - auth buyer review history
- `GET /reviews/seller/:sellerId` - public seller reviews + rating summary
- `GET /reviews/listing/:listingId` - public listing reviews + rating summary
- `GET /reviews/admin/all` - admin all reviews (search/rating/seller/listing filters)
- `DELETE /reviews/admin/:id` - admin remove an abusive or fraudulent review
- `GET /reviews/:id` - public review detail

### AI Assistant (Part 11/13)
- `POST /ai/ask` - `{ question }` returns Gemini-generated marketplace answer with lightweight catalog context (categories + recent public listings). Returns `503` when `GEMINI_API_KEY` is not configured; rate-limited (20/min/IP).

### Analytics (Part 11)
- `GET /analytics/admin/overview` - admin dashboard metrics (MongoDB aggregation): users/sellers/listings/orders by status, revenue, top sellers, top categories, seller-application stats, monthly listing/order/application trends, recent orders
- `GET /analytics/seller/overview` - approved seller metrics: own listings/orders/revenue/review rating summary and monthly revenue trend
- `GET /analytics/user/overview` - buyer dashboard overview: total orders, total spent, wishlist count, recent orders and reviews

### Messaging (Part 14)
- `POST /conversations` - start or reuse a buyer-seller conversation for a listing (`{ listingId }`)
- `GET /conversations` - own conversations sorted by last activity, with last message, other party and unread count
- `GET /conversations/:id/messages` - paginated messages in a conversation (participants only, oldest first)
- `POST /conversations/:id/messages` - send message (`{ body }`); notifies the recipient
- `PATCH /conversations/:id/read` - mark received messages in a conversation as read

### Notifications (Part 14)
- `GET /notifications` - own notifications with `unreadCount` (filter `isRead`, paginate)
- `PATCH /notifications/read-all` - mark all own notifications as read
- `PATCH /notifications/:id/read` - mark one notification as read
- Notifications are generated for new messages, orders, order status changes, payment confirmations/failures, listing moderation decisions, seller application decisions and new reviews.

## Deployment

1. Provision MongoDB Atlas and set `DATABASE_URL`.
2. Set `NODE_ENV=production`, strong `BETTER_AUTH_SECRET` / `JWT_SECRET`, `CLIENT_URL` (deployed frontend origin) and `BETTER_AUTH_URL` (public URL of this API, used for SSLCommerz IPN).
3. Add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and SSLCommerz/Gemini credentials.
4. Build and run: `npm ci && npm run build && npm start` (Render, Railway, Fly.io, VPS, etc.).
5. Register the Stripe webhook at `<public-url>/api/v1/payments/stripe/webhook`.
6. Health check: `<public-url>/health`.

> Live URL: add the deployed API URL here once deployed. CORS is restricted to `CLIENT_URL`, so set it to the deployed frontend origin (never `*`).

## Notes

- API uses a consistent JSON envelope: `{ success, message, data }` (errors: `{ success: false, message, error? }`).
- `GET /api/v1/auth/me`, order/payment protected routes return `401` JSON when token is missing/invalid.
- Security: `helmet`, CORS restricted to `CLIENT_URL`, disabled `x-powered-by`, in-memory rate limiting, Stripe webhook signature verification.
- `.env` is gitignored; never commit secrets.





