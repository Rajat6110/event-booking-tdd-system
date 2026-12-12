# Phase plans and logs

This folder holds the plan for every phase of the build, and the log of how each phase actually went.

- **[roadmap.md](roadmap.md)** is the original requirements, architecture and TDD roadmap that the project was built from. Its "TDD roadmap" section has the planned steps for Phases 0 to 7.
- **[plans/](plans/)** has the detailed plans written before the larger phases and approved before any code was written.
- **[logs/](logs/)** has the record of every phase: each test, its real failing output, the code change, the passing output, any refactor, and the commit.

## By phase

| Phase | What it covers | Plan | Log |
|---|---|---|---|
| 0 | Setup: repository, test harness, health endpoint, isolated test database | [Roadmap review and Phase 0 plan](plans/phase-0-review-and-plan.md) | [phase-0-log.md](logs/phase-0-log.md) |
| 1 | Authentication: hashing, register, login, JWT, admin guard | [Roadmap, Phase 1](roadmap.md#phase-1-authentication) | [phase-1-log.md](logs/phase-1-log.md) |
| 2 | Event management: admin create, update, delete, add seats; list and get | [Roadmap, Phase 2](roadmap.md#phase-2-event-management) | [phase-2-log.md](logs/phase-2-log.md) |
| 3 | Search and filter: text, date range, price range | [Roadmap, Phase 3](roadmap.md#phase-3-search-and-filter) | [phase-3-log.md](logs/phase-3-log.md) |
| 4 | Booking: seat checks, exact totals, double-booking safety | [Roadmap, Phase 4](roadmap.md#phase-4-booking) | [phase-4-log.md](logs/phase-4-log.md) |
| 4 (follow-up) | Event deletion policy: block with confirmed bookings, cascade cancelled ones | Set by the user after Phase 4 (see [prompts](../../prompts/prompts.md)) | [event-deletion-log.md](logs/event-deletion-log.md) |
| 5 | My bookings and cancellation | [Roadmap, Phase 5](roadmap.md#phase-5-my-bookings-and-cancellation) | [phase-5-log.md](logs/phase-5-log.md) |
| 5 (follow-up) | Backend gaps from the post-Phase 5 review (login timing fixed; two gaps skipped) | Set by the user after Phase 5 (see [prompts](../../prompts/prompts.md)) | [backend-gaps-log.md](logs/backend-gaps-log.md) |
| 6 | Frontend: React app, auth, discovery, booking, my bookings, admin | [Phase 6 frontend plan](plans/phase-6-frontend-plan.md) | [phase-6-log.md](logs/phase-6-log.md) |
| 6 (polish) | Intro animation and motion pass | Set by the user before Phase 7 (see [prompts](../../prompts/prompts.md)) | [visual-polish-log.md](logs/visual-polish-log.md) |
| 7 | Delivery: review, tests and coverage, README, screenshots, deployment | [Phase 7 review and delivery plan](plans/phase-7-delivery-plan.md) | [phase-7-log.md](logs/phase-7-log.md) |

## Notes

- The plans are copied as they were approved. Some numbers in them, such as test counts, are from the time they were written. The logs and [the test report](../test-report.md) have the final numbers.
- Only email addresses, private claude.ai links and local file paths were removed from these files.
