# Build Plan: Event Ticket Booking System

This file is the working brief for the coding agent. `docs/REQUIREMENTS.txt` is the original assessment and wins over this file if they disagree.

## 0. Rules for the agent

1. Work one phase at a time. At the end of each phase, stop, summarise what changed, show test output, explain the key design choices, and wait for approval.
2. **TDD, with no exceptions for backend logic.** For each behaviour:
   - Write the test. Run it. Confirm it fails for the expected reason (an assertion, not a typo or missing import; add empty stubs if needed). Commit as `test:`.
   - Write the minimum code to pass. Run the whole suite. Commit as `feat:` or `fix:`.
   - Clean up if there is something to clean. Run the suite. Commit as `refactor:`. Do not invent empty refactors.
3. Never squash, amend, rebase, reorder or backdate commits.
4. Every commit made with AI help ends with two empty lines and a co-author trailer naming the tool actually used. Git removes the second empty line by default, so write the message to a file and run `git commit --cleanup=verbatim -F <file>`:

   ```
   feat: reject bookings that exceed available seats

   Explain what changed, why, and what the AI did.


   Co-authored-by: <AI Tool Name> <AI@users.noreply.github.com>
   ```
   Use exactly this trailer. Do not add a second, tool-default one.
5. Do not copy code from other repositories. Do not edit, create or tidy anything in `prompts/`; the developer exports it.
6. Never commit secrets. Commit `.env.example` only.
7. Never weaken or delete a test to make it pass. Never report a result you did not run.
8. If something is ambiguous and not covered in section 3, ask.
9. Use current stable versions and check official docs rather than guessing APIs.

## 1. Stack

| Area | Choice |
|---|---|
| Backend | Node.js, TypeScript (strict), Express |
| Database | PostgreSQL with Prisma (Docker Compose locally) |
| Validation | Zod, strict objects, no type coercion in request bodies |
| Auth | JWT, bcrypt |
| Backend tests | Vitest, Supertest, real PostgreSQL test database |
| Frontend | React, TypeScript, Vite, Tailwind, React Router, TanStack Query, React Hook Form |
| Frontend tests | Vitest, React Testing Library, MSW |
| End to end | Playwright |
| Quality | ESLint, Prettier, GitHub Actions |

## 2. Structure

```
backend/
  prisma/            schema, migrations, seed
  src/
    config/          env loading, fails fast if a variable is missing
    modules/
      auth/          routes, controller, service, schema
      events/        routes, controller, service, repository, schema
      bookings/      routes, controller, service, repository, schema
    middleware/      authenticate, requireAdmin, validate, errorHandler
    shared/          AppError types, Clock
    app.ts           builds the app from injected dependencies
    server.ts        starts it
  tests/             unit/ and integration/
frontend/src/        api/, features/{auth,events,bookings,admin}/, components/, routes/
e2e/
docs/                REQUIREMENTS.txt, PLAN.md, test-report.md, screenshots/
prompts/
README.md
```

Controllers handle HTTP only, services hold business rules, repositories hold database access. Services receive their repositories and a `Clock`, so time-based rules are testable without waiting. Add an abstraction only when a test or a second use needs it.

## 3. Decisions on points the requirements leave open

Record these in the README under "Design decisions".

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

## 4. Data model

