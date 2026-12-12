# Phase 6: Frontend log

## Red: failing tests written first

Test files: lib/money, lib/eventStatus, lib/dates, api/client, components/EventCard, BookingPanel, BookingCard, routeGuards. No implementation exists yet.

```
$ npx vitest run 

 RUN  v5.1.2 frontend

 ❯ src/api/client.test.js (0 test)
 ❯ src/components/BookingCard.test.jsx (0 test)
 ❯ src/components/BookingPanel.test.jsx (0 test)
 ❯ src/components/EventCard.test.jsx (0 test)
 ❯ src/lib/dates.test.js (0 test)
 ❯ src/components/routeGuards.test.jsx (0 test)
 ❯ src/lib/money.test.js (0 test)
 ❯ src/lib/eventStatus.test.js (0 test)

⎯⎯⎯⎯⎯⎯ Failed Suites 8 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/api/client.test.js [ src/api/client.test.js ]
Error: Failed to resolve import "./client" from "src/api/client.test.js". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/api/client.test.js:2:71
  1  |  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
  2  |  import { ApiError, apiRequest, setToken, setUnauthorizedHandler } from "./client";
     |                                                                          ^
  3  |  function respond(status, body) {
  4  |  	return Promise.resolve({
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/8]⎯

 FAIL  src/components/BookingCard.test.jsx [ src/components/BookingCard.test.jsx ]
Error: Failed to resolve import "./BookingCard" from "src/components/BookingCard.test.jsx". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/components/BookingCard.test.jsx:3:24
  1  |  import { render, screen } from "@testing-library/react";
  2  |  import { describe, expect, it, vi } from "vitest";
  3  |  import BookingCard from "./BookingCard";
     |                           ^
  4  |  var _jsxFileName = "frontend/src/components/BookingCard.test.jsx";
  5  |  import { jsxDEV as _jsxDEV } from "react/jsx-dev-runtime";
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/8]⎯

 FAIL  src/components/BookingPanel.test.jsx [ src/components/BookingPanel.test.jsx ]
Error: Failed to resolve import "./BookingPanel" from "src/components/BookingPanel.test.jsx". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/components/BookingPanel.test.jsx:4:25
  2  |  import userEvent from "@testing-library/user-event";
  3  |  import { describe, expect, it, vi } from "vitest";
  4  |  import BookingPanel from "./BookingPanel";
     |                            ^
  5  |  var _jsxFileName = "frontend/src/components/BookingPanel.test.jsx";
  6  |  import { jsxDEV as _jsxDEV } from "react/jsx-dev-runtime";
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/8]⎯

 FAIL  src/components/EventCard.test.jsx [ src/components/EventCard.test.jsx ]
Error: Failed to resolve import "./EventCard" from "src/components/EventCard.test.jsx". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/components/EventCard.test.jsx:4:22
  2  |  import { describe, expect, it } from "vitest";
  3  |  import { normalUser, renderWithAuth } from "../test/render";
  4  |  import EventCard from "./EventCard";
     |                         ^
  5  |  var _jsxFileName = "frontend/src/components/EventCard.test.jsx";
  6  |  import { jsxDEV as _jsxDEV } from "react/jsx-dev-runtime";
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/8]⎯

 FAIL  src/components/routeGuards.test.jsx [ src/components/routeGuards.test.jsx ]
Error: Failed to resolve import "./Navbar" from "src/components/routeGuards.test.jsx". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/components/routeGuards.test.jsx:6:19
  4  |  import { adminUser, normalUser, renderWithAuth } from "../test/render";
  5  |  import { AdminRoute, ProtectedRoute } from "./RouteGuards";
  6  |  import Navbar from "./Navbar";
     |                      ^
  7  |  var _jsxFileName = "frontend/src/components/routeGuards.test.jsx";
  8  |  import { jsxDEV as _jsxDEV } from "react/jsx-dev-runtime";
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/8]⎯

 FAIL  src/lib/dates.test.js [ src/lib/dates.test.js ]
Error: Failed to resolve import "./dates" from "src/lib/dates.test.js". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/lib/dates.test.js:2:47
  1  |  import { describe, expect, it } from "vitest";
  2  |  import { endOfLocalDay, startOfLocalDay } from "./dates";
     |                                                  ^
  3  |  describe("search date bounds", () => {
  4  |  	it("sends the start of the chosen local day with a time zone offset", () => {
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[6/8]⎯

 FAIL  src/lib/eventStatus.test.js [ src/lib/eventStatus.test.js ]
Error: Failed to resolve import "./eventStatus" from "src/lib/eventStatus.test.js". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/lib/eventStatus.test.js:2:63
  1  |  import { describe, expect, it } from "vitest";
  2  |  import { bookingBlockReason, canCancel, validateTickets } from "./eventStatus";
     |                                                                  ^
  3  |  const now = new Date("2027-01-10T12:00:00Z");
  4  |  const event = (overrides = {}) => ({
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[7/8]⎯

 FAIL  src/lib/money.test.js [ src/lib/money.test.js ]
Error: Failed to resolve import "./money" from "src/lib/money.test.js". Does the file exist?
  Plugin: vite:import-analysis
  File: frontend/src/lib/money.test.js:2:50
  1  |  import { describe, expect, it } from "vitest";
  2  |  import { formatRupees, toPaise, totalPaise } from "./money";
     |                                                     ^
  3  |  describe("toPaise", () => {
  4  |  	it("turns the API price string into whole paise without floating point", () => {
 ❯ TransformPluginContext._formatLog node_modules/vite/dist/node/chunks/node.js:8826:39
 ❯ TransformPluginContext.error node_modules/vite/dist/node/chunks/node.js:8823:14
 ❯ resolveId node_modules/vite/dist/node/chunks/node.js:27787:18
 ❯ node_modules/vite/dist/node/chunks/node.js:27886:23
 ❯ TransformPluginContext.transform node_modules/vite/dist/node/chunks/node.js:27859:4
 ❯ EnvironmentPluginContainer.transform node_modules/vite/dist/node/chunks/node.js:8596:14
 ❯ loadAndTransform node_modules/vite/dist/node/chunks/node.js:19144:26

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[8/8]⎯


 Test Files  8 failed (8)
      Tests  no tests
   Start at  17:30:52
   Duration  2.75s (environment 80%, setup 19%, worker 1%, transform 1%)

Environment  jsdom was created 8 times · 4.91s total, 80% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run src/lib

 RUN  v5.1.2 frontend


 Test Files  3 passed (3)
      Tests  20 passed (20)
   Start at  17:32:00
   Duration  1.13s (environment 72%, setup 17%, transform 7%, import 2%, tests 1%)

```

