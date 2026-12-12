# Phase 6 frontend plan

Dec 12, 2026 · @Amitesh

## Summary

I read both skills and inspected the backend code. There is no frontend in the repository yet, so Phase 6 starts from an empty `frontend/` folder. The backend supports everything the PDF asks the frontend to do. However, several things the custom skill describes (event photos, seat maps, checkout with payment, ticket tiers, QR tickets) have no backend support. I propose leaving them out rather than faking them, since you ruled out mock data and decorative controls. Two decisions need your answer before I start: where event images come from, and the currency shown.

## Skills used

- **Official skill: `frontend-design`.** I read it in full. It sets the design process I will follow: a written token plan (colour, type, layout, principles), a review of that plan against generic AI defaults before any code, one memorable element with everything else quiet, and screenshot-based self-critique. It also lists the defaults to avoid, for example cream backgrounds with terracotta accents, near-black with one acid accent, identical rounded SaaS cards, all-caps eyebrow labels and `→` on buttons.
- **Your skill: `event-booking-frontend`.** I found it as an account skill and read it in full. I'm using its real-content rule (real photos, verified URLs, no placeholders), its card anatomy (image, date block, two-line title, venue, price, scarcity badge), its states list, its motion tokens and reduced-motion rules, and its accessibility and verification checklist (375, 768 and 1440 px, zero 404s, keyboard-only booking).
- **Where they disagree, and what I chose.**
  - Your skill's nightlife example (near-black canvas with an acid accent) is one of the official skill's listed defaults. I chose a different palette, below.
  - Your skill recommends the Motion library for React. You asked for no unnecessary dependencies, so I propose CSS transitions plus the browser's View Transitions API, which need no package.
  - Your skill describes seat maps, checkout, hold timers and QR tickets. The backend has none of these, so including them would mean non-functional controls. They are left out.

## 1. Backend contract findings

All paths are under `/api`. Every event and booking route needs `Authorization: Bearer <token>`.

| Endpoint | Request | Success | Errors the UI must handle |
| --- | --- | --- | --- |
| `POST /auth/register` | `{name, email, password}` (password at least 8 characters) | 201 `{id, name, email, role}` | 409 email taken, 422 |
| `POST /auth/login` | JSON `{email, password}` (not a form) | 200 `{access_token, token_type, user}` | 401 `Incorrect email or password` |
| `GET /auth/me` | token | 200 user | 401 |
| `GET /events` | token | 200 upcoming events, soonest first | 401 |
| `GET /events/search` | `name, venue, category, date_from, date_to, min_price, max_price`, all optional | 200 list | 401, 422 bad range |
| `GET /events/{id}` | token | 200 event | 404 |
| `POST /events`, `PUT /events/{id}` | `{event_code, name, venue, category, starts_at, ticket_price, seats_available}` | 201 / 200 event | 403, 404, 409 duplicate code, 422 |
| `DELETE /events/{id}` | token | 204 | 403, 404, 409 confirmed bookings exist |
| `POST /events/{id}/add-seats` | `{seats}`, a whole number of at least 1 | 200 event | 403, 404, 422 |
| `POST /events/{id}/book` | `{tickets}`, a whole number of at least 1 | 201 booking with nested `event` | 409 not enough seats, 409 started, 404, 422 |
| `GET /bookings/me` | token | 200 bookings, newest first, each with nested `event` | 401 |
| `POST /bookings/{id}/cancel` | token | 200 booking (`status: cancelled`) | 403, 404, 409 already cancelled, 409 started |

Shapes the client must respect:

- **Event:** `{id, event_code, name, venue, category, starts_at, ticket_price, seats_available}`. Category is one of `concert`, `conference`, `sports`, `theatre`.
- **Prices are strings** such as `"199.99"`. The UI shows them as money without converting to floats for maths. The live total is computed in paise (integer) to stay exact.
- **Times are UTC ISO strings** ending in `Z`. The UI shows local time. Search dates must be sent with an offset: the start and end of the chosen local days, for example `2027-01-10T00:00:00+05:30`.
- **Errors come in two shapes:** our own errors are `{"detail": "message"}`, and FastAPI validation errors are `{"detail": [{loc, msg, ...}]}`. The client turns both into one readable message, plus per-field messages for forms.
- **Sessions:** there is no refresh token. The token is kept in `localStorage`, `GET /auth/me` restores the session on refresh, and any 401 logs the user out and returns them to login with a "Your session has expired" note.
- **Roles:** `user.role` is `admin` or `user`. The UI hides admin screens from users, but the backend still enforces 403, and the UI handles that 403 if it ever happens.

