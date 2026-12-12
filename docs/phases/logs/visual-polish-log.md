# Visual polish log (before Phase 7)

## Red: intro animation tests

`src/components/Intro.test.jsx`: plays once per browser session over the already-rendered app, removes itself after about 2 s, can be skipped with a click, and is skipped entirely with reduced motion. `src/test/setup.js` now tells Motion to skip animations in tests, adds a `matchMedia` stub, and clears sessionStorage between tests.

```
$ npx vitest run 

 RUN  v5.1.2 frontend

 ❯ src/components/Intro.test.jsx (0 test)

⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/components/Intro.test.jsx [ src/components/Intro.test.jsx ]
Error: Failed to resolve import "./Intro" from "src/components/Intro.test.jsx". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/components/Intro.test.jsx:4:33
  2  |  import userEvent from "@testing-library/user-event";
  3  |  import { afterEach, describe, expect, it, vi } from "vitest";
  4  |  import Intro, { INTRO_KEY } from "./Intro";
     |                                    ^
  5  |  var _jsxFileName = "frontend/src/components/Intro.test.jsx";
  6  |  import { jsxDEV as _jsxDEV } from "react/jsx-dev-runtime";
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed | 8 passed (9)
      Tests  50 passed (50)
   Start at  18:45:09
   Duration  4.07s (environment 59%, setup 25%, tests 8%, transform 4%, import 3%)

Environment  jsdom was created 9 times · 6.14s total, 59% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend

 ❯ src/components/Intro.test.jsx (5 tests | 5 failed) 1178ms
   ❯ Intro (5)
     × plays on the first visit of a browser session, over an app that is already rendered 82ms
     × does not play again in the same session 11ms
     × removes itself after about two seconds 1015ms
     × can be skipped with a click so it never blocks the app 67ms
     × is skipped entirely when the user prefers reduced motion 0ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/components/Intro.test.jsx > Intro > plays on the first visit of a browser session, over an app that is already rendered
 FAIL  src/components/Intro.test.jsx > Intro > does not play again in the same session
 FAIL  src/components/Intro.test.jsx > Intro > removes itself after about two seconds
 FAIL  src/components/Intro.test.jsx > Intro > can be skipped with a click so it never blocks the app
 FAIL  src/components/Intro.test.jsx > Intro > is skipped entirely when the user prefers reduced motion
TypeError: window.matchMedia.mockImplementation is not a function
 ❯ preferReducedMotion src/components/Intro.test.jsx:15:21
     13|
     14| function preferReducedMotion(value) {
     15|   window.matchMedia.mockImplementation((query) => ({
       |                     ^
     16|     matches: value && query.includes('reduce'),
     17|     media: query,
 ❯ src/components/Intro.test.jsx:27:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/4]⎯

 FAIL  src/components/Intro.test.jsx > Intro > does not play again in the same session
Error: expect(element).not.toBeInTheDocument()

expected document not to contain element, found <div
  aria-hidden="true"
  class="intro"
  data-testid="intro"
  style="clip-path: inset(0px 0px 0%);"
>
  <span
    class="intro-beam intro-beam-a"
  />
  <span
    class="intro-beam intro-beam-b"
  />
  <div
    class="intro-lockup"
  >
    <span
      class="intro-ticket"
      style="opacity: 0.001; transform: scale(0.6) rotate(-8deg);"
    />
    <span
      class="intro-word"
    >
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          S
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          t
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          u
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          b
        </span>
      </span>
    </span>
    <span
      class="intro-tagline"
      style="opacity: 0.001; transform: translateY(8px);"
    >
      Live events across India
    </span>
    <span
      class="intro-rule"
      style="transform: scaleX(0);"
    />
  </div>
</div> instead
 ❯ src/components/Intro.test.jsx:44:47
     42|     renderApp()
     43|
     44|     expect(screen.queryByTestId('intro')).not.toBeInTheDocument()
       |                                               ^
     45|     expect(screen.getByText('Discover page')).toBeInTheDocument()
     46|   })

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/4]⎯

 FAIL  src/components/Intro.test.jsx > Intro > removes itself after about two seconds
Error: expect(element).not.toBeInTheDocument()

expected document not to contain element, found <div
  aria-hidden="true"
  class="intro"
  data-testid="intro"
  style="clip-path: inset(0px 0px 0%);"
>
  <span
    class="intro-beam intro-beam-a"
  />
  <span
    class="intro-beam intro-beam-b"
  />
  <div
    class="intro-lockup"
  >
    <span
      class="intro-ticket"
      style="opacity: 0.001; transform: scale(0.6) rotate(-8deg);"
    />
    <span
      class="intro-word"
    >
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          S
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          t
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          u
        </span>
      </span>
      <span
        class="intro-clip"
      >
        <span
          class="inline-block"
          style="transform: translateY(110%);"
        >
          b
        </span>
      </span>
    </span>
    <span
      class="intro-tagline"
      style="opacity: 0.001; transform: translateY(8px);"
    >
      Live events across India
    </span>
    <span
      class="intro-rule"
      style="transform: scaleX(0);"
    />
  </div>
</div> instead

Ignored nodes: comments, script, style
<html
  class="intro-playing"
>
  <head />
  <body>
    <div>
      <p>
        Discover page
      </p>
      <div
        aria-hidden="true"
        class="intro"
        data-testid="intro"
        style="clip-path: inset(0px 0px 0%);"
      >
        <span
          class="intro-beam intro-beam-a"
        />
        <span
          class="intro-beam intro-beam-b"
        />
        <div
          class="intro-lockup"
        >
          <span
            class="intro-ticket"
            style="opacity: 0.001; transform: scale(0.6) rotate(-8deg);"
          />
          <span
            class="intro-word"
          >
            <span
              class="intro-clip"
            >
              <span
                class="inline-block"
                style="transform: translateY(110%);"
              >
                S
              </span>
            </span>
            <span
              class="intro-clip"
            >
              <span
                class="inline-block"
                style="transform: translateY(110%);"
              >
                t
              </span>
            </span>
            <span
              class="intro-clip"
            >
              <span
                class="inline-block"
                style="transform: translateY(110%);"
              >
                u
              </span>
            </span>
            <span
              class="intro-clip"
            >
              <span
                class="inline-block"
                style="transform: translateY(110%);"
              >
                b
              </span>
            </span>
          </span>
          <span
            class="intro-tagline"
            style="opacity: 0.001; transform: translateY(8px);"
          >
            Live events across India
          </span>
          <span
            class="intro-rule"
            style="transform: scaleX(0);"
          />
        </div>
      </div>
    </div>
    <div>
      <p>
        Discover page
      </p>
    </div>
    <div>
      <p>
        Discover page
      </p>
    </div>
  </body>
</html>
 ❯ src/components/Intro.test.jsx:55:67
     53|     vi.useRealTimers()
     54|
     55|     await waitFor(() => expect(screen.queryByTestId('intro')).not.toBe…
       |                                                                   ^
     56|   })
     57|
 ❯ runWithExpensiveErrorDiagnosticsDisabled node_modules/@testing-library/dom/dist/config.js:47:12
 ❯ checkCallback node_modules/@testing-library/dom/dist/wait-for.js:124:77
 ❯ Timeout.checkRealTimersCallback node_modules/@testing-library/dom/dist/wait-for.js:118:16

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/4]⎯

 FAIL  src/components/Intro.test.jsx > Intro > is skipped entirely when the user prefers reduced motion
TypeError: window.matchMedia.mockImplementation is not a function
 ❯ preferReducedMotion src/components/Intro.test.jsx:15:21
     13|
     14| function preferReducedMotion(value) {
     15|   window.matchMedia.mockImplementation((query) => ({
       |                     ^
     16|     matches: value && query.includes('reduce'),
     17|     media: query,
 ❯ src/components/Intro.test.jsx:68:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/4]⎯


 Test Files  1 failed | 8 passed (9)
      Tests  5 failed | 50 passed (55)
   Start at  18:45:58
   Duration  3.95s (environment 50%, setup 24%, tests 20%, import 3%, transform 2%)

Environment  jsdom was created 9 times · 4.81s total, 50% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  9 passed (9)
      Tests  55 passed (55)
   Start at  18:46:13
   Duration  3.96s (environment 57%, setup 27%, tests 10%, import 3%, transform 2%)

Environment  jsdom was created 9 times · 5.51s total, 57% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

First green attempt: all 5 failed with `window.matchMedia.mockImplementation is not a function`. jsdom 31 already has a `matchMedia`, so the setup only installed the stub when it was missing, and the tests could not control it. The setup now always installs a `vi.fn` stub. The leftover-intro failures in the same run were a knock-on effect of that error.

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  9 passed (9)
      Tests  55 passed (55)
   Start at  18:46:21
   Duration  3.50s (environment 59%, setup 27%, tests 10%, import 3%, transform 1%)

Environment  jsdom was created 9 times · 5.43s total, 59% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  9 passed (9)
      Tests  55 passed (55)
   Start at  18:47:48
   Duration  3.26s (environment 56%, setup 27%, tests 11%, import 3%, transform 2%)

Environment  jsdom was created 9 times · 4.85s total, 56% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  9 passed (9)
      Tests  55 passed (55)
   Start at  18:48:31
   Duration  3.57s (environment 58%, setup 26%, tests 9%, transform 3%, import 3%)

Environment  jsdom was created 9 times · 5.51s total, 58% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  9 passed (9)
      Tests  55 passed (55)
   Start at  18:55:03
   Duration  3.18s (environment 59%, setup 26%, tests 10%, import 3%, transform 2%)

Environment  jsdom was created 9 times · 4.78s total, 59% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

## Green: the motion layer

- Intro (Motion): ink curtain, ticket mark, "Stub" letters rising, a dashed tear line, two slow light beams; lifts away with a clip-path wipe after 1.4 s (+0.5 s exit). Plays once per session, skips on click or key, skipped with reduced motion. The app renders underneath from the first frame.
- Page-load animations (hero, auth photo) wait for the curtain through a CSS variable, so the hero reveal plays as the curtain lifts.
- Route changes: native View Transitions (old page fades, new rises 10 px); the card image still morphs into the detail hero.
- Cards and sections reveal once as they scroll into view (Motion `whileInView`), staggered per row; filtering reflows cards with layout animation.
- Dialogs fade and rise in and out (AnimatePresence); admin rows animate out on delete and flash after save.
- Ticket total rolls up or down with the quantity; booking confirmation prints in, the check mark draws, details settle in order.
- Skeleton to content cross-fades. Motion's engine loads lazily after first paint (LazyMotion), and `MotionConfig reducedMotion="user"` plus the CSS rule honour reduced motion.

## Problems found during verification

1. Escape closed the delete dialog, but reopening a delete dialog while the old one was still animating out reused the old dialog's state (button disabled by the old 409). Fixed by keying each dialog by event id.
2. After login, two redirects raced (the logged-in `<Navigate to="/">` and the `navigate(from)` call), so a visitor sent to /login from /bookings could end on Discover. Login and register now redirect once from the logged-in render. Committed separately as a fix.
3. Hero headline: the top edge of hidden lines peeked through the descender padding before rising; hero text is now hidden while the featured event loads and lines start fully below the clip.

## Browser checks (real backend, Playwright)

Intro: plays on first visit, gone by about 2.6 s on a cold dev load, form usable underneath, not shown after reload or navigation in the same session, plays again in a new session and a click removes it, never shown with reduced motion, no console errors. Registration (client errors, duplicate email 409, auto login), logout (token cleared, protected routes redirect), all admin flows, search and filters, stale-seat 409, cancel, session expiry: all passed as in Phase 6.

## Test suites

- Backend: `pytest` 155 passed.
- Frontend: `vitest run` 55 passed (9 files).
- Build OK; oxlint 3 warnings (unchanged).