```
$ npx vitest run src/api

 RUN  v5.1.2 frontend


 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  17:32:15
   Duration  874ms (environment 74%, setup 15%, transform 9%, tests 1%, import 1%)

```

```
$ npx vitest run src/components/routeGuards.test.jsx

 RUN  v5.1.2 frontend


 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  17:32:31
   Duration  1.06s (environment 55%, tests 15%, transform 12%, setup 11%, import 6%)

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend

 ❯ src/components/BookingCard.test.jsx (4 tests | 4 failed) 45ms
   ❯ BookingCard (4)
     × shows the event, tickets, total, booking date and status 28ms
     × offers Cancel for a confirmed booking of an upcoming event 7ms
     × hides Cancel for a cancelled booking 4ms
     × hides Cancel once the event has started 4ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/components/BookingCard.test.jsx > BookingCard > shows the event, tickets, total, booking date and status
 FAIL  src/components/BookingCard.test.jsx > BookingCard > offers Cancel for a confirmed booking of an upcoming event
 FAIL  src/components/BookingCard.test.jsx > BookingCard > hides Cancel for a cancelled booking
 FAIL  src/components/BookingCard.test.jsx > BookingCard > hides Cancel once the event has started
TypeError: Cannot destructure property 'basename' of 'React$1.useContext(...)' as it is null.
 ❯ LinkWithRef node_modules/react-router/dist/development/lib/dom/lib.js:289:8
 ❯ Object.react_stack_bottom_frame node_modules/react-dom/cjs/react-dom-client.development.js:28571:20
 ❯ renderWithHooks node_modules/react-dom/cjs/react-dom-client.development.js:8030:22
 ❯ updateForwardRef node_modules/react-dom/cjs/react-dom-client.development.js:10123:19
 ❯ beginWork node_modules/react-dom/cjs/react-dom-client.development.js:12536:18
 ❯ runWithFiberInDEV node_modules/react-dom/cjs/react-dom-client.development.js:1048:13
 ❯ performUnitOfWork node_modules/react-dom/cjs/react-dom-client.development.js:19176:22
 ❯ workLoopSync node_modules/react-dom/cjs/react-dom-client.development.js:19004:41
 ❯ renderRootSync node_modules/react-dom/cjs/react-dom-client.development.js:18985:11
 ❯ performWorkOnRoot node_modules/react-dom/cjs/react-dom-client.development.js:18094:35

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed | 7 passed (8)
      Tests  4 failed | 46 passed (50)
   Start at  17:33:04
   Duration  2.85s (environment 64%, setup 15%, tests 10%, import 5%, transform 5%)

Environment  jsdom was created 8 times · 4.43s total, 64% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  8 passed (8)
      Tests  50 passed (50)
   Start at  17:33:11
   Duration  2.80s (environment 66%, setup 16%, tests 12%, import 4%, transform 3%)

Environment  jsdom was created 8 times · 4.38s total, 66% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

## Green: lib, API client, auth, route guards, cards and panel

First full run after writing the components: 4 BookingCard tests failed with `Cannot destructure property 'basename' of useContext(...) as it is null`. The card used a router `<Link>` for the event name, but the test renders it without a router. A booking stub does not need to link anywhere, so the title became plain text and the component stays router-free.

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  8 passed (8)
      Tests  50 passed (50)
   Start at  17:33:19
   Duration  2.76s (environment 66%, setup 16%, tests 12%, import 5%, transform 1%)

Environment  jsdom was created 8 times · 4.20s total, 66% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  8 passed (8)
      Tests  50 passed (50)
   Start at  17:41:30
   Duration  2.68s (environment 65%, setup 14%, tests 12%, import 6%, transform 2%, worker 1%)

Environment  jsdom was created 8 times · 4.16s total, 65% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  8 passed (8)
      Tests  50 passed (50)
   Start at  17:42:08
   Duration  3.59s (environment 68%, setup 14%, tests 10%, transform 4%, import 4%)

Environment  jsdom was created 8 times · 5.74s total, 68% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

## Verified against the real backend

Backend started with uvicorn on a temporary SQLite file, admin created with `scripts.create_admin`, and 12 events plus a few bookings created through the API (not mocked). Browser checks ran in Playwright with the Asia/Kolkata time zone:

- Wrong password shows "Incorrect email or password" and does not log anyone out.
- Admin form: empty submit shows six field messages before any request; a duplicate code shows the backend's 409 "Event code already exists"; create, edit (price 1099.50) and add seats (rejects 2.5, accepts 50) update the table; deleting an event with confirmed bookings shows the 409 message; Escape closes the dialog; deleting an event without bookings removes the row.
- Discover: venue "mumbai" + Sports returns only the Wankhede match from `/events/search`; a nonsense name shows the empty state; a reversed date range is caught before sending.
- Sold-out cards show a disabled "Sold out" button.
- Stale seats: another user books all but one seat after the page loaded; booking 3 shows "Not enough seats: only 1 left" and the panel refreshes to "Only 1 seat left".
- Cancel from My bookings shows the toast and removes the Cancel button.
- A normal user opening /admin lands on Discover. A bad saved token sends the user to /login; a 401 mid-session logs out with "Your session expired. Log in again to continue."
- Every 4xx response in the run was one of the deliberate cases above. No 404s for images, fonts or scripts; no console errors besides those.
- Keyboard: skip link, nav, back link, stepper, Book button are reached in order. Reduced motion was on for the flow run.

Screenshots: `screenshots/`.

## Refactor

- Filter and event form rules moved to `lib/filters.js` and `lib/eventForm.js`.
- `useNow` refreshes the time every 30 s, so started and sold-out states stay current; components now take `now` from the page.
- `useAsync(loader, key)` replaces the dependency-array version.
- oxlint warnings: 14 before, 3 after (the remaining ones are the data-loading effect and the context file shape the tests import).

```
$ npx vitest run 

 RUN  v5.1.2 frontend


 Test Files  8 passed (8)
      Tests  50 passed (50)
   Start at  17:43:21
   Duration  2.96s (environment 66%, setup 15%, tests 12%, import 5%, transform 1%, worker 1%)

Environment  jsdom was created 8 times · 4.58s total, 66% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

## Commits (local only, not pushed)

```
a17de7b Rajat6110 <[email redacted]> refactor: move frontend form and filter rules into lib, add a live clock
9266956 Rajat6110 <[email redacted]> feat: build the React frontend on the booking API (green)
351dd32 Rajat6110 <[email redacted]> test: add frontend tests for booking rules, API client and access control (red)
```