## 2. Existing frontend structure

None. The repository has `backend/`, `prompts/` and `README.md`. I will scaffold `frontend/` with Vite + React, Tailwind v4 through its Vite plugin, React Router, Vitest, React Testing Library and jsdom. Nothing else.

## 3. Design direction

**Product (proposed):** a ticketing app for live events in Indian cities, covering concerts, conferences, sports and theatre, used by people browsing what is on and booking a few tickets. Working name **Stub**, after the torn half of a ticket you keep. Rename it freely.

**Concept:** the paper ticket. The one memorable element is the ticket-stub card. Each event card has a perforated stub on the left carrying the date in large condensed numerals, torn from the image and details on the right. The same shape becomes the booking confirmation and each row in My Bookings. Everything else stays quiet.

**Tokens (draft):**

| Token | Value | Use |
| --- | --- | --- |
| Ink | `#24132E` (curtain plum) | Text, header, dark surfaces. Not a near-black. |
| Paper | `#F7F6F9` | Page background, cool rather than cream |
| Card | `#FFFFFF` | Cards, panels |
| Marigold | `#F2A31B` | The single accent: primary buttons, selected chips, the stub's date |
| Velvet | `#B0123E` | Only for "few left", sold out and destructive actions |
| Muted | `#6C6377` | Secondary text |
| Success | `#1E7F55` | Confirmed status |

- **Type:** *Big Shoulders Display* (condensed, stadium and marquee signage) for event titles and stub dates, and *Figtree* for everything else. Tabular numbers for prices, seats and dates. Sentence case everywhere, with no all-caps labels.
- **Shape:** a small radius (6 px) on controls and cards. The perforation is the only decorative device. No gradients except a scrim under text on photos. Border or shadow on a card, never both.
- **Motion:** one page-load moment on the Discover hero (image unmasks, title lines rise). Card-to-detail shared-image transition through the View Transitions API. Stepper number roll and total count-up. Skeleton shimmer. All of it is off under reduced motion.

**Page layouts:**

```
Discover (/)
+--------------------------------------------------------------+
| Stub     Discover  My bookings  [Admin]          Asha  Log out|
+--------------------------------------------------------------+
| HERO: soonest event, full-bleed photo, condensed title,      |
| date, venue, price from, [Get tickets]                       |
+--------------------------------------------------------------+
| [search name or venue____] [All][Concerts][Conferences]...   |
| Dates [from]-[to]   Price [min]-[max]   Clear filters        |
| 12 events                                                    |
| +----+-----------+  +----+-----------+  +----+-----------+   |
| |SAT | photo     |  |    |           |  |    |           |   |
| | 10 | Title     |  |    |           |  |    |           |   |
| |JAN | Venue     |  |    |           |  |    |           |   |
| |    | Rs1,499 [Book] |    |           |  |    |           |   |
| +----+-----------+  +----+-----------+  +----+-----------+   |
+--------------------------------------------------------------+

Event detail (/events/:id)        Booking panel (sticky; bottom sheet on mobile)
+---------------------------+    +----------------------+
| photo, title, date, venue |    | Rs1,499 per ticket   |
| category, seats left      |    | Tickets  [-] 2 [+]   |
|                           |    | Total    Rs2,998     |
|                           |    | [Book 2 tickets]     |
+---------------------------+    +----------------------+
```

- **Discover:** search plus category chips across the top, the date and price filters in one row (a bottom sheet on mobile), then a responsive grid of 1, 2 or 3 columns. Loading shows skeleton stubs. An empty search says what to change. An error offers a retry.
- **Event detail:** image and details on the left, a sticky booking panel on the right. On mobile the panel becomes a bottom bar that opens a sheet. When an event is sold out or has started, the panel says so and the Book button is disabled with the reason as its label.
- **My bookings:** ticket-stub rows with event, date, venue, ticket count, total, booked date and status. Cancel shows only for confirmed bookings whose event has not started, after a confirm step. Cancelled rows are visibly torn and greyed.
- **Admin:** a table of upcoming events with seats left, plus a side panel form for create and edit (the same form, as the API uses one schema), an add-seats control and delete with confirmation. Each form field shows the backend's own validation message.
- **Login and register:** a split screen with a large photo and the form. Because the backend requires login to see any event, there is no public browsing.

