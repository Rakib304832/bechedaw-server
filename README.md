# Bechedaw Server

Backend API for **Bechedaw.com** — a marketplace platform for buyers, sellers, and admins.

## Tech Stack
- Node.js + Express.js
- TypeScript
- MongoDB + Mongoose
- BetterAuth (JWT/session auth)
- Zod validation
- Stripe / SSLCommerz (payments)
- Google Gemini API (AI shopping assistant)

## Project Structure (modular)
```text
src/
  app.ts
  server.ts
  config/
  middlewares/
  utils/
  modules/
    auth/
    users/
    sellerApplications/
    categories/
    listings/
    orders/
    payments/
    reviews/
    analytics/
    ai/
```

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy env template:
   ```bash
   copy .env.example .env
   ```
3. Fill in `.env` values.
4. Run development server:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` - start dev server (tsx watch)
- `npm run build` - compile TypeScript to `dist/`
- `npm run start` - run compiled server
- `npm run typecheck` - TypeScript type check

## Environment Variables
See `.env.example` for required values:
- `PORT`, `NODE_ENV`, `CLIENT_URL`
- `DATABASE_URL`
- `BETTER_AUTH_SECRET`, `JWT_SECRET`
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASS`
- `GEMINI_API_KEY`

## Health Check
- `GET /health` -> API status

## API Base
- `/api/v1`

### Auth (`/api/v1/auth`)
- `POST /register` — body: `{ name, email, password, intent: "buy" | "sell", businessName?, businessDescription?, phone? }`
  - `buy` -> `role: "user"`, `sellerStatus: "none"`
  - `sell` -> `role: "seller"`, `sellerStatus: "pending"`
- `POST /login` — body: `{ email, password }`, returns `{ user, token }` and sets session cookie
- `GET /me` — requires `Authorization: Bearer <token>`
- BetterAuth endpoints mounted at `/api/v1/auth/*` (e.g. `/token`, `/get-session`, `/jwks`)

### Demo Admin
Seeded automatically on startup: `admin@bechedaw.demo` / `demo123` (override via `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`).

## Status
- Part 1: project foundation/scaffold complete.
- Part 2: env validation, MongoDB connection, BetterAuth config complete.
- Part 3: app shell, response/error utils, Zod validation, global error handling complete.
- Part 4: Mongoose models & indexes for 8 collections (`users`, `categories`, `listings`, `orders`, `payments`, `reviews`, `sellerApplications`, `sessions`) complete.
- Part 5: Auth module (register with Buy/Sell intent, login with BetterAuth JWT, `/me`, RBAC middleware, demo admin seed) complete.
