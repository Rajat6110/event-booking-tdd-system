# Phase 7 review and delivery plan

Dec 13, 2026

## Where things stand

The backend is finished, with 155 tests passing and 99% branch coverage. The only lines not covered are the production database session in `app/core/database.py` lines 38-42. The frontend has 55 tests passing, and every flow was checked in a real browser against the real backend. The repository has 88 commits on `main`. The 3 newest, from the animation pass, are only on this machine until you say push.

The roadmap lists these mandatory deliverables: a README (what the project is, how to set it up, screenshots, and My AI Usage), a test report, and a `prompts/` folder holding every AI session exactly as exported. A deployed app is optional.

## Code review findings

| # | Finding | Severity | Proposed action |
| --- | --- | --- | --- |
| 1 | `prompts/` holds only `.gitkeep`. The roadmap says a missing or edited prompts folder can get the submission rejected. | Blocker | You export the Claude sessions. I can't export them from here. I add the files unedited. |
| 2 | Frontend line coverage is 33%. The booking rules, the API client and route guards are tested, but the pages, auth context, filters and admin form rules have no automated tests. They were only checked in the browser. | High | Add unit tests for `lib/filters`, `lib/eventForm` and `AuthContext` (session restore and expiry), page tests for Login, Register, My bookings and Admin with a mocked `fetch`, and commit the Playwright browser checks as an e2e suite. Target about 75%. These tests are written after the code, so the report will call them characterization tests, not red-green. |
| 3 | Opening `/events/abc` gets a 422 from the backend, and the page shows "Please fix the highlighted fields" instead of "Event not found". | Low | Treat a 422 on the detail page as not found. Test first. |
| 4 | The backend has no CORS and no static file serving. That is fine for local development because of the Vite proxy. Hosting the frontend on a different domain needs one of the two. | Deploy only | Pick in the deployment decision below. |
| 5 | Two backend gaps were skipped at your request: `create_admin` doesn't enforce the password minimum, and two registrations with the same email at the same moment can return a 500 instead of a 409. | Low | Leave as is and list them under known limitations in the README. |
| 6 | The JWT is stored in localStorage, so a cross-site scripting bug could expose it. There is no refresh token, and sessions expire after 60 minutes. | Accepted | List it under known limitations. |
| 7 | The root README is still a stub. | Required | Write it, see below. |
| 8 | Commits before the animation pass have no AI co-author trailer, because of the earlier decision to disclose in the README instead. The 3 newest commits have the trailer. | Required | Say so plainly in My AI Usage. History is not rewritten. |

## Coverage now

| Suite | Result | Coverage |
| --- | --- | --- |
| Backend, pytest | 155 passed | 99% statements and branches |
| Frontend, Vitest | 55 passed in 9 files | 33% lines, 29% branches |

## Proposed Phase 7 steps

1. Fix finding 3, test first.
2. Add the frontend tests from finding 2 and the e2e suite, then rerun coverage.
3. Write the test report at `docs/test-report.md`, copied from real runs: both suites, coverage tables, and the browser checks.
4. Take screenshots of every major page at desktop and mobile into `docs/screenshots/`: login, register, Discover, filters and empty state, event detail, booking confirmation, My bookings, admin, the admin dialogs, and the intro.
5. Write the README: what the project is, the tech stack, the architecture, setup for the backend (venv, `.env`, `create_admin`) and the frontend, how to run the tests, the API table, screenshots, known limitations, and My AI Usage (which tools, how they were used, and a reflection).
6. Check `prompts/` against the rules once you have exported the sessions.
7. Verify the repository: every commit is authored by Rajat6110, the red, green and refactor commits are in order, there are no session URLs, and the trailer is on the newest commits.
8. Deploy, if you choose to.

The commit pattern is the same as before: `test:` (red), then `feat:` (green), then `refactor:` or `docs:`. Every commit gets the two-line message, two empty lines and the Claude trailer.

## Decisions needed from you

**Deployment.** My recommendation is one service, where FastAPI also serves the built frontend. That means a small backend change with a test: mount `frontend/dist` and fall back to `index.html`. It would run on a host with a persistent disk for the SQLite file, such as Render or Railway, and you would need to connect an account. The other options are to deploy the two halves separately and add CORS, or to skip deployment, since it's optional.

**prompts/.** Please export every Claude session for this project, as share links or export files, and upload them here. I'll add them byte for byte. The only things I'll remove are credentials, emails and local paths, and the README will say what was removed.