## 4. Component architecture

```
frontend/src/
  main.jsx, App.jsx              routes
  styles/index.css               @import "tailwindcss"; @theme tokens; fonts; motion; reduced motion
  api/client.js                  fetch wrapper: base /api, token header, JSON, error normalising, 401 hook
  api/auth.js, events.js, bookings.js   one function per endpoint, named after the API
  context/AuthContext.jsx        user, token, login, register, logout, restore via /auth/me
  hooks/useEvents.js, useBookings.js, useAsync.js
  lib/money.js, dates.js, eventStatus.js, images.js   pure helpers (paise maths, local dates, canBook/canCancel)
  components/  Navbar, ProtectedRoute, AdminRoute, EventCard (stub), EventGrid, Filters, CategoryChips,
               BookingPanel, QuantityStepper, Price, Skeletons, EmptyState, ErrorState, Toast, Modal, FormField
  pages/       Login, Register, Discover, EventDetail, MyBookings, Admin, NotFound
  test/        setup.js; tests next to the code as *.test.jsx
```

Rules stay in pure helpers so they are tested once and reused. `canBook(event, now)` is false when seats are 0 or `starts_at <= now`. `canCancel(booking, now)` is true only when the booking is confirmed and its event has not started. These mirror the backend's `now < starts_at` rule.

## 5. Implementation sequence

1. Scaffold Vite, React, Tailwind v4, Router, Vitest and the dev proxy (`/api` to port 8000). Add tokens and fonts.
2. API client and AuthContext. Login, register, protected and admin routes, session restore, logout, expired-session handling.
3. Discover: hero, grid, skeletons, empty and error states, then search, chips and filters through `/events/search`.
4. Event detail and booking panel: stepper, live total, confirmation, 409 messages, disabled states.
5. My bookings with cancel.
6. Admin: list, create, edit, delete, add seats, with field errors.
7. Motion pass and accessibility pass, then visual review with Playwright screenshots at 375, 768 and 1440 px, against the real backend with real data I create through the API.

Tests are written first for each rule in this list, with real failing output shown, as in earlier phases:

- Book is disabled for sold-out events, and for events that have started.
- The quantity control rejects 0, negatives, decimals and more than the seats left.
- Cancel is hidden for cancelled bookings, and for events that have started.
- Admin links and the admin route are unavailable to normal users.
- Plus: the API client attaches the token, normalises both error shapes, and logs out on 401.

**Commits:** three, `test: ... (red)`, `feat: ... (green)` and `refactor: ...`, under your identity with no AI attribution. **Nothing is pushed until you approve.**

## 6. Contract mismatches and gaps

| # | Gap | Why it matters | Proposal |
| --- | --- | --- | --- |
| 1 | **Events have no image field** | Both skills and your brief want real event photos | Map photos on the client by category, picking one of a few curated photos per category from the event id, so each event keeps the same photo. No backend change. See decision A. |
| 2 | **Real photos cannot be checked from my environment** | The network here blocks `images.unsplash.com` and Pexels, and your skill requires checking every image URL | See decision A. |
| 3 | **No currency in the data** | Prices are bare numbers | Show Indian rupees (₹1,499.00), since you are in India. See decision B. |
| 4 | **No description, organiser, lineup, tiers, seat map, payment or QR** | Your skill's detail, checkout and ticket screens depend on them | Leave them out rather than invent content or non-functional controls. The detail page shows what the API has. |
| 5 | **`GET /events` returns upcoming events only** | Admin can't see, edit or delete past events | Accept for the assessment. The admin page says it lists upcoming events. |
| 6 | **No CORS settings** | Only matters if the frontend is served from another address | Dev uses the Vite proxy, so there's no backend change. Hosting is a Phase 7 question. |
| 7 | **All events need login** | There's no public browsing page | The login page carries the visual weight with a photo, so the first impression is still strong. |

## Decisions needed

**A. Event images (recommended: bundle them).** I pick about 12 real Unsplash photos (3 per category), download them once, resize them, and commit them under `frontend/public/images/` with credits in the README. This makes it impossible for an image to 404 later, and it works offline. It needs either `images.unsplash.com` allowed in this project's network settings for one download, or the download run on your computer. The alternative is to link to Unsplash directly, which can't be verified from here.

**B. Currency.** Show prices as Indian rupees (recommended), or as a plain number.

**C. Approve the plan,** or name what to change. No application code is written until you say go.
