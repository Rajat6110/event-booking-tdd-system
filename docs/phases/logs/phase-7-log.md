# Phase 7: Final delivery log

## Red

- `backend/tests/unit/test_frontend_serving.py`: FastAPI can serve the built React app (root, client routes for refresh, built files, API routes win, unknown /api paths stay JSON 404, no path traversal, off by default).
- `frontend/src/pages/EventDetailPage.test.jsx`: an unknown id (404) and a non-numeric id (422) both show "Event not found". The 404 case already passes (guard); the 422 case is the bug.

```
$ pytest tests/unit/test_frontend_serving.py
=========================== short test summary info ============================
ERROR tests/unit/test_frontend_serving.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
=============================== 1 error in 0.08s ===============================
```

```
$ npx vitest run src/pages

 RUN  v5.1.2 frontend

 ❯ src/pages/EventDetailPage.test.jsx (2 tests | 1 failed) 1093ms
   ❯ EventDetailPage (2)
     × says the event was not found for an id that is not a number 1008ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/pages/EventDetailPage.test.jsx > EventDetailPage > says the event was not found for an id that is not a number
TestingLibraryElementError: Unable to find role="heading" and name "Event not found"

Ignored nodes: comments, script, style
<body>
  <div>
    <main
      class="mx-auto max-w-3xl px-4 py-16 sm:px-6"
    >
      <div
        class="rounded-[6px] bg-card px-6 py-12 text-center shadow-sm"
        role="alert"
      >
        <h2
          class="font-display text-3xl font-extrabold"
        >
          Couldn’t load this
        </h2>
        <p
          class="mx-auto mt-2 max-w-md text-muted"
        >
          Please fix the highlighted fields
        </p>
        <button
          class="btn-outline mt-6"
          type="button"
        >
          Try again
        </button>
      </div>
    </main>
  </div>
</body>

Ignored nodes: comments, script, style
<body>
  <div>
    <main
      class="mx-auto max-w-3xl px-4 py-16 sm:px-6"
    >
      <div
        class="rounded-[6px] bg-card px-6 py-12 text-center shadow-sm"
        role="alert"
      >
        <h2
          class="font-display text-3xl font-extrabold"
        >
          Couldn’t load this
        </h2>
        <p
          class="mx-auto mt-2 max-w-md text-muted"
        >
          Please fix the highlighted fields
        </p>
        <button
          class="btn-outline mt-6"
          type="button"
        >
          Try again
        </button>
      </div>
    </main>
  </div>
</body>
 ❯ waitForWrapper node_modules/@testing-library/dom/dist/wait-for.js:163:27
 ❯ node_modules/@testing-library/dom/dist/query-helpers.js:86:33
 ❯ src/pages/EventDetailPage.test.jsx:27:25
     25|     openEvent('/events/abc', 422, { detail: [{ loc: ['path', 'event_id…
     26|
     27|     expect(await screen.findByRole('heading', { name: 'Event not found…
       |                         ^
     28|     expect(screen.queryByText('Please fix the highlighted fields')).no…
     29|   })

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
   Start at  19:29:22
   Duration  2.08s (tests 56%, environment 26%, setup 11%, import 4%, transform 3%)

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  10 passed (10)
      Tests  57 passed (57)
   Start at  19:29:41
   Duration  4.62s (environment 57%, setup 26%, tests 11%, import 4%, transform 3%)

Environment  jsdom was created 10 times · 6.30s total, 57% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

Demo seed for the hosted app (free plan wipes SQLite on restart): `backend/tests/unit/test_seed_demo.py`.
```
$ pytest tests/unit/test_seed_demo.py
collected 0 items / 1 error
ImportError while importing test module 'backend/tests/unit/test_seed_demo.py'.
E   ModuleNotFoundError: No module named 'scripts.seed_demo'
```

## Green: frontend serving, demo seed, detail 422

All 10 new backend tests and the 422 page test pass; image built with Docker (sandbox CA injected only for the local build, not in the committed Dockerfile) and run like Render (`PORT=10000`): `/`, `/events/7`, built files and `/api/health` served; unknown `/api` paths stay JSON 404; the full browser flow passed against the container, and a restart left the seeded data intact (seed is idempotent).

## Coverage tests and e2e

Tests added after the code (characterization) for lib/filters, lib/eventForm, AuthProvider, Login, Register, Discover, event detail booking, My bookings, Admin, Navbar and NotFound, plus a Playwright suite (`npm run e2e`) that runs the real backend serving the built app.

One of them failed for a real reason: the Discover hero headline is split into animated lines, so its accessible name read "Midnight RagasLive". Fixed with an `aria-label`, committed as its own green step. 104 of 105 pass without the fix; 105 with it.

## Docs

README (setup, API, structure, deployment, limitations, My AI Usage) and `docs/test-report.md` from real runs: backend 165 passed, 99% of app; frontend 105 passed, 96.1% lines; e2e 6 passed. 17 screenshots in `docs/screenshots/` (WebP, 920 KB total) taken from the Docker image run like Render.

## Repository verification

- 93 commits, all authored and committed by Rajat6110.
- No session URLs, `Claude-Session` lines or secrets in any commit message or tracked file; no `.env` or `.db` tracked.
- Every commit from `92d94ba` on (8) ends with two empty lines and `Co-authored-by: Claude <noreply@anthropic.com>`; the 85 before it have no trailer, by the earlier decision, disclosed in the README.
- 36 red, 36 green, 13 refactor commits.
