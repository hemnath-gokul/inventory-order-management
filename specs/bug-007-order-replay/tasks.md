# Tasks: BUG-007

**Plan:** measure the problem again on Spring Boot 4.2.1, write the tests, see the right ones fail, change the one class `IdempotentOrderService`, then repeat everything. No change of the database, the API description or the web app.

- [x] T001 Repeat the simultaneous pairs on `e69a2f0`, isolated: 40 of 40 repeats refused wrongly
- [x] T002 Write the tests of the [specification](spec.md#regression-tests) and see them fail for the right reason
- [x] T003 Look for the saved order again after a business refusal, in a new transaction
- [x] T004 All tests of the server and the web app, coverage gate
- [x] T005 Repeat the pairs: no wrong refusal. Compare speed and number of queries
- [x] T006 ADR-002, backlog, progress, roadmap
- [x] T007 Draft pull request
- [x] T008 Review and merge: `a5a250d`, 2026-12-26
- [x] T009 Release on Railway with a fresh backup: 2026-12-26, see the [live results](spec.md#live-results)
