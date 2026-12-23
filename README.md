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
    health/
    listings/
    orders/
    payments/
    reviews/
    sellerApplications/
    users/
  types/
  utils/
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

## Environment

See `.env.example`. Required: `DATABASE_URL`. Auth secrets (`BETTER_AUTH_SECRET`, `JWT_SECRET`) are required in production; dev-only fallbacks are used with a warning when missing.

Payment env (Part 9): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASS`.

AI env (Part 11): `GEMINI_API_KEY`.

## Demo Admin (seeded on startup)

- Email: `admin@bechedaw.demo`
- Password: `demo123`
- Override with `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`

## API (implemented)

Base: `/api/v1`

### Health (Part 13)
- `GET /health` and `GET /api/v1/health` - API + MongoDB connection status

### Auth (Part 5/13)
- `POST /auth/register` - `{ name, email, password, intent: "buy"|"sell", businessName?, businessDescription? }`
  - `buy` -> `role=user`, `sellerStatus=none`
  - `sell` -> `role=seller`, `sellerStatus=pending`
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
- `GET /users/:id` - admin user detail
- `PATCH /users/:id/ban` - admin ban/unban (`{ isBanned: boolean }`, cannot ban admin/self)

### Categories (Part 6)
- `GET /categories` - public (supports `isActive` filter)
- `POST /categories` - admin
- `PATCH /categories/:id` - admin
- `DELETE /categories/:id` - admin

### Listings (Part 6/7)
- `GET /listings` - public browse with search/filter/sort/pagination
  - query: `search, categoryId, sellerId, minPrice, maxPrice, condition, location, isFeatured, sort=newest|oldest|price_asc|price_desc|popular, page, limit`
- `GET /listings/:id` - public (increments views for public listings)
- `GET /listings/mine` - approved seller (own listings)
- `POST /listings` - approved seller (creates pending listing)
- `PATCH /listings/:id` - owner/admin (owner edits reset to pending)
- `DELETE /listings/:id` - owner/admin
- `GET /listings/admin/pending` - admin moderation queue
- `PATCH /listings/:id/approve` - admin
- `PATCH /listings/:id/reject` - admin
- `PATCH /listings/:id/feature` - admin `{ isFeatured: boolean }`

### Seller Applications (Part 7)
- `POST /seller-applications` - authenticated user applies/resubmits as seller
- `GET /seller-applications/mine` - own latest application
- `GET /seller-applications` - admin list (filter by status)
- `PATCH /seller-applications/:id/approve` - admin (sets user sellerStatus=approved)
- `PATCH /seller-applications/:id/reject` - admin

### Orders (Part 8)
- `POST /orders` - authenticated buyer creates order for an approved/active listing
- `GET /orders/mine` - buyer's orders (filter/sort/pagination)
- `GET /orders/seller` - approved seller's received orders
- `GET /orders/admin/all` - admin all orders
- `GET /orders/:id` - buyer/seller/admin (owner-guarded)
- `PATCH /orders/:id/status` - seller/admin status transition
  - seller allowed: `pending->confirmed|cancelled`, `confirmed->shipped|cancelled`, `shipped->delivered`
  - admin can set any valid status; cancelled/refunded releases listing back to active

### Payments (Part 9)
- `POST /payments/stripe/initiate` - auth buyer, creates PaymentIntent + pending payment record
- `POST /payments/stripe/webhook` - Stripe webhook (raw body, signature verified); marks payment/order paid/failed
- `POST /payments/sslcommerz/initiate` - auth buyer, creates pending SSLCommerz payment record
- `POST /payments/sslcommerz/ipn` - SSLCommerz IPN callback; validates store id and updates payment/order
- `GET /payments/mine` - buyer payment history
- `GET /payments/admin/all` - admin payments
- `GET /payments/:id` - buyer/seller/admin (owner-guarded)

### Reviews (Part 10)
- `POST /reviews` - auth buyer; only for own **delivered** order; **one review per order** (enforced by service + unique index)
- `GET /reviews/mine` - auth buyer review history
- `GET /reviews/seller/:sellerId` - public seller reviews + rating summary
- `GET /reviews/listing/:listingId` - public listing reviews + rating summary
- `GET /reviews/:id` - public review detail

### AI Assistant (Part 11/13)
- `POST /ai/ask` - `{ question }` returns Gemini-generated marketplace answer with lightweight catalog context (categories + recent public listings). Returns `503` when `GEMINI_API_KEY` is not configured; rate-limited (20/min/IP).

### Analytics (Part 11)
- `GET /analytics/admin/overview` - admin dashboard metrics (MongoDB aggregation): users/listings/orders by status, revenue, top sellers, recent orders
- `GET /analytics/seller/overview` - approved seller metrics: own listings/orders/revenue/review rating summary

## Notes

- API uses a consistent JSON envelope: `{ success, message, data }` (errors: `{ success: false, message, error? }`).
- `GET /api/v1/auth/me`, order/payment protected routes return `401` JSON when token is missing/invalid.
- Security: `helmet`, CORS restricted to `CLIENT_URL`, disabled `x-powered-by`, in-memory rate limiting, Stripe webhook signature verification.
- `.env` is gitignored; never commit secrets.
