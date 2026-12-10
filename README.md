# Event Ticket Booking System

A full-stack application where users browse upcoming events, book tickets and cancel bookings, and admins manage events and seats.

The build follows [docs/PLAN.md](docs/PLAN.md) one phase at a time.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Setup: backend scaffold, health check, config, Docker Compose, CI | Done |
| 1 | Auth: register, login, JWT, admin guard, admin seed | Done |
| 2 | Events: create, list, search, update, soft delete, add seats | Done |
| 3 | Bookings | Next |
| 4–7 | Frontend, design, delivery, review | Not started |

## Prerequisites

- Node.js 24 (see [.nvmrc](.nvmrc))
- Docker, for PostgreSQL

## Getting started

```bash
# PostgreSQL 18 on localhost:5433 with two databases: ticketing (development) and ticketing_test (tests)
docker compose up -d

cd backend
cp .env.example .env   # works as is for local use; set your own JWT_SECRET and ADMIN_PASSWORD
npm ci                 # installs exactly what the lockfile lists; also generates the Prisma client
npm run db:deploy      # apply migrations to the development database
npm run db:seed        # create the admin account from ADMIN_* in .env
npm run dev            # http://localhost:4000/api/health returns {"status":"ok"}
```

The database listens on port 5433 so it does not clash with a local PostgreSQL on 5432. Set `POSTGRES_PORT` to change it.

Use `npm ci`, not `npm install`, for a fresh clone. npm 11 has a bug ([npm/cli#4828](https://github.com/npm/cli/issues/4828)) where `npm install` can rewrite the lockfile without the platform-specific binaries the test runner needs. After changing dependencies, regenerate the lockfile from scratch: delete `node_modules` and `package-lock.json`, then run `npm install`.

Tests need the database running. Integration tests use `ticketing_test`, which is migrated automatically before each run and emptied before each test. Only one test run can use it at a time: a second run started meanwhile stops with a message instead of wiping the first run's data.

## Backend scripts

Run from `backend/`.

| Script | What it does |
|---|---|
| `npm run dev` | Start the API with reload, reading `.env` |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled API |
| `npm test` | Run unit and integration tests once |
| `npm run test:coverage` | Run tests with v8 coverage |
| `npm run lint` | ESLint with typescript-eslint strict type-checked rules |
| `npm run format:check` | Prettier check (`npm run format` to fix) |
| `npm run typecheck` | TypeScript, no emit |
| `npm run db:migrate` | Create and apply a migration after changing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply pending migrations |
| `npm run db:seed` | Create or update the admin account |
| `npm run db:generate` | Regenerate the Prisma client (also runs on `npm ci` and `npm install`) |

## Environment variables

Set in `backend/.env` (see [backend/.env.example](backend/.env.example)).

| Variable | Required | Description |
|---|---|---|
| `PORT` | yes | Port the API listens on |
| `DATABASE_URL` | yes | PostgreSQL connection URL |
| `JWT_SECRET` | yes | Secret for signing login tokens (HS256), at least 32 characters. Generate one with `openssl rand -base64 48` |
| `JWT_EXPIRES_IN_SECONDS` | no | Token lifetime in seconds. Default `3600` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for `db:seed` | The admin account the seed creates. Same rules as registration |
| `TEST_DATABASE_URL` | no | Database for integration tests. Default is the Compose `ticketing_test`; the name must end in `_test` |

The API validates its environment at startup and exits with a list of every missing or invalid variable. The seed does the same for the admin variables.

## API

All errors use one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "The request is invalid.", "details": [{ "field": "email", "message": "must be a valid email address" }] } }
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

### Tooling notes

- **TypeScript 6.0, not 7.0.** typescript-eslint supports TypeScript below 6.1 only, so moving to 7.0 would break type-checked linting.
- **PostgreSQL 18.** 19.0 is out but has no point release yet; 18 is the current mature major.
- **Integration tests run one file at a time.** They share one PostgreSQL test database.
- **Prisma 7.10, not 8.** npm's `latest` tag points at an 8.0 release candidate; 7.10 is the stable release. Prisma 7 needs a driver adapter (`@prisma/adapter-pg`) and no longer reads `.env` itself, so [prisma.config.ts](backend/prisma.config.ts) loads it.
- **`effect` override.** Prisma 7.10.1 pins `effect` 3.20.0, which has a high-severity ReDoS advisory (GHSA-7589-6fvf-x4pw). `package.json` overrides it to the patched 3.x line instead of taking npm's suggested downgrade to Prisma 6.
- **jose for JWTs.** It is ESM-native, typed and maintained, and lets tests verify tokens against an injected clock.
- **The token is trusted, not re-checked.** `authenticate` uses the verified token's claims and does not query the database on each request. A role change takes effect at the next login.
