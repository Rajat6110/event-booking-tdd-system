# Event Ticket Booking System: Requirements, Architecture and TDD Roadmap

Dec 12, 2026 · @Amitesh

## Summary

Your project goal matches the assessment PDF closely, and the stack you chose (React + Tailwind, FastAPI, SQLAlchemy, SQLite, JWT, pytest) is allowed by it. The PDF adds a few hard rules the goal does not spell out: exact endpoint paths under `/api`, event endpoints that require login, a booking `status` and timestamp, a Book button that disables for sold-out or started events, a specific co-author trailer format, and strict rules for the `prompts/` folder.

This doc is a plan only. No application code is written yet. Implementation starts after you confirm the decisions in the last section.

## Mandatory requirements from the PDF

Every row below comes from the 4-page assessment PDF. The last column says whether your project goal already covers it.

### Backend API

|Requirement (PDF wording, condensed)|In your goal?|
|-|-|
|Python with FastAPI (Node, Django or Rails also allowed)|Yes|
|Real database, not in-memory (SQLite allowed)|Yes|
|Register and log in; token-based auth such as JWT|Yes|
|`POST /api/auth/register`, `POST /api/auth/login`|Partly: goal lists features, not exact paths|
|`POST /api/events` add event (Admin only)|Yes|
|`GET /api/events` list upcoming events|Yes|
|`GET /api/events/search` by name, venue, category, date range, price range (one endpoint)|Yes, but goal splits it into search and filter|
|`PUT /api/events/:id` update (Admin only)|Yes|
|`DELETE /api/events/:id` delete (Admin only)|Yes|
|All event and booking endpoints are **protected** (login required, even for listing)|**Not stated in goal**|
|`POST /api/events/:id/book` with body `{ "tickets": 2 }`|Partly: exact path and body shape not stated|
|`POST /api/events/:id/add-seats` with body `{ "seats": 50 }` (Admin only)|Partly: exact path and body shape not stated|
|`GET /api/bookings/me` own bookings|Yes|
|`POST /api/bookings/:id/cancel` (only the user who made it)|Yes|
|Event fields: unique ID, event code, name, venue, category (concert, conference, sports, theatre), date and time, ticket price, seats available|Yes (goal omits the example categories)|

### Business rules

|Rule|In your goal?|
|-|-|
|Duplicate event code rejected with a clear error on **add and update**|Partly: goal says unique, not "on update too"|
|Tickets: whole number, at least 1, not more than seats available; on rejection seats must not change|Yes (the "seats unchanged" check is implied)|
|An event whose date and time have passed cannot be booked|Yes|
|Booking stores user, event, tickets, total price (price at booking × tickets), booking date and time, and status `confirmed` or `cancelled`|Partly: goal omits the status values and booking timestamp|
|Only the booking's owner can cancel, only before the event starts|Yes|
|Cancel marks the booking cancelled and returns its tickets to seats available|Yes|
|A booking cannot be cancelled twice|Yes|
|Database transactions to prevent double booking|Goal adds this; PDF does not require it, but it is good practice|

### Frontend

|Requirement|In your goal?|
|-|-|
|SPA with HTML5, CSS3, Tailwind and React|Yes|
|Registration and login forms|Yes|
|Dashboard listing upcoming events|Yes|
|Search and filter events|Yes|
|A Book button on each event to choose ticket count, **disabled when sold out or already started**|**Disabled rule not stated**|
|My Bookings page with a Cancel button **only on bookings that can still be cancelled**|**Button rule not stated**|
|Admin UI to add, update, delete events and add seats|Yes|
|Visually appealing, responsive, great UX|Not stated|

### Process

|Requirement|In your goal?|
|-|-|
|Tests before code; a visible Red-Green-Refactor pattern **in the commit history**, especially backend|Yes; commit pattern needs a convention (see roadmap)|
|High test coverage with meaningful tests|Yes|
|Clean code, SOLID, meaningful comments, clear naming|Yes|
|Frequent commits with messages that narrate the journey|Yes|
|AI co-author trailer on every AI-assisted commit: message, then **two empty lines**, then `Co-authored-by: Name <email>`|Partly: goal does not state the format|
|Be ready to discuss AI usage in the interview|Implied|

