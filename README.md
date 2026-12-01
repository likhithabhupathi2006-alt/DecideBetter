# DecideBetter

A decision journal that turns "what should I do?" into a record you can learn from. Users score their options against weighted criteria, record what they chose and why, review the outcome later, and watch their consistency, decision style and milestones grow over months. They can share a signed, tamper-evident report of those habits.

**Users:** students and professionals making recurring decisions (careers, courses, purchases), and an **admin** who monitors platform health through aggregated analytics.

## Team

| Member | Contributions |
| --- | --- |
| _Name 1_ | _e.g. auth, roles, admin dashboard, deployment_ |
| _Name 2_ | _e.g. decisions API, analytics, caching, tests_ |

## Live links and demo accounts

| | |
| --- | --- |
| Frontend | _https://your-app.vercel.app_ |
| Backend | _https://your-api.onrender.com/api/health_ |
| Admin demo | _admin@example.com / (password)_ |
| User demo | _user@example.com / (password)_ |

## Tech stack

React 18, Vite, React Router, Context API, Recharts · Node.js, Express · MongoDB Atlas, Mongoose · JWT in httpOnly cookies, bcrypt · Zod, Helmet, CORS, express-rate-limit · Nodemailer, node-cron, Redis (ioredis), Jest, Supertest, Morgan

## Core requirements

| Requirement | Where |
| --- | --- |
| SPA with protected routes, Context API | `client/src/App.jsx`, `context/AuthContext.jsx` (user routes and an admin-only route) |
| Forms, loading, empty and error states | every page; responsive CSS with a mobile breakpoint |
| REST API, routes/controllers/models/middleware/config | `server/` |
| Server-side validation (Zod) | `server/validation/schemas.js`, `middleware/validate.js` |
| Centralised error handler | `server/app.js` |
| 3+ related collections | `User`, `Decision` (refs User; embeds options, criteria, ratings), `Report` (refs User) |
| Full CRUD | decisions (create, read, update, delete), reports, users (admin) |
| Pagination, search, filtering (server-side) | `GET /api/decisions?page&limit&q&status&category&sort`, `GET /api/admin/users` |
| bcrypt + JWT in httpOnly cookie | `controllers/authController.js` |
| Role-based access (`user`, `admin`) | `middleware/roles.js`, `routes/adminRoutes.js`, `AdminOnly` route |
| Helmet, CORS, env secrets | `server/app.js`, `.env.example`, `.gitignore` |

## Advanced features

### 1. Caching (Redis with in-memory fallback)
- **What:** the analytics endpoint and the admin stats are cached; responses carry an `X-Cache: HIT|MISS` header and the admin dashboard shows hit rate, hits, misses, keys and invalidations.
- **Why:** analytics scans every decision a user has and the ticker asks for it on every page change. Caching removes that repeated work.
- **How:** `server/utils/cache.js` is a read-through cache (`wrap(key, ttl, fn)`). Redis is used when `REDIS_URL` is set (Upstash or Redis Cloud), otherwise an in-memory store. Keys are `analytics:<userId>:<tz>`. Every write calls `invalidateUser()` through `afterWrite()`, so users never see stale numbers.
- **Demo:** open Analytics twice and watch `X-Cache` in the network tab go MISS then HIT, then edit a decision and see MISS again.

### 2. Scheduled tasks (node-cron)
- **What:** a daily 08:00 job emails each verified user a digest of decisions whose review date has arrived (at most once per 3 days per decision); a 03:00 job deletes expired verification and reset tokens.
- **Why:** reflection is the point of the app, and people forget. Reminders bring them back.
- **How:** `server/jobs/` (`reminders.js` holds the logic, `index.js` the schedules, timezone from `CRON_TZ`).
- **Demo:** the admin dashboard has a **Run reminder job now** button. Free hosting can sleep, so scheduled runs need an always-on host; the button makes the job demonstrable anyway.

### 3. Email notifications (Nodemailer)
- Verification email (24 h token), password reset (1 h token), review reminders. Tokens are random, stored only as SHA-256 hashes, single use. Without SMTP settings the email is printed to the server console for local development. A reset invalidates older sessions.

### 4. Rate limiting (express-rate-limit)
- Login, register, verify and reset endpoints allow 30 requests per 15 minutes per IP, then return **429** with a clear message. Prevents password guessing and email abuse.

