# Event Ticket Booking System

A full-stack application where users browse upcoming events, book tickets and cancel bookings, and admins manage events and seats.

The build follows [docs/PLAN.md](docs/PLAN.md) one phase at a time.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Setup: backend scaffold, health check, config, Docker Compose, CI | Done |
| 1 | Auth | Next |
| 2–7 | Events, bookings, frontend, design, delivery, review | Not started |

## Prerequisites

- Node.js 24 (see [.nvmrc](.nvmrc))
- Docker, for PostgreSQL

## Getting started

```bash
# PostgreSQL 18 on localhost:5433 with two databases: ticketing (development) and ticketing_test (tests)
docker compose up -d

cd backend
cp .env.example .env
npm install
npm run dev        # http://localhost:4000/api/health returns {"status":"ok"}
```

The database listens on port 5433 so it does not clash with a local PostgreSQL on 5432. Set `POSTGRES_PORT` to change it.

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

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | yes | Port the API listens on |

The API validates its environment at startup and exits with a list of every missing or invalid variable.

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
