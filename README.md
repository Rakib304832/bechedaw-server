<div align="center">

# 🛍️ Bechedaw Server

### Community Buy & Sell Marketplace API

*A secure, role-based backend for buying and selling pre-owned goods — built for real-world production use.*

<p>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Auth-BetterAuth-6C47FF" alt="BetterAuth" />
  <img src="https://img.shields.io/badge/Payments-Stripe%20%7C%20SSLCommerz-635BFF?logo=stripe&logoColor=white" alt="Payments" />
  <img src="https://img.shields.io/badge/Tests-32%20passing-2ea44f" alt="Tests" />
</p>

<p>
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-api-reference">API Reference</a> •
  <a href="#-environment-variables">Environment</a> •
  <a href="#-google-sign-in-oauth">Google OAuth</a> •
  <a href="#-deployment">Deployment</a>
</p>

</div>

---

## 📚 Table of Contents

- [✨ Highlights](#-highlights)
- [🧭 How It Works](#-how-it-works)
- [🧰 Tech Stack](#-tech-stack)
- [📁 Project Structure](#-project-structure)
- [🚀 Quick Start](#-quick-start)
- [⚙️ Environment Variables](#️-environment-variables)
- [🔐 Demo Accounts](#-demo-accounts)
- [📜 Scripts](#-scripts)
- [🔌 API Reference](#-api-reference)
- [🔑 Google Sign-In (OAuth)](#-google-sign-in-oauth)
- [🧪 Testing & CI](#-testing--ci)
- [🚢 Deployment](#-deployment)
- [🩺 Troubleshooting](#-troubleshooting)
- [📌 Notes](#-notes)

---

## ✨ Highlights

<table>
  <tr>
    <td>🔐 <b>Auth & RBAC</b><br/><sub>BetterAuth + JWT, admin/user/seller roles, banned-user guard</sub></td>
    <td>🛒 <b>Marketplace Flow</b><br/><sub>Listings, moderation, orders, reviews, wishlist</sub></td>
    <td>💳 <b>Payments</b><br/><sub>SSLCommerz verification flow + Stripe support</sub></td>
  </tr>
  <tr>
    <td>📊 <b>Analytics</b><br/><sub>MongoDB aggregation dashboards for admin/seller/user</sub></td>
    <td>🤖 <b>AI Assistant</b><br/><sub>Gemini-powered marketplace Q&A with real listing context</sub></td>
    <td>🧾 <b>Docs & Safety</b><br/><sub>OpenAPI spec, rate limits, validation, consistent API envelope</sub></td>
  </tr>
</table>

### What's included

- ✅ Seller registration + admin approval workflow
- ✅ Listing moderation (`pending → approved/rejected`) and admin featuring
- ✅ Secure payment verification (server-side gateway validation)
- ✅ Buyer/seller/admin order lifecycle with ownership rules
- ✅ Reviews only for delivered & paid orders
- ✅ Buyer-seller messaging + notifications
- ✅ Google social login (OAuth) via BetterAuth
- ✅ 32 automated smoke tests + CI workflow

---

## 🧭 How It Works

```mermaid
flowchart LR
    A[Visitor] -->|Register / Login / Google| B[Auth]
    B --> C{Role}
    C -->|User| D[Browse & Buy]
    C -->|Seller Approved| E[Create Listings]
    C -->|Admin| F[Moderate Platform]

    E --> G[Listing Pending]
    G -->|Admin Approves| H[Public Marketplace]
    D --> H
    H --> I[Place Order]
    I --> J[SSLCommerz / Stripe Payment]
    J -->|Server Verifies| K[Order Paid & Confirmed]
    K --> L[Ship / Deliver]
    L --> M[Review Seller]
```

<details>
<summary><b>Role capabilities (click to expand)</b></summary>

| Role | Capabilities |
|---|---|
| **User (Buyer)** | Browse listings, wishlist, place orders, pay, message seller, review completed orders |
| **Seller** | All buyer capabilities + create/manage listings (after admin approval), manage received orders |
| **Admin** | Approve/reject sellers & listings, manage users/categories, view analytics, refunds/moderation |

</details>

---

## 🧰 Tech Stack

| Layer | Tools |
|---|---|
| Runtime | Node.js, Express 5, TypeScript |
| Database | MongoDB, Mongoose |
| Auth | BetterAuth (MongoDB adapter), JWT (`jose`) |
| Validation | Zod |
| Payments | SSLCommerz, Stripe |
| AI | Google Gemini (`@google/generative-ai`) |
| Security | Helmet, CORS, rate limiting, webhook signature verification |
| Testing/CI | Node test runner, GitHub Actions |

---

## 📁 Project Structure

```text
src/
  app.ts                    # Express app wiring
  server.ts                 # Bootstrap, DB connect, seed, graceful shutdown
  config/                   # env, db, better-auth, seed
  middlewares/              # auth, validation, errors, rate limit, timeout
  modules/
    ai/                     # Gemini marketplace assistant
    analytics/              # admin/seller/user dashboards
    auth/                   # register/login/me
    categories/             # category CRUD
    docs/                   # OpenAPI + docs UI
    health/                 # health checks
    listings/               # marketplace listings
    messaging/              # buyer-seller conversations
    notifications/          # in-app notifications
    orders/                 # order lifecycle
    payments/               # Stripe + SSLCommerz
    reviews/                # ratings & reviews
    sellerApplications/     # seller approval workflow
    users/                  # profile, wishlist, admin user management
  types/
  utils/
docs/
  openapi.json
tests/
  *.test.js
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+ (recommended)
- **MongoDB** connection string (Atlas or local)
- **npm**

### 1) Install

```bash
npm install
```

### 2) Configure environment

```bash
cp .env.example .env
```

Open `.env` and set at least:

```env
DATABASE_URL=your_mongodb_connection_string
```

> 💡 For production, also set strong `BETTER_AUTH_SECRET` and `JWT_SECRET` (16+ chars).

### 3) Run the server

```bash
npm run dev
```

Server starts on `http://localhost:5000` by default.

### 4) Verify it's running

- Health: [`GET /health`](http://localhost:5000/health)
- API docs: [`GET /api/v1/docs`](http://localhost:5000/api/v1/docs)
- OpenAPI JSON: [`GET /api/v1/openapi.json`](http://localhost:5000/api/v1/openapi.json)

<details>
<summary><b>Optional: seed demo data</b></summary>

```bash
npm run seed:demo
```

Seeds demo admin/buyer/seller, categories, and sample approved listings (idempotent).

</details>

---

## ⚙️ Environment Variables

Copy `.env.example` to `.env` and fill in real values (**never commit `.env`**).

<details open>
<summary><b>Core variables</b></summary>

| Variable | Required | Default / Notes |
|---|:---:|---|
| `PORT` | No | `5000` |
| `NODE_ENV` | No | `development` (`development` \| `test` \| `production`) |
| `CLIENT_URL` | No | `http://localhost:3000` (CORS + trusted origin) |
| `BETTER_AUTH_URL` | No | Defaults to `http://localhost:PORT` (public server URL for callbacks) |
| `DATABASE_URL` | **Yes** | MongoDB connection string |
| `BETTER_AUTH_SECRET` | Prod | Required in production; dev fallback with warning (>= 16 chars) |
| `JWT_SECRET` | Prod | Required in production; dev fallback with warning (>= 16 chars) |

</details>

<details>
<summary><b>Demo / Seed</b></summary>

| Variable | Required | Default / Notes |
|---|:---:|---|
| `DEMO_ADMIN_EMAIL` | No | `admin@bechedaw.demo` |
| `DEMO_ADMIN_PASSWORD` | No | `Demo123` |

</details>

<details>
<summary><b>Payments</b></summary>

| Variable | Required | Default / Notes |
|---|:---:|---|
| `STRIPE_SECRET_KEY` | No | Enables Stripe PaymentIntent initiation |
| `STRIPE_WEBHOOK_SECRET` | No | Verifies Stripe webhook signatures |
| `SSLCOMMERZ_MODE` | No | `sandbox` or `live` (defaults by `NODE_ENV`) |
| `SSLCOMMERZ_STORE_ID` | No | Required with store password for SSLCommerz |
| `SSLCOMMERZ_STORE_PASS` | No | Required with store ID for SSLCommerz |

</details>

<details>
<summary><b>AI & Google OAuth</b></summary>

| Variable | Required | Default / Notes |
|---|:---:|---|
| `GEMINI_API_KEY` | No | Enables `POST /api/v1/ai/ask` |
| `GOOGLE_CLIENT_ID` | No | Enables Google sign-in when paired with secret |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret |

</details>

> ℹ️ Payment and AI endpoints return `503` when their keys are not configured.

---

## 🔐 Demo Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@bechedaw.demo` | `Demo123` |
| **Buyer** (after `seed:demo`) | `buyer@bechedaw.demo` | `Demo123` |
| **Seller** (after `seed:demo`) | `seller@bechedaw.demo` | `Demo123` |

> You can override demo credentials with `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`.

---

## 📜 Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start dev server (tsx watch) |
| `npm run typecheck` | TypeScript type check |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run compiled server |
| `npm run seed:demo` | Seed demo users/categories/listings (idempotent) |
| `npm test` | Build + run smoke tests (`tests/*.test.js`) |

---

## 🔌 API Reference

**Base URL:** `/api/v1`  
**Auth header:** `Authorization: Bearer <JWT>`  
**Response envelope:** `{ "success": boolean, "message": string, "data": ... }`

> 📖 Full interactive docs: `GET /api/v1/docs` &nbsp;|&nbsp; OpenAPI spec: `GET /api/v1/openapi.json`

<details>
<summary><b>Health</b></summary>

- `GET /health` - API + DB status
- `GET /api/v1/health` - API + DB status

</details>

<details>
<summary><b>Auth</b></summary>

- `POST /api/v1/auth/register` - Register (`intent: "buy" | "sell"`)
- `POST /api/v1/auth/login` - Login (returns JWT + user)
- `GET /api/v1/auth/me` - Current authenticated user (Bearer token)
- `POST /api/v1/auth/sign-in/social` (`{ "provider": "google", "callbackURL": "..." }`) - Start Google OAuth (BetterAuth)

</details>

<details>
<summary><b>Users</b></summary>

- `GET /api/v1/users/me/profile` - My profile
- `PATCH /api/v1/users/me/profile` - Update profile
- `GET /api/v1/users/me/wishlist` - My wishlist
- `POST /api/v1/users/me/wishlist` - Add to wishlist
- `DELETE /api/v1/users/me/wishlist/:listingId` - Remove from wishlist
- `GET /api/v1/users` - Admin: list/search users
- `GET /api/v1/users/:id` - Admin: user detail
- `PATCH /api/v1/users/:id/ban` - Admin: ban/unban
- `PATCH /api/v1/users/:id/promote-seller` - Admin: promote to approved seller

</details>

<details>
<summary><b>Categories</b></summary>

- `GET /api/v1/categories` - Public list (`isActive` filter supported)
- `POST /api/v1/categories` - Admin create
- `PATCH /api/v1/categories/:id` - Admin update
- `DELETE /api/v1/categories/:id` - Admin delete

</details>

<details>
<summary><b>Listings</b></summary>

- `GET /api/v1/listings` - Public browse (search/filter/sort/pagination)
- `GET /api/v1/listings/:id` - Listing details (optional auth)
- `GET /api/v1/listings/mine` - Seller: my listings
- `GET /api/v1/listings/admin/all` - Admin: all listings
- `POST /api/v1/listings` - Seller: create listing
- `PATCH /api/v1/listings/:id` - Owner: update listing
- `DELETE /api/v1/listings/:id` - Owner/Admin: delete listing
- `PATCH /api/v1/listings/:id/approve` - Admin approve
- `PATCH /api/v1/listings/:id/reject` - Admin reject
- `PATCH /api/v1/listings/:id/feature` - Admin feature/unfeature (`{ "isFeatured": true|false }`)

</details>

<details>
<summary><b>Orders</b></summary>

- `POST /api/v1/orders` - Create order
- `GET /api/v1/orders/mine` - My orders (buyer)
- `GET /api/v1/orders/seller` - Seller received orders
- `GET /api/v1/orders/admin/all` - Admin all orders
- `GET /api/v1/orders/:id` - Order detail (buyer/seller/admin)
- `PATCH /api/v1/orders/:id/status` - Update status (`cancelled` | `shipped` | `delivered`)

</details>

<details>
<summary><b>Payments</b></summary>

- `POST /api/v1/payments/sslcommerz/initiate` - Initiate SSLCommerz payment
- `POST /api/v1/payments/sslcommerz/success|fail|cancel` - Gateway callbacks (server-verified, 303 redirect)
- `POST /api/v1/payments/sslcommerz/ipn` - SSLCommerz IPN
- `POST /api/v1/payments/stripe/initiate` - Initiate Stripe payment
- `POST /api/v1/payments/stripe/webhook` - Stripe webhook (raw body + signature)
- `GET /api/v1/payments/mine` - My payments
- `GET /api/v1/payments/seller` - Seller payments
- `GET /api/v1/payments/admin/all` - Admin payments
- `GET /api/v1/payments/:id` - Payment detail
- `POST /api/v1/payments/:id/refund` - Admin refund

</details>

<details>
<summary><b>Reviews</b></summary>

- `POST /api/v1/reviews` - Create review (delivered & paid order only)
- `GET /api/v1/reviews/recent?limit=6` - Public recent reviews
- `GET /api/v1/reviews/mine` - My reviews
- `GET /api/v1/reviews/seller/:sellerId` - Seller reviews + summary
- `GET /api/v1/reviews/listing/:listingId` - Listing reviews + summary
- `GET /api/v1/reviews/admin/all` - Admin reviews
- `DELETE /api/v1/reviews/admin/:id` - Admin delete review
- `GET /api/v1/reviews/:id` - Review detail

</details>

<details>
<summary><b>Seller Applications</b></summary>

- `POST /api/v1/seller-applications` - Apply/resubmit as seller
- `GET /api/v1/seller-applications/mine` - My latest application
- `GET /api/v1/seller-applications` - Admin list
- `PATCH /api/v1/seller-applications/:id/approve` - Admin approve
- `PATCH /api/v1/seller-applications/:id/reject` - Admin reject

</details>

<details>
<summary><b>Messaging & Notifications</b></summary>

- `POST /api/v1/conversations` - Start/reuse conversation
- `GET /api/v1/conversations` - My conversations
- `GET /api/v1/conversations/:id/messages` - Conversation messages
- `POST /api/v1/conversations/:id/messages` - Send message
- `PATCH /api/v1/conversations/:id/read` - Mark conversation read
- `GET /api/v1/notifications` - My notifications
- `PATCH /api/v1/notifications/read-all` - Mark all read
- `PATCH /api/v1/notifications/:id/read` - Mark one read

</details>

<details>
<summary><b>Analytics & AI</b></summary>

- `GET /api/v1/analytics/admin/overview` - Admin dashboard metrics
- `GET /api/v1/analytics/seller/overview` - Seller dashboard metrics
- `GET /api/v1/analytics/user/overview` - Buyer dashboard metrics
- `POST /api/v1/ai/ask` - AI marketplace assistant (`{ "question": "..." }`)

</details>

---

## 🔑 Google Sign-In (OAuth)

Google login is powered by **BetterAuth** (`/api/v1/auth/*`).

### Frontend usage (recommended: BetterAuth client)

```ts
import { createAuthClient } from "better-auth/client";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL, // e.g. http://localhost:5000
  basePath: "/api/v1/auth",
});

// Trigger Google sign-in
await authClient.signIn.social({
  provider: "google",
  callbackURL: "http://localhost:3000/dashboard",
});
```

<details>
<summary><b>No-SDK option (POST + redirect)</b></summary>

```js
const res = await fetch("http://localhost:5000/api/v1/auth/sign-in/social", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    provider: "google",
    callbackURL: "http://localhost:3000/dashboard",
  }),
});
const { url } = await res.json();
window.location.href = url; // accounts.google.com authorize URL
```

</details>

### Google Cloud Console settings

Add these **Authorized redirect URIs** (must match server `BETTER_AUTH_URL` + base path):

```text
https://bechedaw-server-chi.vercel.app/api/v1/auth/callback/google
http://localhost:5000/api/v1/auth/callback/google
```

> ✅ In production `BETTER_AUTH_URL=https://bechedaw-server-chi.vercel.app` and `CLIENT_URL=https://bechedaw-clint.vercel.app`.

---

## 🧪 Testing & CI

```bash
npm run typecheck
npm run build
npm test
```

- Test suite: Node.js built-in test runner (`tests/*.test.js`)
- Current status: **32/32 passing**
- CI: `.github/workflows/ci.yml` runs typecheck, build, and tests on Node 20/22 for pushes/PRs to `main`

---

## 🚢 Deployment

1. Provision MongoDB and set `DATABASE_URL`.
2. Set production env values:
   - `NODE_ENV=production`
   - strong `BETTER_AUTH_SECRET` and `JWT_SECRET`
   - `CLIENT_URL` = deployed frontend origin
   - `BETTER_AUTH_URL` = deployed API public URL
3. Configure payment/AI/Google env vars as needed.
4. Build and run:

```bash
npm ci && npm run build && npm start
```

5. Register Stripe webhook: `<public-api-url>/api/v1/payments/stripe/webhook`
6. Verify health: `<public-api-url>/health`

> **Live API URL:** https://bechedaw-server-chi.vercel.app  
> **Live API Docs:** https://bechedaw-server-chi.vercel.app/api/v1/docs  
> **Client URL:** https://bechedaw-clint.vercel.app

Vercel serverless entry points are configured in `vercel.json` and `api/index.ts` (`@vercel/node`). ESM-only packages (`better-auth`, `jose`) are loaded through `src/utils/dynamicImport.ts` so the CommonJS build runs on Vercel's Node runtime.

---

## 🩺 Troubleshooting

<details>
<summary><b>SSLCommerz: "Store Password credential mismatch / Store is De-active"</b></summary>

- Use credentials from the **same** SSLCommerz panel mode as `SSLCOMMERZ_MODE` (`sandbox` vs `live`).
- Remove quotes/spaces from `.env` values (server also trims them).
- Confirm store is active and approved for the payment methods.
- Restart server after `.env` changes.
- Set `BETTER_AUTH_URL` to the public HTTPS API URL for deployed callbacks.

</details>

<details>
<summary><b>Google login redirects fail</b></summary>

- Confirm Google Console redirect URI exactly matches:
  `http://localhost:5000/api/v1/auth/callback/google` (or your deployed server URL)
- Confirm `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set in server env.
- Confirm `CLIENT_URL` and `BETTER_AUTH_URL` are correct.
- Frontend must send requests with credentials when using cookie-based auth.

</details>

<details>
<summary><b>CORS / Auth issues in production</b></summary>

- Set `CLIENT_URL` to the exact frontend origin (no wildcard).
- Use HTTPS in production and set `BETTER_AUTH_URL` to the public API origin.
- Ensure frontend uses `credentials: true` / `credentials: "include"`.

</details>

---

## 📌 Notes

- API uses a consistent JSON envelope: `{ success, message, data }` (errors include `error` when relevant).
- `.env` is gitignored — never commit secrets.
- Rate limiting is enabled for sensitive endpoints (auth/AI).
- `GET /api/v1/docs` serves the built-in API explorer.

<div align="center">

**Built with care for the Bechedaw marketplace.**

</div>
