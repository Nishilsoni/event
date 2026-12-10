# Event Ticket Booking System

A full-stack application where users browse upcoming events, book tickets and cancel bookings, and admins manage events and seats.

The build follows [docs/PLAN.md](docs/PLAN.md) one phase at a time.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Setup: backend scaffold, health check, config, Docker Compose, CI | Done |
| 1 | Auth: register, login, JWT, admin guard, admin seed | Done |
| 2 | Events | Next |
| 3–7 | Bookings, frontend, design, delivery, review | Not started |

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

Tests need the database running. Integration tests use `ticketing_test`, which is migrated automatically before each run and emptied before each test.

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

- **Register** takes `{ name, email, password }` and nothing else, so a `role` field is rejected. The email is trimmed and lower-cased. The password must be 8 characters to 72 bytes, bcrypt's limit.
- **Login** returns an HS256 JWT. Send it as `Authorization: Bearer <token>`. A missing token gives `401 UNAUTHENTICATED`, a bad one `401 INVALID_TOKEN`, an expired one `401 TOKEN_EXPIRED`, and a non-admin on an admin route `403 FORBIDDEN`.
- An unknown email and a wrong password give the same 401. For an unknown email the server still runs a bcrypt comparison, so response time does not reveal which emails are registered.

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

### Tooling notes

- **TypeScript 6.0, not 7.0.** typescript-eslint supports TypeScript below 6.1 only, so moving to 7.0 would break type-checked linting.
- **PostgreSQL 18.** 19.0 is out but has no point release yet; 18 is the current mature major.
- **Integration tests run one file at a time.** They share one PostgreSQL test database.
- **Prisma 7.10, not 8.** npm's `latest` tag points at an 8.0 release candidate; 7.10 is the stable release. Prisma 7 needs a driver adapter (`@prisma/adapter-pg`) and no longer reads `.env` itself, so [prisma.config.ts](backend/prisma.config.ts) loads it.
- **`effect` override.** Prisma 7.10.1 pins `effect` 3.20.0, which has a high-severity ReDoS advisory (GHSA-7589-6fvf-x4pw). `package.json` overrides it to the patched 3.x line instead of taking npm's suggested downgrade to Prisma 6.
- **jose for JWTs.** It is ESM-native, typed and maintained, and lets tests verify tokens against an injected clock.
- **The token is trusted, not re-checked.** `authenticate` uses the verified token's claims and does not query the database on each request. A role change takes effect at the next login.
