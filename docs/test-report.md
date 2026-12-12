# Test report

All numbers below come from real runs on 13 December 2026 (IST), on the code at the commit that adds this report. Nothing here is estimated.

## Summary

| Suite | Tool | Result | Coverage |
|-|-|-|-|
| Backend unit and API tests | pytest | **165 passed**, 0 failed | **99%** of `app/` (statements and branches) |
| Frontend unit and component tests | Vitest + React Testing Library | **105 passed** in 18 files, 0 failed | **96.1%** lines, 90.8% branches |
| End-to-end, real backend serving the built app | Playwright | **6 passed**, 0 failed | Not measured |

## How to reproduce

```bash
# Backend (from backend/, virtual environment active)
pytest --cov=app --cov-branch --cov-report=term-missing

# Frontend unit tests with coverage (from frontend/)
npm run coverage

# End-to-end (from frontend/; needs backend/.venv and a build)
npm run build
npm run e2e
```

## Backend

```
$ pytest -q -p no:randomly --cov=app --cov-branch --cov-report=term-missing
...
Name                       Stmts   Miss Branch BrPart  Cover   Missing
----------------------------------------------------------------------
app/auth/models.py            13      0      0      0   100%
app/auth/router.py            18      0      0      0   100%
app/auth/schemas.py           21      0      0      0   100%
app/auth/service.py           28      0      4      0   100%
app/bookings/models.py        25      0      0      0   100%
app/bookings/router.py        17      0      0      0   100%
app/bookings/schemas.py       19      0      0      0   100%
app/bookings/service.py       55      0     12      0   100%
app/core/config.py             9      0      0      0   100%
app/core/database.py          20      4      0      0    80%   38-42
app/core/dependencies.py      18      0      4      0   100%
app/core/errors.py            13      0      0      0   100%
app/core/frontend.py          14      0      4      0   100%
app/core/security.py          22      0      0      0   100%
app/core/time.py              18      0      6      0   100%
app/events/models.py          18      0      0      0   100%
app/events/router.py          31      0      0      0   100%
app/events/schemas.py         51      0      6      0   100%
app/events/service.py         69      0     24      0   100%
app/main.py                   28      1      2      1    93%   45
----------------------------------------------------------------------
TOTAL                        507      5     62      1    99%
============================= 165 passed in 27.93s =============================
```

(Empty `__init__.py` files at 100% are left out of the table above.)

Not covered, on purpose:
- `app/core/database.py` lines 38-42 is the production `get_db` session; every test swaps it for a session on a throwaway SQLite file.
- `app/main.py` line 45 mounts the built frontend only when `FRONTEND_DIST` is set (deployment). The serving itself is fully tested in `tests/unit/test_frontend_serving.py`, and the e2e suite runs with it switched on.

What the backend tests cover: registration and login (including the timing guard for unknown emails), JWT checks, admin-only routes, event create, update, delete (with the confirmed-bookings rule and cascade), search filters and range validation, add seats, booking and cancelling with every business error, and two threaded concurrency tests proving that seats can't be oversold and a booking can't be cancelled twice.

## Frontend

```
$ npx vitest run --coverage
 Test Files  18 passed (18)
      Tests  105 passed (105)

File               | % Stmts | % Branch | % Funcs | % Lines
-------------------|---------|----------|---------|--------
All files          |   94.22 |    90.84 |   88.83 |   96.11
 src/api           |   97.22 |    97.05 |   90.47 |   98.18
 src/components    |   92.94 |    90.15 |    90.90 |   95.65
 src/context       |   95.34 |   100.00 |   92.85 |   94.87
 src/hooks         |   96.96 |   100.00 |   94.44 |  100.00
 src/lib           |   98.97 |    96.92 |   96.42 |  100.00
 src/pages         |   94.39 |    86.62 |   86.36 |   96.70
 src (App, main)   |    0.00 |   100.00 |    0.00 |    0.00
```

`App.jsx` and `main.jsx` only wire up the router and providers; the e2e suite exercises them.

The rules the assessment calls out are each covered by a named test:

| Rule | Test |
|-|-|
| Book disabled when sold out | `EventCard.test.jsx`, `BookingPanel.test.jsx` |
| Book disabled when the event has started | `EventCard.test.jsx`, `BookingPanel.test.jsx`, `eventStatus.test.js` |
| Invalid quantities rejected (0, negative, 2.5, text, more than seats left) | `BookingPanel.test.jsx`, `eventStatus.test.js` |
| Cancel hidden for cancelled bookings and started events | `BookingCard.test.jsx`, `eventStatus.test.js` |
| Admin unavailable to normal users | `routeGuards.test.jsx`, e2e |
| 401 expiry, 403, 409 and 422 errors shown in context | `client.test.js`, `AuthContext.test.jsx`, page tests |

How the frontend tests were written: the tests above, for the booking rules, the API client and the route guards, were written first and failed before the code existed (commit `351dd32`). The intro tests were written first too (`92d94ba`). The page, auth context and form tests (`test: cover pages, auth and form rules...`) were written after the pages, as characterization tests; one of them found a real accessibility bug (the split hero headline read as "Midnight RagasLive"), fixed in the following commit.

## End-to-end

```
$ npx playwright test
  ✓  1 › the intro plays once per browser session and never blocks the login form
  ✓  2 › a new fan registers, books tickets and cancels them
  ✓  3 › search narrows the events through the backend
  ✓  4 › an admin creates an event, adds seats and cannot delete an event with bookings
  ✓  5 › a normal user is kept out of the admin page
  ✓  6 › an expired session sends the user to log in with a note
  6 passed (22.1s)
```

The suite starts the real FastAPI app on a fresh SQLite file, seeds the demo data with `scripts/seed_demo.py`, and serves the production build of the frontend from the same process, which is exactly how the Render deployment runs.

## Also checked by hand in a browser

During development each phase was also clicked through in a headless browser against the real backend, at 1440, 768 and 375 px wide: stale-seat 409 (another user takes the seats after the page loads), the admin form's server field errors, reduced motion, keyboard order, and the Docker image run the way Render runs it. Those runs are described in the phase logs, not in this repository.
