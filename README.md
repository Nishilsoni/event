# Stubs: Event Ticket Booking System

A full-stack application where users browse upcoming events, book tickets and cancel bookings, and admins manage events and seats.

The build followed [docs/PLAN.md](docs/PLAN.md) phase by phase. Test results are in [docs/test-report.md](docs/test-report.md).

![Events page, desktop](docs/screenshots/desktop-events.png)

## Contents

- [Architecture](#architecture)
- [Run it from a fresh clone](#run-it-from-a-fresh-clone)
- [Demo logins](#demo-logins)
- [Running the tests](#running-the-tests)
- [Environment variables](#environment-variables)
- [API](#api)
- [Design decisions](#design-decisions)
- [Screenshots](#screenshots)
- [My AI Usage](#my-ai-usage)

## Architecture

| Part | Stack |
|---|---|
| `backend/` | Node 24, TypeScript (strict), Express 5, Zod 4, Prisma 7 on PostgreSQL 18, JWT (jose, HS256), bcrypt |
| `frontend/` | React 19, TypeScript, Vite 8, Tailwind 4, React Router 8, TanStack Query 5, React Hook Form |
| Tests | Vitest + Supertest against a real PostgreSQL test database; Vitest + React Testing Library + MSW; Playwright end to end |
| Quality | ESLint (typescript-eslint strict type-checked), Prettier, GitHub Actions (backend, frontend and end-to-end jobs) |

```
backend/src/
  config/        env loading; the API refuses to start with a missing or invalid variable
  middleware/    authenticate, requireAdmin, validate (Zod), errorHandler
  modules/
    auth/        register, login, tokens, admin seed
    events/      routes -> controller -> service -> repository
    bookings/    routes -> controller -> service -> repository
  shared/        AppError types, Clock, Prisma helpers
  app.ts         builds the app from injected dependencies (tests inject a fake clock)
frontend/src/    api/, features/{auth,events,bookings,admin}/, components/, routes/, lib/
e2e/             Playwright booking flow and screenshot capture
```

Controllers handle HTTP only, services hold the business rules, and repositories hold database access. Services receive a `Clock`, so time rules (started events, token expiry) are tested without waiting.

**Concurrency.** Every write checks its conditions in the same SQL statement that changes the row, so simultaneous requests never act on a stale read:

- **Book**: one transaction. It takes the seats only if the event is not deleted, starts after now and has enough seats left, then records the booking at the current price. Tests show 20 simultaneous requests for 5 seats give exactly 5 bookings and 0 seats.
- **Cancel**: one transaction. It changes the status only while it is still `CONFIRMED`, and returns the seats only if the event has not started. Two simultaneous cancels return the seats once.
- **Delete**: a soft delete. If the event has not started, its confirmed bookings are cancelled in the same transaction.
- **Duplicate codes** are caught by the database's unique index and returned as 409.

## Run it from a fresh clone

Prerequisites: Node.js 24 ([.nvmrc](.nvmrc)) and Docker. You need two terminals, because the API and the web app each keep running. Paste the commands without changes: zsh does not treat `#` as a comment in pasted commands, so none are included.

**Terminal 1: database and API** (http://localhost:4000). Run these from the project folder:

```bash
docker compose up -d
cd backend
cp .env.example .env
npm ci
npm run db:deploy
npm run db:seed
npm run dev
```

- `docker compose up -d` starts PostgreSQL 18 on localhost:5433, with the `ticketing` and `ticketing_test` databases.
- `.env.example` works as is locally. Change `JWT_SECRET` and `ADMIN_PASSWORD` for anything shared.
- `npm ci` also generates the Prisma client.
- `db:deploy` creates the tables.
- `db:seed` creates the admin, a demo user and 8 demo events.
- `npm run dev` keeps running. Leave this terminal open.

**Terminal 2: web app** (http://localhost:5173). Open a new terminal in the project folder:

```bash
cd frontend
npm ci
npm run dev
```

Next time you only need `docker compose up -d` and `npm run dev` in `backend/`, then `npm run dev` in `frontend/`.

Open http://localhost:5173 and log in with a [demo login](#demo-logins). Vite forwards `/api` to the API on port 4000, so no CORS setup is needed. To point the dev server elsewhere, set `API_PROXY_TARGET`. For a separately hosted build, set `VITE_API_URL`.

Notes:

- Use `npm ci`, not `npm install`, in a fresh clone. npm 11 has a bug ([npm/cli#4828](https://github.com/npm/cli/issues/4828)) where `npm install` can drop the platform-specific binaries Vite and Vitest need from the lockfile. After changing dependencies, delete `node_modules` and `package-lock.json`, then run `npm install`.
- Port 5433 avoids clashing with a local PostgreSQL on 5432. Set `POSTGRES_PORT` to change it, and update `DATABASE_URL` to match.
- `npm run db:seed` can be run again at any time. It resets the demo events (dates, seats, prices) and clears the demo user's bookings.
- Production build: `npm run build` in each app. Run the API with `npm start` and serve `frontend/dist`, routing `/api` to the API.

## Demo logins

Created by `npm run db:seed`:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `change-me-admin-password` (`ADMIN_*` in `backend/.env`) |
| User | `user@example.com` | `user-password` |

You can also register a new user on the Register page. Registration never creates an admin.

## Running the tests

The database must be running (`docker compose up -d`).

| What | Command | Notes |
|---|---|---|
| Backend unit and integration | `cd backend && npm test` (from the project folder) | Uses `ticketing_test`, migrated automatically and emptied before each test. Only one test run can use it at a time. |
| Backend with coverage | `cd backend && npm run test:coverage` | Fails below 80% overall or 90% for any service. |
| Frontend | `cd frontend && npm test` | jsdom, with the API mocked by MSW. `npm run test:coverage` for coverage. |
| End to end | `cd e2e && npm ci && npx playwright install chromium && npm test` | Starts the API and web app unless they are already running. Uses the development database, which needs migrating and seeding first. |
| Screenshots | `cd e2e && npm run screenshots` | Writes `docs/screenshots/` at 1280 and 360 px. Run `npm run db:seed` first for a clean demo. |
| Lint, format, types | `npm run lint`, `npm run format:check`, `npm run typecheck` | In `backend/` and `frontend/`. |

## Environment variables

Backend, in `backend/.env` (see [backend/.env.example](backend/.env.example)):

| Variable | Required | Description |
|---|---|---|
| `PORT` | yes | Port the API listens on (4000) |
| `DATABASE_URL` | yes | PostgreSQL connection URL |
| `JWT_SECRET` | yes | Secret for signing login tokens (HS256), at least 32 characters. Generate one with `openssl rand -base64 48` |
| `JWT_EXPIRES_IN_SECONDS` | no | Token lifetime in seconds. Default `3600` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for `db:seed` | The admin account the seed creates. Same rules as registration |
| `SEED_DEMO_DATA` | no | `false` seeds only the admin, with no demo user or events |
| `TEST_DATABASE_URL` | no | Database for integration tests. Default is the Compose `ticketing_test`; the name must end in `_test` |

Frontend (optional): `VITE_API_URL` is the API origin for a build served apart from the API. `API_PROXY_TARGET` is the dev proxy target (default `http://localhost:4000`).

End to end (optional): `DATABASE_URL`, `JWT_SECRET`, `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, when they differ from the defaults above.

## API

All errors use one shape:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats are available.", "details": [] } }
```

| Method and path | Access | Success | Errors |
|---|---|---|---|
| `GET /api/health` | public | 200 | |
| `POST /api/auth/register` | public | 201 `{ user }` | 400, 409 `EMAIL_TAKEN` |
| `POST /api/auth/login` | public | 200 `{ token, user }` | 400, 401 `INVALID_CREDENTIALS` |
| `POST /api/events` | admin | 201 `{ event }` | 400, 401, 403, 409 `CODE_TAKEN` |
| `GET /api/events` | user | 200 `{ events }`, soonest first | 401 |
| `GET /api/events/search` | user | 200 `{ events }`, soonest first | 400, 401 |
| `PUT /api/events/:id` | admin | 200 `{ event }` | 400, 401, 403, 404 `EVENT_NOT_FOUND`, 409 `EVENT_STARTED` or `CODE_TAKEN` |
| `DELETE /api/events/:id` | admin | 204 | 401, 403, 404 `EVENT_NOT_FOUND` |
| `POST /api/events/:id/add-seats` | admin | 200 `{ event }` | 400, 401, 403, 404 `EVENT_NOT_FOUND`, 409 `EVENT_STARTED` or `SEAT_LIMIT_EXCEEDED` |
| `POST /api/events/:id/book` | user | 201 `{ booking }` | 400, 401, 404 `EVENT_NOT_FOUND`, 409 `EVENT_STARTED`, `SOLD_OUT` or `INSUFFICIENT_SEATS` |
| `GET /api/bookings/me` | user | 200 `{ bookings }`, newest first, with event details | 401 |
| `POST /api/bookings/:id/cancel` | owner | 200 `{ booking }` | 401, 403 `NOT_BOOKING_OWNER`, 404 `BOOKING_NOT_FOUND`, 409 `BOOKING_ALREADY_CANCELLED` or `EVENT_STARTED` |

### Auth

- **Register** takes `{ name, email, password }` and nothing else, so a `role` field is rejected. The email is trimmed and lower-cased. The password must be 8 characters to 72 bytes, bcrypt's limit.
- **Login** returns an HS256 JWT. Send it as `Authorization: Bearer <token>`. A missing token gives `401 UNAUTHENTICATED`, a bad one `401 INVALID_TOKEN`, an expired one `401 TOKEN_EXPIRED`, and a non-admin on an admin route `403 FORBIDDEN`.
- An unknown email and a wrong password give the same 401. For an unknown email the server still runs a bcrypt comparison, so response time does not reveal which emails are registered.

### Events

Every event endpoint needs a token; creating, editing, deleting and adding seats also need the admin role. A create body looks like this:

```json
{
  "code": "ROCK1",
  "name": "Rock Night",
  "venue": "Arena Mumbai",
  "category": "CONCERT",
  "startsAt": "2030-02-14T19:30:00+05:30",
  "ticketPrice": 1499.5,
  "seatsAvailable": 200
}
```

- **Fields.** `code` is 3–20 letters, digits, hyphens or underscores, and is trimmed and upper-cased. `name` and `venue` are 1–200 characters. `category` is one of `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `OTHER`. `startsAt` must include a time zone offset (or `Z`) and be in the future. `ticketPrice` is a JSON number from 0 to 99,999,999.99 with at most 2 decimals. `seatsAvailable` is a whole number from 0 to 1,000,000. Unknown fields are rejected, and every invalid field is listed in `details` at once.
- **Responses** return the event with `id`, `createdAt` and `updatedAt` added, times in UTC (`"2030-02-14T14:00:00.000Z"`), and `ticketPrice` as a two-decimal string (`"1499.50"`) so that no client reads money into a float.
- **Search** takes query parameters: `name` and `venue` (any part, any case), `category`, `from` and `to` (ISO 8601 with offset), and `minPrice` and `maxPrice` (for example `499.99`). Ranges include their ends, and filters combine with AND, for example `/api/events/search?name=rock&category=CONCERT&maxPrice=2000`. Blank parameters are ignored. Unknown or repeated ones give 400, and so do reversed ranges.
- **Update** (`PUT`) takes the create body without `seatsAvailable` and replaces every field, so send them all. An event keeps its own code without conflict.
- **Delete** is a soft delete. The event disappears from list and search, but its row and its code stay, so the code cannot be reused.
- **Add seats** takes `{ "seats": n }`, a whole number from 1 to 1,000,000. The event's total may not go past 1,000,000.
- **Ids.** An id that is not a UUID gives the same 404 as an unknown one.

Update, delete and add-seats each check their conditions (not deleted, not started, under the seat limit) in the same SQL statement that writes. If nothing changed, the server reads the event again to choose between 404 and 409. Simultaneous requests therefore never act on a stale read. Duplicate codes are caught by the database's unique index, so two simultaneous creates cannot both take a code.

### Bookings

- **Book** takes `{ "tickets": n }`, a whole number from 1 to 10,000 and no more than the seats left. The same user may book the same event more than once.
- **A booking** returns `id`, `tickets`, `unitPrice` and `totalPrice` (two-decimal strings, fixed at booking time), `status` (`CONFIRMED` or `CANCELLED`), `bookedAt`, `cancelledAt`, and `event` (`id`, `code`, `name`, `venue`, `category`, `startsAt`, `deleted`).
- **Cancel** is allowed only for the booking's owner (admins included) and only before the event starts. The seats go back to the event.

## Design decisions

These decisions cover points the requirements leave open.

| Question | Decision |
|---|---|
| How is an admin created? | Seed script, from env variables. Registration never accepts a role. |
| Are event list and search public? | No. All event and booking endpoints need a token. |
| What is "upcoming"? | `startsAt > now`. Applies to list and search. An event starting exactly now has started. |
| Event code format | Trimmed and upper-cased, so `rock1` and `ROCK1` collide. Enforced by a database unique index. |
| Money | `Decimal` columns, INR, at most 2 decimal places. Never floating-point arithmetic. |
| Time | Stored in UTC, sent as ISO 8601 with offset, shown in the user's local time. |
| Creating or moving an event into the past | Rejected. |
| Editing or adding seats to a started event | Rejected. |
| Can `PUT` change seats? | No. `PUT` replaces the other editable fields; seats change only through booking, cancelling and add-seats. |
| Deleting an event with bookings | Soft delete. If the event has not started, its confirmed bookings are cancelled in the same transaction. History stays visible. The event code stays reserved. |
| Same user booking twice | Allowed; each is a separate booking. |
| Cancelling someone else's booking | `403`, admins included. |

### Decided during the build

These points were open in the plan and were decided while building.

| Question | Decision |
|---|---|
| Does registering log the user in? | No. Register returns the user (201), and the client then logs in. |
| Token lifetime | 1 hour by default (`JWT_EXPIRES_IN_SECONDS`). There is no refresh token, so the user logs in again. |
| Password length | 8 characters to 72 bytes. bcrypt ignores anything past 72 bytes, so a longer password is rejected rather than silently cut. |
| Seeding an email that already exists | The account becomes an admin and its name and password are reset to the `ADMIN_*` values. Running the seed twice is safe. |
| Event code format | 3–20 of `A–Z`, `0–9`, `-` and `_`, after trimming and upper-casing. |
| Price format | A JSON number in requests, whose decimal text is stored as is without float arithmetic. A two-decimal string in responses. At most 99,999,999.99, the most `Decimal(10,2)` holds. |
| Seat limit | 0 to 1,000,000 seats available per event, including after add-seats (`409 SEAT_LIMIT_EXCEEDED`). This keeps seat arithmetic far from integer overflow. |
| Times without a time zone | Rejected. `2030-02-14T19:30:00` is ambiguous, so `startsAt`, `from` and `to` need an offset or `Z`. |
| Unknown fields and parameters | Rejected with 400 everywhere, so a typo is never silently ignored. |
| Blank search parameters | Ignored, because a cleared form field sends them as empty strings. |
| `%` and `_` in search text | Matched as plain characters, not wildcards. |
| Events starting at the same time | Ordered by code, so the order is stable. |
| Deleting an event that has started | Allowed, since the plan lists no 409 for delete. It leaves listings and its history stays. |
| Pagination | None yet; list and search return every match. |
| Tickets per booking | 1 to 10,000. This keeps the total within `Decimal(14,2)` at the highest price. |
| Sold out vs not enough seats | Both 409: `SOLD_OUT` when 0 seats are left, otherwise `INSUFFICIENT_SEATS` ("Only 3 seats are available."). |
| Seats of a deleted event's cancelled bookings | Not returned: the event is gone from listings anyway. |
| Cancelling a booking of a deleted event | Not possible. An upcoming event's bookings are already cancelled by the delete; a started one's can no longer be cancelled. |
| Registering in the UI | Registers, then logs in automatically with the same details. |
| "Few seats left" | Shown at 10 seats or fewer, always as text. |
| Session expiry in the UI | The app logs out at the token's expiry time, and on any 401 from the API. |
| Search dates in the UI | Plain dates; "from" means the start of that day and "to" the end of it, in the user's time zone. |

### Tooling notes

- **TypeScript 6.0, not 7.0.** typescript-eslint supports TypeScript below 6.1 only, so moving to 7.0 would break type-checked linting.
- **PostgreSQL 18.** 19.0 is out but has no point release yet; 18 is the current mature major.
- **Integration tests run one file at a time.** They share one PostgreSQL test database.
- **Prisma 7.10, not 8.** npm's `latest` tag points at an 8.0 release candidate; 7.10 is the stable release. Prisma 7 needs a driver adapter (`@prisma/adapter-pg`) and no longer reads `.env` itself, so [prisma.config.ts](backend/prisma.config.ts) loads it.
- **`effect` override.** Prisma 7.10.1 pins `effect` 3.20.0, which has a high-severity ReDoS advisory (GHSA-7589-6fvf-x4pw). `package.json` overrides it to the patched 3.x line instead of taking npm's suggested downgrade to Prisma 6.
- **jose for JWTs.** It is ESM-native, typed and maintained, and lets tests verify tokens against an injected clock.
- **The token is trusted, not re-checked.** `authenticate` uses the verified token's claims and does not query the database on each request. A role change takes effect at the next login.

## Screenshots

Captured by `cd e2e && npm run screenshots` from the seeded demo.

| | Desktop (1280 px) | Mobile (360 px) |
|---|---|---|
| Events | ![](docs/screenshots/desktop-events.png) | ![](docs/screenshots/mobile-events.png) |
| Book dialog | ![](docs/screenshots/desktop-book-dialog.png) | ![](docs/screenshots/mobile-book-dialog.png) |
| My bookings | ![](docs/screenshots/desktop-my-bookings.png) | ![](docs/screenshots/mobile-my-bookings.png) |
| Admin | ![](docs/screenshots/desktop-admin.png) | ![](docs/screenshots/mobile-admin.png) |
| Login | ![](docs/screenshots/desktop-login.png) | ![](docs/screenshots/mobile-login.png) |

## My AI Usage

_To be written by the developer._
