# Test report

Real output from the final run on 2026-12-10, macOS, Node 24, PostgreSQL 18 (Docker). Regenerate with the commands in the README ("Running the tests").

| Suite | Command | Result |
|---|---|---|
| Backend unit + integration | `cd backend && npm run test:coverage` | 239 passed, 17 files |
| Frontend | `cd frontend && npm run test:coverage` | 29 passed, 5 files |
| End to end (Playwright) | `cd e2e && npm test` | 1 passed |

Coverage thresholds (backend, enforced in `backend/vitest.config.ts`): 80% overall and 90% for every service. All met.

## Backend

```
 Test Files  17 passed (17)
      Tests  239 passed (239)
   Duration  14.67s (tests 70%, import 26%, worker 2%, transform 2%)
```

```
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   97.27 |    91.36 |   99.21 |   98.76 |                   
 src/middleware    |   97.82 |       92 |     100 |     100 |                   
  errorHandler.ts  |     100 |     90.9 |     100 |     100 | 31                
  requireAdmin.ts  |   83.33 |       75 |     100 |     100 | 6                 
 src/modules/auth  |   96.96 |    83.33 |     100 |   96.82 |                   
  admin.seed.ts    |     100 |       75 |     100 |     100 | 27                
  token.service.ts |   94.73 |    83.33 |     100 |   94.11 | 59                
  ...repository.ts |    87.5 |       50 |     100 |    87.5 | 29                
 ...dules/bookings |   94.38 |       85 |     100 |   98.55 |                   
  ...controller.ts |   91.66 |       50 |     100 |     100 | 32                
  ...repository.ts |    91.3 |       75 |     100 |   94.73 | 97                
  ...ng.service.ts |   95.83 |       90 |     100 |     100 | 51-53,67          
 ...modules/events |   99.08 |    97.67 |     100 |   98.96 |                   
  ...repository.ts |   95.65 |     92.3 |     100 |   95.23 | 128               
 src/shared        |   96.15 |      100 |    92.3 |     100 |                   
  clock.ts         |      50 |      100 |       0 |     100 |                   
-------------------|---------|----------|---------|---------|-------------------
```

## Frontend

```
 Test Files  5 passed (5)
      Tests  29 passed (29)
   Duration  3.17s (environment 41%, tests 33%, setup 12%, import 8%, transform 4%, worker 2%)
```

```
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |   85.94 |    80.44 |   77.69 |   87.91 |                   
 src               |       0 |        0 |       0 |       0 |                   
  App.tsx          |       0 |        0 |       0 |       0 | 9-24              
 src/api           |   88.67 |     82.5 |   82.35 |   91.11 |                   
  client.ts        |   84.37 |    80.64 |   66.66 |      88 | 49,70,74          
  endpoints.ts     |      95 |    88.88 |    90.9 |   94.73 | 31                
 src/components    |   81.81 |    93.33 |   81.81 |   89.28 |                   
  Dialog.tsx       |   70.58 |    81.25 |   66.66 |   85.71 | 33-34             
  Layout.tsx       |      80 |      100 |   66.66 |      75 | 40                
 ...features/admin |   78.12 |    78.46 |   62.85 |   78.68 |                   
  AdminPage.tsx    |      74 |    77.41 |   55.55 |   72.91 | ...54-185,201,234 
  EventForm.tsx    |   92.85 |    79.41 |    87.5 |     100 | ...64,150,159-169 
 src/features/auth |   89.74 |    48.83 |   95.65 |   91.54 |                   
  AuthContext.tsx  |   92.45 |    61.11 |     100 |   95.65 | 43,54             
  LoginPage.tsx    |     100 |       75 |     100 |     100 | 30,61             
  RegisterPage.tsx |   73.33 |    23.52 |   83.33 |   73.33 | 37-40             
 ...tures/bookings |   86.36 |       80 |      75 |   86.36 |                   
  ...kingsPage.tsx |   86.36 |       80 |      75 |   86.36 | 90,117-130        
 ...eatures/events |   92.95 |    92.77 |      85 |   95.16 |                   
  BookDialog.tsx   |     100 |     86.2 |     100 |     100 | 43-61,95,108      
  EventsPage.tsx   |   86.11 |    94.73 |   72.72 |   90.62 | 125-129,144       
 src/lib           |    86.2 |      100 |   85.71 |   88.46 |                   
  time.ts          |      50 |      100 |      60 |   57.14 | 22-24             
-------------------|---------|----------|---------|---------|-------------------
```

## End to end

```
[WebServer] .env not found. Continuing without it.
[WebServer] .env not found. Continuing without it.
Running 1 test using 1 worker
  ✓  1 [e2e] › tests/booking-flow.spec.ts:4:1 › admin creates an event; a user registers, books and cancels; admin deletes it (5.1s)
  1 passed (7.7s)
```