### 5. Data visualisation dashboard (aggregation pipelines + Recharts)
- **What:** `/admin` charts signups and decisions per month, category mix, the draft-decided-reviewed funnel and most used criteria.
- **How:** `adminController.stats` runs `$group`, `$unwind`, `$dateToString`, `$trim`/`$toLower` pipelines in MongoDB. Admins see totals only, never decision content. The page is lazy-loaded so regular users never download Recharts.

### 6. Automated testing (Jest + Supertest)
- 54 tests, about 88% statement coverage on the backend (`npm test` prints the report). Unit tests cover scoring, analytics, validation, cache and middleware; integration tests run the real API against MongoDB (registration, cookies, ownership isolation, pagination, caching, admin RBAC, signed reports with tamper detection, cron jobs).

Also: structured request logging with Morgan, and a signed, shareable report (HMAC-SHA256 over the snapshot; the signature is re-checked on every view).

## Architecture

```mermaid
flowchart LR
  B[Browser: React SPA] -- "HTTPS, httpOnly cookie" --> V[Vercel static + /api rewrite]
  V --> A[Express API on Render]
  A --> M[(MongoDB Atlas)]
  A -. optional .-> R[(Redis / in-memory cache)]
  A --> S[SMTP provider: Nodemailer]
  C[node-cron jobs] --> A
  A --> C
```

## Database design

```mermaid
erDiagram
  USER ||--o{ DECISION : owns
  USER ||--o{ REPORT : publishes
  USER {
    string name
    string email UK
    string passwordHash
    string role "user | admin"
    bool emailVerified
    map activity "day -> action count"
  }
  DECISION {
    string title
    string category
    string status "draft | decided | reviewed"
    array options "name, pros, cons, ratings[]"
    array criteria "name, weight"
    objectId selectedOptionId
    date reviewOn
    object outcome "rating, actualOutcome, lessonsLearned"
    bool isDemo
  }
  REPORT {
    string token UK
    object snapshot "aggregate stats only"
    string signature "HMAC-SHA256"
    int views
  }
```

## API

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/auth/register`, `/login`, `/logout` | public / cookie |
| GET | `/api/auth/me` | user |
| POST | `/api/auth/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password` | public / user |
| GET, POST | `/api/decisions` (paginated, searchable) | user |
| GET | `/api/decisions/due` | user |
| GET, PATCH, DELETE | `/api/decisions/:id` | owner |
| PATCH | `/api/decisions/:id/choose`, `/review` | owner |
| POST, DELETE | `/api/decisions/demo` (sample journal) | user |
| GET | `/api/analytics` (cached) | user |
| GET, POST, DELETE | `/api/reports`, `/api/reports/:id` | verified user |
| GET | `/api/reports/public/:token` | public |
| GET | `/api/admin/stats` (cached), `/users`, `/cache` | admin |
| DELETE | `/api/admin/users/:id` | admin |
| POST | `/api/admin/jobs/reminders` | admin |

## Security

bcrypt password hashing · JWT in an httpOnly, Secure, SameSite cookie (no tokens in localStorage) · custom-header CSRF guard on writes · Helmet · CORS allow-list with credentials · Zod validation and field whitelisting · ownership checks on every decision query · rate limiting · hashed single-use email tokens · reset signs out older sessions · secrets only in environment variables.

## Run locally

Needs Node 18+ and MongoDB (local or Atlas).

```bash
cd server
cp .env.example .env        # set MONGO_URI and JWT_SECRET
npm install
npm run seed:admin          # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                 # http://localhost:5000

cd client
npm install
npm run dev                 # http://localhost:5173
```

Emails print in the server console until you add SMTP settings (see `.env.example`; Gmail needs an app password).

**Tests:** `cd server && npm test`. Integration tests start an in-memory MongoDB (downloaded on first run), or set `TEST_MONGO_URI=mongodb://127.0.0.1:27017` to use your own.

## Deploy

1. **MongoDB Atlas:** create a free cluster, a database user, and allow network access.
2. **Render (API):** root `server`, build `npm install`, start `npm start`. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), SMTP variables, and optionally `REDIS_URL`. Run `npm run seed:admin` once from the Render shell.
3. **Vercel (client):** root `client`, framework Vite. In `client/vercel.json` replace `YOUR-API.onrender.com` with your Render host. The rewrite proxies `/api` so the cookie is first-party, which also works in browsers that block third-party cookies. Leave `VITE_API_URL` unset.

## Docs

Presentation slides: `docs/` (add the PDF before submission).