- **User:** id, name, email (unique, lower-cased), passwordHash, role (`USER`, `ADMIN`), createdAt
- **Event:** id (UUID), code (unique), name, venue, category (`CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `OTHER`), startsAt, ticketPrice `Decimal(10,2)`, seatsAvailable, deletedAt, timestamps
- **Booking:** id, userId, eventId, tickets, unitPrice, totalPrice `Decimal(14,2)`, status (`CONFIRMED`, `CANCELLED`), bookedAt, cancelledAt

Add database check constraints in the migration: `seatsAvailable >= 0`, `ticketPrice >= 0`, `tickets >= 1`.

## 5. API

| Method and path | Access | Success | Errors |
|---|---|---|---|
| `POST /api/auth/register` | public | 201 | 400, 409 |
| `POST /api/auth/login` | public | 200 | 400, 401 (same message for unknown email and wrong password) |
| `POST /api/events` | admin | 201 | 400, 401, 403, 409 |
| `GET /api/events` | user | 200, soonest first | 401 |
| `GET /api/events/search` | user | 200 | 400, 401 |
| `PUT /api/events/:id` | admin | 200 | 400, 401, 403, 404, 409 |
| `DELETE /api/events/:id` | admin | 204 | 401, 403, 404 |
| `POST /api/events/:id/book` | user | 201 | 400, 401, 404, 409 |
| `POST /api/events/:id/add-seats` | admin | 200 | 400, 401, 403, 404, 409 |
| `GET /api/bookings/me` | user | 200, includes event details | 401 |
| `POST /api/bookings/:id/cancel` | owner | 200 | 401, 403, 404, 409 |

Search parameters: `name`, `venue` (partial, case-insensitive), `category`, `from`, `to`, `minPrice`, `maxPrice` (inclusive). They combine with AND. Reversed ranges return 400. Register `/search` before any `/:id` route.

Error shape everywhere:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats are available.", "details": [] } }
```

## 6. Concurrency (must be right)

Reading the seat count and then writing it will oversell. Instead:

- **Book**, in one transaction: conditionally decrement (`id` matches, not deleted, `startsAt > now`, `seatsAvailable >= tickets`). If no row changed, work out why and return 404 or 409. Otherwise read the price and create the booking.
- **Cancel**, in one transaction: check existence, ownership and start time; change status only where it is still `CONFIRMED`; if no row changed return 409; then return the seats.
- **Duplicate code:** catch the unique-index violation and return 409, so two simultaneous creates cannot both succeed.

## 7. Phases and test cases

Each bullet is at least one red-green cycle.

**Phase 0: Setup.** Repository, `.gitignore`, TypeScript, lint, test runner, Docker Compose, health check test, CI. Commit `docs/PLAN.md`.

**Phase 1: Auth**
- Registers a user; the password is hashed and never returned
- Rejects duplicate email (any case), invalid email, password under 8 characters, a `role` field
- Login returns a token; wrong credentials give 401
- Missing, malformed, tampered and expired tokens give 401; non-admin on admin route gives 403

**Phase 2: Events**
- Admin creates an event; every required field is validated
- Duplicate code rejected on create and on update; keeping its own code on update works
- Past date rejected; negative price, three decimals, negative or fractional seats rejected
- List shows only upcoming, not deleted, soonest first
- Search: each filter alone, combined, range boundaries, reversed range, no matches
- Update, soft delete, unknown id gives 404, started event cannot be edited
- Add seats: increases count; rejects 0, negative, fractional, string, missing

**Phase 3: Bookings**
- Booking stores user, event, tickets, unit price, total, time, status; seats decrease
- Rejects 0, -1, 1.5, `"2"`, missing, and more than available; **seats unchanged each time**
- Booking exactly the remaining seats works; sold out is rejected
- Past event rejected, including exactly at start time
- A later price change does not alter an existing booking
- My bookings returns only the caller's own
- Cancel returns seats and marks cancelled; non-owner, second cancel and after start all rejected
- Deleting an upcoming event cancels its bookings
- **Parallel tests:** 20 simultaneous requests for 5 seats give exactly 5 successes and 0 seats; two simultaneous cancels return seats once

**Phase 4: Frontend** (test behaviour first here too)
- Pages: Register, Login, Events, My Bookings, Admin
- Protected and admin routes; expired token logs the user out
- Search and filters held in the URL, with a clear-filters control
- Book dialog: quantity from 1 to seats available, live total, server errors shown
- Book button disabled when sold out or started, including when the start time passes while the page is open
- Cancel button only where cancellation is possible, with confirmation
- Admin: add, edit, delete (with a warning that bookings will be cancelled), add seats
- Every data view has loading, empty and error states

**Phase 5: Design.** Choose one clear visual direction before styling, and avoid the default template look. Responsive at 360, 768 and 1280 px. Keyboard usable, visible focus, labelled fields, readable contrast, "Few seats left" and "Sold out" shown in text as well as colour.

**Phase 6: Delivery**
- Playwright: admin creates event, user registers, books, cancels
- Seed data with varied categories, one sold-out event, one nearly sold out
- Coverage at least 90% on backend services and 80% overall, without tests written only to raise the number
- Save real test and coverage output to `docs/test-report.md`
- Capture screenshots (desktop and mobile) into `docs/screenshots/`
- README: overview, architecture, setup from a fresh clone for both apps, env variables, demo logins, API table, design decisions, screenshots, link to test report, "My AI Usage"
- Optional: deploy (for example frontend on Vercel, API and PostgreSQL on Render or a similar host)

**Phase 7: Independent review.** Start a fresh agent session. Ask it to act as a strict reviewer: check every line of `docs/REQUIREMENTS.txt` against the code, try to break the business rules, and follow the README from a clean clone. Fix findings with the same TDD cycle.

## 8. Developer checklist (human only)

- [ ] Create a **new** repository after receiving the assessment
- [ ] Review each phase; be able to explain the booking transaction, JWT flow, soft delete and the layering
- [ ] Export **every** AI session into `prompts/`, unedited: the planning chat that produced this file, every build session and the review session. Redact only credentials, personal information and local paths. Claude Code keeps sessions as `.jsonl` files under `~/.claude/projects/`
- [ ] Write the reflection in "My AI Usage" yourself, and list the planning chat among the tools used
- [ ] Check that screenshots and the test report match the final code
- [ ] `git log` shows test commits before feature commits, each with the trailer
- [ ] Clone into an empty folder and follow your own README
- [ ] Submit a public repository link, or run `git bundle create <your-full-name>.bundle --all` then `git bundle verify <your-full-name>.bundle`