### Deliverables

|Deliverable|In your goal?|
|-|-|
|Public GitHub link **or** a Git bundle (`git bundle create <full-name>.bundle --all`)|Partly: goal says GitHub only|
|README: project explanation, local setup for backend and frontend, screenshots, "My AI Usage"|Yes|
|"My AI Usage" covers which tools, how you used them, and a reflection on workflow impact|Partly: the three parts are not listed|
|Test report of the suite results|Yes|
|`prompts/` at repo root with **every** AI session, exactly as exported (.md, .json, .jsonl, .txt or public share links); no summarising, editing or converting; credentials, personal info and local paths may be redacted|Yes, but the "no editing or converting" rule is strict and easy to break|
|Fresh repo whose first commit is dated after you received the assessment; nothing reused from other katas|Yes ("fresh repository")|
|No plagiarism|Implied|
|Optional: deployed live app|Yes (optional)|

### Things in your goal that the PDF does not ask for

These are fine to keep and do not conflict with the PDF: password hashing, explicit Admin/User roles, a layered architecture, and transaction safety. The PDF never says how an Admin account is created, so we need to decide that (see the last section).



## Architecture

The app is two programs that talk over HTTP: a React app in the browser and a FastAPI server that owns the SQLite database. The browser never touches the database directly; it only calls the `/api/...` endpoints and sends the JWT token with each request.

\[embedded content: backend layers · browser to database]

A request enters at Routes and moves down one layer at a time; the response goes back up the same path as JSON.

### How a request flows (example: booking 2 tickets)

1. **React page** (`EventCard` Book button) sends `POST /api/events/7/book` with `{ "tickets": 2 }` and the header `Authorization: Bearer <token>`.
2. **Route** (`app/bookings/router.py`) receives it. FastAPI checks the token and loads the current user through a *dependency* (a small function FastAPI runs before your route).
3. **Schema** (`app/bookings/schemas.py`) is a Pydantic class that validates the body: `tickets` must be a whole number of at least 1. Bad input is rejected here before any business code runs.
4. **Service** (`app/bookings/service.py`) holds the business rules: the event exists, has not started, has enough seats. It computes the total price and creates the booking.
5. **Model** (`app/bookings/models.py`) is a SQLAlchemy class that maps to the `bookings` table, so Python objects become database rows.
6. **Database layer** (`app/core/database.py`) opens a session, runs everything in one transaction, and commits or rolls back.
7. The response travels back up as JSON, shaped by a response schema, and React shows a success message.

### Why these layers

Each layer has one job (the S in SOLID: single responsibility). Routes stay thin, so most tests target the service layer, which has no HTTP in it. If a rule changes, such as the cancellation deadline, you change one function in one file.

### Modules

The backend is split by feature, as your goal asks: `auth`, `events` and `bookings`. Each module has its own router, schemas, service and models. Shared pieces (settings, database, security helpers, error types) live in `core`.

### Frontend shape

