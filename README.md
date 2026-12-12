# Stub: Event Ticket Booking System

[![CI](https://github.com/Rajat6110/event-booking-tdd-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Rajat6110/event-booking-tdd-system/actions/workflows/ci.yml)

A full-stack ticket booking app for concerts, conferences, sports and theatre, built with strict test-driven development (Red → Green → Refactor).

Fans register, browse and search upcoming events, book tickets and cancel them until the event starts. Admins create, edit and delete events and add seats. The backend enforces every rule, including concurrency: two people can't buy the last seat, and a booking can't be cancelled twice.

**Live demo:** https://stub-event-booking-bsdm.onrender.com (free plan, so the first load after idle takes about a minute)

![Discover page](docs/screenshots/discover.webp)

- **Backend:** Python 3.13, FastAPI, SQLAlchemy 2, SQLite, JWT (PyJWT), Argon2 password hashing (pwdlib), pytest
- **Frontend:** React 19, Vite, Tailwind CSS 4, React Router, Motion, Vitest + React Testing Library, Playwright
- **Tests:** 165 backend, 105 frontend, 6 end-to-end, all passing. Backend coverage 99%, frontend 96% of lines. See the [test report](docs/test-report.md).

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Run it locally](#run-it-locally)
- [Running the tests](#running-the-tests)
- [API](#api)
- [Project structure](#project-structure)
- [How it was built](#how-it-was-built)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [My AI Usage](#my-ai-usage)

## Features

**For everyone (login required)**
- Register and log in. The session is restored on reload, and an expired token logs you out with a note.
- Discover upcoming events, soonest first. Search by name and venue or city, filter by category, date range and price range. The search runs on the backend (`/api/events/search`).
- Event page with a quantity stepper, a live total in rupees, and a confirmation once booked.
- The Book button is disabled for sold-out events and events that have started, and invalid quantities (0, negative, fractions, text, more than the seats left) can't be submitted.
- My bookings: every booking with its status. Cancel is offered only for confirmed bookings of events that haven't started.

**For admins**
- Create, edit and delete events, and add seats, with field-level validation messages.
- An event with confirmed bookings can't be deleted. Cancelled bookings are removed with it.
- Normal users never see the admin link, and the admin page sends them back to Discover. The backend refuses admin calls from them with 403.

**Experience**
- A short branded intro once per browser session, page transitions, scroll reveals, and a printed-ticket booking confirmation. All of it respects the reduced-motion setting.
- Responsive from 375 px phones to wide desktops, keyboard accessible, with real event photography (credits in `frontend/public/images/CREDITS.md`).

## Screenshots

| | |
|-|-|
| ![Intro](docs/screenshots/intro.webp) Intro, once per session | ![Login](docs/screenshots/login.webp) Log in |
| ![Register validation](docs/screenshots/register-validation.webp) Register, with validation | ![Discover](docs/screenshots/discover.webp) Discover |
| ![Filtered](docs/screenshots/discover-filtered.webp) Search and filters | ![No results](docs/screenshots/discover-empty.webp) No results |
| ![Event detail](docs/screenshots/event-detail.webp) Event page with live total | ![Confirmed](docs/screenshots/booking-confirmed.webp) Booking confirmed |
| ![My bookings](docs/screenshots/my-bookings.webp) My bookings | ![Admin](docs/screenshots/admin.webp) Admin: manage events |
| ![Admin validation](docs/screenshots/admin-validation.webp) Admin form validation | ![Add seats](docs/screenshots/admin-add-seats.webp) Add seats |
| ![Delete blocked](docs/screenshots/admin-delete-blocked.webp) Delete refused: confirmed bookings | |

Mobile:

| | | | |
|-|-|-|-|
| ![Mobile login](docs/screenshots/mobile-login.webp) | ![Mobile discover](docs/screenshots/mobile-discover.webp) | ![Mobile event](docs/screenshots/mobile-event-detail.webp) | ![Mobile bookings](docs/screenshots/mobile-my-bookings.webp) |

## Run it locally

You need Python 3.13 and Node.js 22 (Node 20.19+ also works).

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env               # Windows: copy .env.example .env
# Put a long random value in JWT_SECRET_KEY, for example:
python -c "import secrets; print(secrets.token_hex(32))"

# Create an admin (registration only ever creates normal users)
python -m scripts.create_admin --name "Site Admin" --email admin@example.com --password "a-strong-password"

# Optional: add 12 sample events across India
python -m scripts.seed_demo

uvicorn app.main:app --reload      # http://127.0.0.1:8000, docs at /docs
```

Settings (from `backend/.env` or environment variables):

| Variable | Required | Default | Meaning |
|-|-|-|-|
| `JWT_SECRET_KEY` | Yes | none | Secret used to sign login tokens. At least 32 characters. |
| `DATABASE_URL` | No | `sqlite:///./tickets.db` | SQLAlchemy database URL |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `60` | How long a login lasts |
| `FRONTEND_DIST` | No | not set | Path to `frontend/dist`. When set, the API also serves the built React app (used for deployment). |

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

The Vite dev server forwards `/api` to `http://127.0.0.1:8000`, so start the backend first. No CORS setup is needed.

## Running the tests

```bash
# Backend (from backend/, virtual environment active)
pytest                                              # 165 tests
pytest --cov=app --cov-branch --cov-report=term-missing

# Frontend (from frontend/)
npm test                                            # 105 tests
npm run coverage

# End-to-end: starts the real backend on a fresh database and serves the build
npm run build
npm run e2e                                         # 6 tests, needs backend/.venv
```

Full results and coverage tables: [docs/test-report.md](docs/test-report.md).

## API

All routes are under `/api`. Everything except register, login and health needs `Authorization: Bearer <token>`.

| Method | Path | Who | What it does |
|-|-|-|-|
| POST | `/api/auth/register` | anyone | Create a user account (`name`, `email`, `password` of 8+ characters) |
| POST | `/api/auth/login` | anyone | Returns `access_token` and the user |
| GET | `/api/auth/me` | logged in | The current user |
| GET | `/api/events` | logged in | Upcoming events, soonest first |
| GET | `/api/events/search` | logged in | Filters: `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| GET | `/api/events/{id}` | logged in | One event |
| POST | `/api/events` | admin | Create an event |
| PUT | `/api/events/{id}` | admin | Update an event |
| DELETE | `/api/events/{id}` | admin | Delete an event (409 if it has confirmed bookings) |
| POST | `/api/events/{id}/add-seats` | admin | Add seats (`seats` is a whole number above 0) |
| POST | `/api/events/{id}/book` | logged in | Book tickets (`tickets`). 409 if not enough seats or the event has started |
| GET | `/api/bookings/me` | logged in | Your bookings, newest first |
| POST | `/api/bookings/{id}/cancel` | owner | Cancel a booking. 403 if not yours, 409 if already cancelled or started |
| GET | `/api/health` | anyone | Health check |

Errors are JSON `{"detail": "..."}`. Validation errors (422) list each field.

## Project structure

```
backend/
  app/
    auth/        models, schemas, service, router   (users, login, JWT)
    events/      models, schemas, service, router   (events, search, seats)
    bookings/    models, schemas, service, router   (book, cancel, my bookings)
    core/        config, database, security, dependencies, errors, time, frontend
    main.py      app, error handler, routers
  scripts/       create_admin.py, seed_demo.py
  tests/         api/ (HTTP tests), unit/ (models, services, concurrency)
frontend/
  src/
    api/         fetch wrapper (token, errors) and one module per resource
    context/     AuthContext: session restore, login, logout, 401 handling
    components/  EventCard, BookingPanel, BookingCard, RouteGuards, Intro, ...
    pages/       Login, Register, Discover, EventDetail, MyBookings, Admin
    lib/         money (paise maths), dates, booking rules, filters, form rules
  e2e/           Playwright tests
docs/            test report, screenshots, and phases/ (plan and log for every phase)
prompts/         AI session transcript
Dockerfile, render.yaml   one-service deployment
```

Each backend feature has the same layers: the router only handles HTTP, the service holds the rules, and the schemas validate input. Seat updates and cancellations use a single conditional `UPDATE`, so two requests can't both take the last seat or cancel the same booking.

## How it was built

Every feature followed Red → Green → Refactor, and the commit history shows it: a `test: ... (red)` commit with failing tests, a `feat: ... (green)` commit that makes them pass, then a `refactor:` commit when the code needed tidying. The history has 36 red commits, 36 green commits and 13 refactor commits. Tests were only ever reported as failing or passing after an actual run. The plan and the full red/green log for every phase are in [`docs/phases/`](docs/phases/).

## Deployment

The app deploys as one Render web service from `render.yaml`. The Docker image builds the frontend, then runs FastAPI, which serves both the API and the React app.

1. In Render, choose **New → Blueprint** and connect this repository.
2. Enter `ADMIN_EMAIL` and `ADMIN_PASSWORD` when asked. `JWT_SECRET_KEY` is generated for you.
3. Deploy. The health check is `/api/health`.

It runs on Render's free plan, so it sleeps after 15 idle minutes (the first request takes about a minute), and the SQLite file starts empty on every start. `scripts/seed_demo.py` runs on each start to recreate the admin and the demo events, so the demo always opens with clean data, and bookings made there don't last.

### CI/CD

Every push to `main` and every pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on GitHub Actions:

| Job | What it runs |
|---|---|
| Backend tests | `pytest` with branch coverage |
| Frontend | `oxlint`, Vitest with coverage, production build |
| End-to-end | Playwright against the real backend serving the built app (after the two jobs above pass) |
| Docker | builds the same image Render deploys |

Render auto-deploys `main` only after these checks pass (`autoDeployTrigger: checksPass` in `render.yaml`), so a failing commit never reaches the live demo.

Live demo: **https://stub-event-booking-bsdm.onrender.com**. If it has been idle, the first page load takes about a minute while the service wakes up.

## Known limitations

- **Demo data resets** on the hosted free plan, as described above. Running locally keeps everything in `tickets.db`.
- **Login tokens are kept in localStorage**, so a cross-site scripting bug could expose them. There is no refresh token, so you log in again after 60 minutes.
- **Admins see upcoming events only**, because `GET /api/events` returns upcoming events. Past events stay in the database with their bookings.
- **`create_admin` doesn't enforce the 8-character password minimum** that registration has.
- **Two registrations with the same email at the same instant** can return a 500 instead of a 409. The unique index still stops the duplicate account.
- **Events have no image field**, so the frontend picks a bundled photo by category.
- **No seat maps, payments or e-tickets.** The API sells general admission only.

## My AI Usage

### Tools

- **Claude (Anthropic), model Claude Opus 5.5**, used through Claude Code in a claude.ai project with access to this repository, a Linux container, a terminal and a headless browser.

### How I used it

- **Planning.** I gave Claude the assessment brief and my architecture notes. It wrote a requirements and TDD roadmap, cross-checked it against the brief, listed gaps and risks, and proposed each phase for my approval before any code was written.
- **Writing tests and code, one phase at a time.** For each phase Claude wrote the failing tests first, showed me the real failing output, wrote the implementation, showed the passing output, then refactored. I reviewed and approved each phase before the next one started, and I set the commit rules (three commits per phase: red, green, refactor).
- **Finding bugs.** Claude's tests found real problems that I then had it fix test-first: a race that allowed double-booking and double-cancelling (fixed with conditional updates and threaded tests), a login timing leak for unknown emails, a post-login redirect race, and an accessibility bug in the hero headline.
- **Frontend design.** Claude proposed the "Stub" paper-ticket design (palette, fonts, the perforated ticket card, motion), found and credited real photos, and checked every page in a headless browser at phone, tablet and desktop widths.
- **Verification and delivery.** Claude ran the backend and frontend against each other, wrote the end-to-end suite, built and ran the Docker image, and wrote the first drafts of this README and the test report from real test runs.

### Commit attribution

For the commits up to and including `a17de7b`, I chose not to add an AI co-author trailer and to disclose AI use here instead. From commit `92d94ba` onwards, every AI-assisted commit ends with two empty lines and `Co-authored-by: Claude <noreply@anthropic.com>`, as the assessment asks. I didn't rewrite the earlier history to add trailers. Nearly every commit in this repository was AI-assisted.

### Reflection

Working with an AI pair kept the TDD discipline strict instead of loosening it. Every step had to show a real failing run before code was written, which made the history easy to review and caught bugs I wouldn't have thought to test for, such as the concurrency races. The biggest gains were speed on boilerplate (schemas, fixtures, the API client) and breadth of checking (browser runs at three widths, error states, reduced motion). The cost was review time: I had to read every phase carefully and push back on scope, commit grouping and design choices, because the AI will happily do more than was asked. My own work was deciding what to build, setting the rules, approving each phase and judging the result.

### Prompts

The full AI conversation is in [`prompts/prompts.md`](prompts/prompts.md). The claude.ai project used for this work had no session export, so the file was compiled from the project's message record: every message, word for word and in time order. Only emails, private links, account ids and local paths are redacted, and the file's header explains exactly what was left out.
