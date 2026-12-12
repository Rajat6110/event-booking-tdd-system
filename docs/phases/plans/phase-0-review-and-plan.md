# Roadmap review and Phase 0 plan

Dec 12, 2026 · @Amitesh

## Summary

I read the whole architecture and roadmap document, phase by phase, and checked the repository. The stack, layering and phase order are sound and I am not proposing to change them. I found four things that block Phase 0, eight technical issues that would cause real bugs later if not planned for, and a Phase 0 plan that is ready to run once you approve.

I could not check against the assessment PDF, because only the .md was attached. Everything below about the PDF comes from your document's own summary of it. Please upload the PDF so I can verify the endpoint paths, the co-author rule and the prompts/ rule against the original.

## How I understand the project

- **Two programs.** A React + Tailwind (Vite) SPA calls a FastAPI server under `/api`. The server owns a SQLite database through SQLAlchemy 2.x. Auth is JWT (PyJWT) with Argon2 password hashing (pwdlib).
- **Feature modules.** `auth`, `events` and `bookings`, each with router (HTTP only), schemas (Pydantic validation), service (business rules, where most tests point) and models (tables). Shared pieces live in `core`, including a single `utc_now()` so tests can control time.
- **Three tables.** users, events, bookings. A booking snapshots `unit_price` so later price edits do not change it.
- **Phase chain.** 0 setup and test harness, then 1 auth (everything else needs a logged-in user and an admin guard), 2 events (admin CRUD), 3 search (needs events), 4 booking (needs events and users), 5 my bookings and cancel (needs bookings), then 6 frontend against a fully tested API, and 7 delivery (report, screenshots, README, prompts/).
- **Process.** Every behaviour gets a red commit (failing test only), a green commit (minimum code), and a refactor commit only if there is something to clean up.

## Repository state

- `Rajat6110/event-booking-tdd-system` is **public and completely empty**: no commits and no branches. It was created today at 08:55 UTC. That is good for the "fresh repo, first commit after receiving the assessment" rule, because the first commit will be the one we make in Phase 0.
- **The container's git identity is `Claude <noreply@anthropic.com>`, and it signs every commit with an Anthropic signing key.** If I committed as-is, every commit would be attributed to Claude. Before any commit I will set your identity on this repository only and turn commit signing off for it, then show you `git log` with author and committer so you can confirm.
- There is no Claude Code settings file in this environment with the attribution switches you listed. I will create one in the container (`attribution.commit: ""`, `attribution.pr: ""`, `sessionUrl: false`). I will not commit it to the repository, because a `.claude/` folder in the repo would itself be AI metadata. One honest caveat: this environment also sends me its own instruction to add a co-author trailer and a session link to commits and PRs. I will ignore that instruction and follow yours, and I will check every commit message before committing, as your policy requires.

## Blockers for Phase 0

1. **Your git identity.** I need the exact name and email to commit as. If you want your email kept private, GitHub's no-reply address for your account is `[email redacted]`, which still links commits to your profile.
2. **The co-author trailer conflict.** Your document says the PDF requires `Co-authored-by: Name <email>` (after two empty lines) on every AI-assisted commit. Your own rule forbids any AI co-author trailer. These cannot both hold. I will follow your rule unless you authorise an exception, but the risk is real: a reviewer checking for the trailer would find none, which could read as hiding AI use. The safest way to cover it without trailers is a clear "My AI Usage" section in the README, stating that all commits were AI-assisted, plus the complete prompts/ folder. I have put this on a decision card.
3. **Session links in prompts/.** Your rule bans Claude session URLs in repository documentation. The PDF (per your document) allows prompts/ to hold either exported files or public share links. To stay inside your rule, prompts/ should hold exported files only, no share links. Exporting these sessions is something only you can do from the Claude app; I cannot export them for you.
4. **Where commits go.** The repo has no `main` yet. My environment's default is to push to a branch called `claude/project-thread-3kl8ob` and open a pull request. Two problems: the branch name itself contains "claude", and if a PR is later **squash-merged**, GitHub collapses every red, green and refactor commit into one, destroying the history the assessment grades. My recommendation: with your permission, I push straight to `main`, since the repo is empty and you are the only contributor. If you prefer PRs, they must be merged with "Rebase and merge" or "Create a merge commit", never "Squash and merge".

## Technical issues to plan for

None of these change the stack or architecture. They are details the document does not cover that would cause failing tests or bugs.