The React app is built with Vite (the current standard starter) and Tailwind v4 through its Vite plugin ([Tailwind Vite guide](https://tailwindcss.com/docs/guides/vite)). React Router handles pages. One small `api` module wraps `fetch` and adds the token, and an `AuthContext` keeps the logged-in user and role so pages can hide admin controls.

### Libraries chosen

|Need|Library|Why|
|-|-|-|
|Web framework|FastAPI|Required stack; auto docs at `/docs`|
|Validation|Pydantic v2|Built into FastAPI|
|ORM|SQLAlchemy 2.x|Required stack|
|JWT|PyJWT|What the [FastAPI security tutorial](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/) uses today|
|Password hashing|pwdlib with Argon2|Also from that tutorial; replaces the older passlib setup|
|Tests|pytest, httpx `TestClient`, pytest-cov|Required; coverage feeds the test report|
|Frontend|React, Vite, React Router, Tailwind v4|Required stack plus routing|

## Folder structure

One repository holds both programs, the docs and the AI history. Files are created only when a roadmap step needs them, so the tree grows step by step.

```
event-ticket-booking/
├── README.md                  # explanation, setup, screenshots, My AI Usage
├── prompts/                   # every AI session, exactly as exported
├── docs/
│   ├── screenshots/           # images used in the README
│   └── test-report/           # saved pytest + coverage output
├── backend/
│   ├── requirements.txt       # pinned Python packages
│   ├── .env.example           # sample settings (real .env is never committed)
│   ├── pytest.ini             # test settings
│   ├── scripts/
│   │   └── create\\\\\\\\\\\\\\\_admin.py    # makes the first admin account
│   ├── app/
│   │   ├── main.py            # creates the FastAPI app, plugs in routers
│   │   ├── core/
│   │   │   ├── config.py      # reads settings (secret key, DB URL, token expiry)
│   │   │   ├── database.py    # engine, session, Base class, get\\\\\\\\\\\\\\\_db dependency
│   │   │   ├── security.py    # hash/verify passwords, make/read JWTs
│   │   │   ├── dependencies.py# get\\\\\\\\\\\\\\\_current\\\\\\\\\\\\\\\_user, require\\\\\\\\\\\\\\\_admin
│   │   │   ├── errors.py      # our error types, mapped to HTTP codes
│   │   │   └── time.py        # one utc\\\\\\\\\\\\\\\_now() so tests can control "now"
│   │   ├── auth/              # router.py, schemas.py, service.py, models.py (User)
│   │   ├── events/            # router.py, schemas.py, service.py, models.py (Event)
│   │   └── bookings/          # router.py, schemas.py, service.py, models.py (Booking)
│   └── tests/
│       ├── conftest.py        # shared fixtures: fresh test DB, client, users, tokens
│       ├── unit/              # service-level tests (fast, no HTTP)
│       └── api/               # endpoint tests through TestClient
└── frontend/
    ├── package.json
    ├── vite.config.js         # Vite + Tailwind plugin + /api proxy to backend
    └── src/
        ├── main.jsx, App.jsx  # entry point and routes
        ├── index.css          # @import "tailwindcss";
        ├── api/client.js      # fetch wrapper that adds the token
        ├── context/AuthContext.jsx
        ├── components/        # EventCard, BookingModal, Filters, Navbar, ProtectedRoute
        └── pages/             # Login, Register, Events, MyBookings, Admin
```

### What the important files are for

|File|Plain-language purpose|
|-|-|
|`core/database.py`|Connects to `tickets.db` and hands each request its own session, closed afterwards|
|`core/security.py`|Turns a password into a one-way hash, and makes or checks login tokens|
|`core/dependencies.py`|Reusable gatekeepers: "must be logged in" and "must be admin"|
|`core/time.py`|A single place to ask "what time is it?", so tests can freeze time and check past-event rules|
|`\\\\\\\\\\\\\\\*/models.py`|Table definitions (columns, keys, constraints)|
|`\\\\\\\\\\\\\\\*/schemas.py`|What a valid request looks like and what a response contains|
|`\\\\\\\\\\\\\\\*/service.py`|The business rules; where most tests point|
|`\\\\\\\\\\\\\\\*/router.py`|Maps URLs to service calls and turns errors into HTTP responses|
|`tests/conftest.py`|Gives each test a clean, throwaway database so tests never affect each other|
|`scripts/create\\\\\\\\\\\\\\\_admin.py`|The only way to make an admin, so nobody can self-register as one|

## Data model and API

Three tables cover everything: users, events and bookings. A booking links one user to one event and copies the price at the moment of booking.

### Tables

|Table|Columns|Rules enforced by the database|
|-|-|-|
|`users`|id, name, email, hashed\_password, role (`user` or `admin`), created\_at|email unique|
|`events`|id, event\_code, name, venue, category, starts\_at (UTC), ticket\_price, seats\_available, created\_at|event\_code unique; seats\_available ≥ 0; ticket\_price ≥ 0|
|`bookings`|id, user\_id, event\_id, tickets, unit\_price, total\_price, status (`confirmed` or `cancelled`), booked\_at (UTC), cancelled\_at|tickets ≥ 1; foreign keys to users and events|

`unit\\\\\\\\\\\\\\\_price` is the price snapshot. If an admin later changes the event price, old bookings keep the price the user actually paid.

### Endpoints

|Method and path|Who|Success|Main errors|
|-|-|-|-|
|`POST /api/auth/register`|anyone|201 user (no password)|409 email taken, 422 invalid input|
|`POST /api/auth/login`|anyone|200 `{ access\\\\\\\\\\\\\\\_token, token\\\\\\\\\\\\\\\_type, user }`|401 wrong email or password|
|`GET /api/events`|logged in|200 upcoming events, soonest first|401|
|`GET /api/events/search?name=\\\\\\\\\\\\\\\&venue=\\\\\\\\\\\\\\\&category=\\\\\\\\\\\\\\\&date\\\\\\\\\\\\\\\_from=\\\\\\\\\\\\\\\&date\\\\\\\\\\\\\\\_to=\\\\\\\\\\\\\\\&min\\\\\\\\\\\\\\\_price=\\\\\\\\\\\\\\\&max\\\\\\\\\\\\\\\_price=`|logged in|200 matching upcoming events|401, 422 bad range|
|`POST /api/events`|admin|201 event|403, 409 duplicate code, 422|
|`PUT /api/events/{id}`|admin|200 event|403, 404, 409 duplicate code, 422|
|`DELETE /api/events/{id}`|admin|204|403, 404, 409 if confirmed bookings exist (proposed)|
|`POST /api/events/{id}/add-seats` body `{ "seats": 50 }`|admin|200 event|403, 404, 422|
|`POST /api/events/{id}/book` body `{ "tickets": 2 }`|logged in|201 booking|404, 409 not enough seats, 409 event started, 422 bad ticket count|
|`GET /api/bookings/me`|logged in|200 own bookings, newest first|401|
|`POST /api/bookings/{id}/cancel`|booking owner|200 booking with status `cancelled`|403 not yours, 404, 409 already cancelled, 409 event started|

FastAPI writes paths as `{id}`; the PDF's `:id` is the same idea. Every error returns JSON like `{ "detail": "Only 3 seats left for this event" }`, which covers the PDF's "clear error" rule.

Two small additions help the frontend: `GET /api/events/{id}` for an event's detail and `GET /api/auth/me` to restore the session after a page refresh. They are optional and do not replace any required endpoint.

## TDD roadmap

The build runs in 8 phases. Each phase ends with all tests green, a short recap of what you learned, and your approval before the next phase starts. Backend phases 1 to 5 are strict Red-Green-Refactor; the frontend comes after the API is fully tested.

### How every TDD step is committed

Each behaviour gets up to three commits, so the Red-Green-Refactor pattern is visible in `git log`:

1. `test: booking rejects 0 tickets (red)` — the new test only, run and seen failing.
2. `feat: validate ticket count on booking (green)` — the smallest code that makes it pass.
3. `refactor: move seat check into BookingService` — only when there is something to clean up.

Every AI-assisted commit ends with a short note on how AI helped, two empty lines, then `Co-authored-by: Claude <noreply@anthropic.com>`, matching the PDF's format. Test results in commit notes or the README are only ever copied from a real run.

### Phase 0: Setup (no app code)

1. Create the fresh repository and make the first commit (README stub, `.gitignore`, `prompts/`).
2. Create the Python virtual environment and install FastAPI, SQLAlchemy, pytest.
3. Write one tiny test that calls a health endpoint, watch it fail, make it pass. This proves the test setup works.
4. Add `conftest.py` with a throwaway test database per test.

### Phase 1: Authentication

1. Password hashing: a hash is not the plain password; verify accepts the right password and rejects a wrong one.
2. Register: 201 and no password in the response; duplicate email gives 409; bad email or short password gives 422.
3. New users always get role `user`, even if the request tries to send `role: admin`.
4. Login: correct details return a JWT; wrong password and unknown email both return the same 401 message.
5. Token check: no token, a garbage token and an expired token all give 401.
6. Admin guard: a `user` token on an admin-only test route gives 403; `create\\\\\\\\\\\\\\\_admin.py` makes an admin who passes.

### Phase 2: Event management

1. Admin creates an event; all fields come back with an ID.
2. Non-admin create gives 403; no token gives 401.
3. Duplicate event code on create gives 409 (and the check ignores case, e.g. `ROCK24` vs `rock24`, if you agree).
4. Validation: empty name, negative price, negative seats, unknown category, start time in the past give 422.
5. `GET /api/events` returns only upcoming events, soonest first, and requires login.
6. Update: changes fields; duplicate code on update gives 409; updating an event to keep its own code is allowed; 404 for a missing ID.
7. Delete: 204 then 404 on fetch; blocked with 409 if confirmed bookings exist (if you agree).
8. Add seats: `{ "seats": 50 }` increases seats; 0, negative and decimal values give 422; admin only.

### Phase 3: Search and filter

1. Name, venue and category match partially and ignore case.
2. Date range: `date\\\\\\\\\\\\\\\_from` and `date\\\\\\\\\\\\\\\_to` inclusive; `date\\\\\\\\\\\\\\\_from` after `date\\\\\\\\\\\\\\\_to` gives 422.
3. Price range: `min\\\\\\\\\\\\\\\_price` and `max\\\\\\\\\\\\\\\_price` inclusive; min above max gives 422.
4. Filters combine with AND; no filters returns all upcoming events; past events never appear.

### Phase 4: Booking

1. Booking 2 tickets creates a `confirmed` booking and lowers seats by 2.
2. Total price = ticket price × tickets, exact for prices like 199.99 × 3 = 599.97.
3. Price snapshot: change the event price after booking; the old booking keeps its price.
4. Ticket count 0, -1, 2.5, "2" and `true` give 422, and seats stay unchanged.
5. More tickets than seats gives 409, and seats stay unchanged; booking exactly the last seats works and leaves 0.
6. Booking a past or already-started event gives 409.
7. Missing event gives 404; no token gives 401.
8. Double-booking safety: the seat decrease is one conditional database update, so two requests for the last seat cannot both succeed. A test runs two bookings against one seat and expects one success and one 409.

### Phase 5: My bookings and cancellation

1. `GET /api/bookings/me` returns only my bookings, newest first, with event details.
2. Cancel my booking: status becomes `cancelled`, seats go back up by its tickets.
3. Cancelling someone else's booking gives 403 and changes nothing.
4. Cancelling twice gives 409 and seats are not restored twice.
5. Cancelling after the event started gives 409.
6. Missing booking gives 404.

After phase 5: a coverage run and a backend review before the frontend starts.

### Phase 6: Frontend

1. Vite + React + Tailwind skeleton, router, and the API client with a dev proxy to the backend.
2. Register and login pages, `AuthContext`, protected routes, logout.
3. Events dashboard: event cards, loading and empty states, responsive grid.
4. Search and filter bar using `/api/events/search`.
5. Book flow: choose ticket count, show total, success or error message; Book disabled when sold out or started.
6. My Bookings page: Cancel shown only on confirmed bookings for events not yet started.
7. Admin dashboard: create, edit, delete events and add seats, hidden from normal users.
8. A few component tests (Vitest + React Testing Library) for the Book button and Cancel button rules. The PDF stresses backend TDD, so this is a small, focused set.

### Phase 7: Delivery

1. Final full test run with coverage, saved to `docs/test-report/`.
2. Screenshots of each page into `docs/screenshots/`.
3. README: explanation, setup for backend and frontend, screenshots, test report link, and "My AI Usage" with tools, how they were used, and your reflection.
4. Export every AI session into `prompts/` unedited, redacting only credentials, personal info and local paths.
5. Make the repo public or create the bundle; optional deployment if time allows.

## Risks and edge cases

The two biggest risks are not code: an edited or incomplete `prompts/` folder, and a commit history that does not show Red-Green-Refactor. Both can cause rejection on their own, so they are handled from day one.

### Technical risks

|Risk|Why it matters|Plan|
|-|-|-|
|Double booking|Two users read "1 seat left" at once and both book|Decrease seats with one conditional update: `UPDATE events SET seats\\\\\\\\\\\\\\\_available = seats\\\\\\\\\\\\\\\_available - :n WHERE id = :id AND seats\\\\\\\\\\\\\\\_available >= :n`. If no row changed, reject with 409. Insert the booking in the same transaction. SQLite has no row locks (`SELECT ... FOR UPDATE`), so this pattern is the safe choice|
|Double cancel|Two cancel clicks restore seats twice|Same idea: `UPDATE bookings SET status='cancelled' WHERE id=:id AND status='confirmed'`, and restore seats only if that changed a row|
|Time zones|SQLite stores dates as plain text without a zone; mixing local and UTC times makes "has the event started?" wrong|Store and compare everything in UTC. The API accepts and returns ISO 8601 times with an offset. React shows local time. One `utc\\\\\\\\\\\\\\\_now()` helper is used everywhere so tests can fake the clock|
|Money rounding|Floats give 0.1 + 0.2 = 0.30000000000000004|Use Python `Decimal` and a `Numeric(10, 2)` column; test 199.99 × 3 = 599.97 exactly. SQLAlchemy warns that SQLite has no native decimal, so we confirm in a test that values round-trip exactly|
|Price snapshot|Editing a price must not change past bookings|Copy `unit\\\\\\\\\\\\\\\_price` into the booking row and compute `total\\\\\\\\\\\\\\\_price` once at booking time|
|Ticket count tricks|Pydantic quietly turns `"2"` or `2.0` into 2 unless told to be strict|Use a strict integer with a minimum of 1 and test 0, -1, 2.5, "2", `true` and missing|
|Seats changing after a failed request|The PDF says seats must not change on a rejected booking|Every rejection test also re-reads the event and asserts seats are unchanged|
|Event code case and spaces|`ROCK24` and `rock24 ` look different to the database|Trim and uppercase codes before saving (proposed)|
|Deleting an event with bookings|Users would lose their booking history|Block delete with 409 while confirmed bookings exist (proposed)|
|Admin creation|The PDF never says how admins are made; letting anyone register as admin is a security hole|`role` is never accepted from the register request; `scripts/create\\\\\\\\\\\\\\\_admin.py` creates admins|
|JWT secret leaks|A committed secret lets anyone forge admin tokens|Secret comes from `.env`, which is git-ignored; `.env.example` has a placeholder|
|Test isolation|Tests that share a database pass or fail depending on order|Fresh database per test via a `conftest.py` fixture|
|CORS and ports|React on port 5173 calling FastAPI on port 8000 is blocked by the browser by default|Use the Vite dev proxy for `/api`, plus a CORS setting for local origins|
|Past-event boundary|"Already started" at the exact start second is ambiguous|Booking and cancelling allowed only while `now < starts\\\\\\\\\\\\\\\_at`|

### Process risks

|Risk|Plan|
|-|-|
|`prompts/` must hold every session, unedited, in the tool's own export format|We confirm how to export these Claude conversations (export file or public share links) in Phase 0, before much history builds up. Nothing in it gets summarised or reformatted|
|Red-Green-Refactor must show in the history(mandtory)|The commit convention in the roadmap: a failing-test commit before each green commit|
|First commit must be dated after you got the assessment|The repo is created fresh in Phase 0; nothing is copied in from elsewhere|
|Co-author format|Message, two empty lines, then the trailer, exactly as the PDF shows|
|Beginner overload|One small step at a time, with a plain-language explanation before moving on|

## Decisions needed before Phase 0

Implementation starts once you confirm the plan. Each item below has a recommendation; say yes to all, or name the ones you want changed.NOTE - Never add Claude or any AI identity to the repository's contributors or commit attribution. Do not include `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, `Claude-Session:`, session URLs, or any other AI-related attribution in commit messages, pull requests, or Git metadata. All commits must use my existing configured Git author identity, with no Claude attribution.

|#|Decision|Recommendation|
|-|-|-|
|1|Where the code lives|git repo|
|2|How admins are created|A `create\\\\\\\\\\\\\\\_admin.py` script only; registration always makes normal users|
|3|Deleting an event that has confirmed bookings|Reject with 409|
|4|Event code matching|Trim spaces and treat codes case-insensitively|
|5|Events created in the past|Reject with 422|
|6|Extra helper endpoints `GET /api/events/{id}` and `GET /api/auth/me`|Add them; they do not replace any required endpoint|
|7|Frontend tests|A small Vitest set for the Book and Cancel button rules|
|8|How we work each step|I explain the test, you see it fail, I add the minimum code, you run it green, then we commit. You approve each phase before the next|
|9|`prompts/` export|We settle the export method for these Claude conversations in Phase 0 and add sessions as we go|



