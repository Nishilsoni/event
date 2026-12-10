# Deploying to Vercel

The repository deploys as one Vercel project with two services ([vercel.json](../vercel.json)):

| Service | Folder | Public path | What it is |
|---|---|---|---|
| `backend` | `backend/` | `/api/*` | Express API, entry `src/index.ts` (exports the app; `server.ts` is for local use) |
| `frontend` | `frontend/` | everything else | Vite build; unknown paths serve `index.html`, so `/events` and other app routes load the app |

Both sit on one domain, so the browser calls `/api` on the same origin. This needs no CORS setup and no `VITE_API_URL`. No bindings are used, because no service calls another from the server.

## 1. A hosted PostgreSQL database

Create one, for example Neon or Vercel Postgres, and copy its connection URL. For serverless use, take the pooled connection string if the provider offers one.

## 2. Environment variables (Vercel project settings)

| Variable | Value |
|---|---|
| `DATABASE_URL` | the hosted database URL |
| `JWT_SECRET` | a new random string, e.g. `openssl rand -base64 48` |
| `JWT_EXPIRES_IN_SECONDS` | optional, default `3600` |

`PORT` is not needed on Vercel.

## 3. Migrate and seed from your machine

Migrations do not run during Vercel builds, so a preview deploy never changes the schema. Run them yourself whenever a deploy brings new migrations:

```bash
cd backend
DATABASE_URL="<hosted url>" npm run db:deploy
DATABASE_URL="<hosted url>" ADMIN_NAME="Site Admin" ADMIN_EMAIL="<your email>" ADMIN_PASSWORD="<strong password>" npm run db:seed
```

Add `SEED_DEMO_DATA=false` to the seed command to skip the demo user and events.

## 4. Deploy

Import the repository in Vercel, or run `vercel` from the repository root. To try the same setup locally with both services, run `vercel dev`.