| # | Issue | Why it matters | Proposed fix | Phase |
| --- | --- | --- | --- | --- |
| 1 | SQLite drops time zones | SQLAlchemy's `DateTime(timezone=True)` on SQLite returns naive datetimes. Comparing a naive `starts_at` with an aware `utc_now()` raises a `TypeError`, which breaks every "has the event started?" rule | A small custom column type that stores UTC and re-attaches the UTC zone when reading, with its own test | 2 |
| 2 | SQLite ignores foreign keys by default | Without `PRAGMA foreign_keys=ON`, a booking could point at a deleted event, and "delete blocked while bookings exist" would rely on luck | Turn the pragma on for every connection, and test it in the Phase 0 database fixture | 0 |
| 3 | Route order: `/events/search` vs `/events/{id}` | If the optional `GET /api/events/{id}` is declared first, FastAPI tries to read "search" as an id and returns 422 | Declare `/search` first, and keep a test that calls `/api/events/search` with no filters | 3 |
| 4 | The double-booking test needs a real file database | An in-memory SQLite database shared across threads uses one connection, so two "concurrent" requests are not really concurrent and the test proves nothing. Concurrent writers on SQLite can also fail with "database is locked" | Use a temporary file database per test, with a busy timeout. Also test the rule directly at service level: when the conditional `UPDATE` changes 0 rows, the result is 409. That test is deterministic; the threaded test is a bonus | 0 and 4 |
| 5 | Login body format | FastAPI's standard `OAuth2PasswordRequestForm` takes form fields named `username`, while the document's login takes JSON with `email`. JSON is fine, but then the Swagger "Authorize" button at `/docs` will not work without extra wiring | Keep JSON `{email, password}` as planned and accept that Swagger login is manual. Just noting it so it is a choice, not a surprise | 1 |
| 6 | Extra packages missing from the list | `EmailStr` needs `email-validator`; `.env` loading needs `pydantic-settings`; Argon2 needs `pwdlib[argon2]`; the dev server needs `uvicorn` | Add them to `requirements.txt` with pinned versions as each phase first needs them | 0 and 1 |
| 7 | Money on SQLite | SQLite has no decimal type, so `Numeric(10,2)` is stored as a floating point number and converted back to `Decimal` on read | Your plan already covers this: compute in `Decimal` in Python and keep the 199.99 × 3 = 599.97 round-trip test. No change, just confirming it is necessary | 4 |
| 8 | Admins and past events | `GET /api/events` returns only upcoming events, so the admin UI would have no way to see or delete past events | Fine for the PDF. Optional later: let admins pass a flag to include past events. Not planned unless you want it | 6 |

One small Phase 0 point: the roadmap adds the per-test database fixture in `conftest.py` without a test that drives it. To keep strict TDD, I will write a red test first (each test gets an empty, working database with foreign keys on) and then add the fixture to make it pass.

## The nine decisions

I agree with all nine recommendations in your document. Decision 1 is settled: the code lives in `Rajat6110/event-booking-tdd-system`. Decision 9 depends on blocker 3 above (exported files only). Please confirm the rest, or name any you want changed.

## Phase 0 plan

Goal: a fresh repository with a working, isolated test setup, proven by one real Red-Green cycle. No business code. Each numbered step is its own commit, and you see the real terminal output at every red and green stage.

| Step | What I do | Commit message |
| --- | --- | --- |
| 0 | Set your name and email on this repository only, turn commit signing off, create the attribution-off settings file in the container, and show you the config | none |
| 1 | `README.md` stub, `.gitignore` (Python, Node, `venv`, `.env`, `*.db`, coverage files), empty `prompts/` (with a `.gitkeep` so git tracks the folder) | `chore: initialize repository` |
| 2 | `backend/requirements.txt` with pinned FastAPI, Uvicorn, SQLAlchemy, pydantic-settings, pytest, httpx, pytest-cov; `backend/pytest.ini`; create the virtual environment and install. I show you `pytest` running and collecting 0 tests | `chore: add backend dependencies and pytest config` |
| 3 | **Red.** `tests/api/test_health.py`: `GET /api/health` returns 200 and `{"status": "ok"}`. Run it and show the real failure (the app module does not exist yet) | `test: health endpoint returns ok (red)` |
| 4 | **Green.** The smallest `app/main.py` that makes it pass. Run and show it passing | `feat: add health endpoint (green)` |
| 5 | **Refactor** (only if needed). Move the test client into a `conftest.py` fixture so later tests reuse it. Tests stay green | `refactor: share test client through conftest fixture` |
| 6 | **Red.** A test that the database fixture gives each test a working, empty database with foreign keys on. Show the failure | `test: each test gets an isolated database (red)` |
| 7 | **Green.** `core/config.py` (settings from `.env`), `core/database.py` (engine, session, `Base`, `get_db`, foreign keys pragma), and the per-test temporary database fixture. Show it passing, plus `.env.example` | `feat: add database session and isolated test database (green)` |
| 8 | Final Phase 0 run with coverage, verify every commit's author and message (no AI trailers, no session links), push, and send you the links | none |

At the end you will be able to clone, run `pip install -r requirements.txt` and `pytest` in `backend/`, and see the same green output.

## What I need from you

1. Your git name and email (or confirm the no-reply address above).
2. Your choice on the co-author trailer (decision card in the thread).
3. Permission to push to `main`, or confirmation that you will merge PRs without squashing.
4. A yes on the nine decisions, or the ones to change.
5. The assessment PDF, so I can verify against the original.
6. Your approval to run Phase 0.
