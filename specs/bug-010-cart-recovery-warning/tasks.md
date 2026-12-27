# Tasks: BUG-010

**Plan:** tests first, then the New Order page. No change of the server, the database or the API.

- [x] T001 Specification
- [x] T002 Tests for the page and for the change of the user, seen failing: 14 of 18 new tests. The other 4 say when there is no warning
- [x] T003 Keep the sent order, warning, question before a second order, way back
- [x] T004 All tests of the web app, lint, types, build
- [x] T005 Real browser with the real server on an isolated copy
- [x] T006 Backlog, progress, roadmap, ADR-002
- [x] T007 Draft pull request
- [x] T008 Final review against the released server: keyboard, expired session, stored data, a customer who is switched off, three browsers. One correction, the message after an expired session
- [x] T009 Merged on 2026-12-27 as `a5b3e83`, [pull request 51](https://github.com/hemnath-gokul/inventory-order-management/pull/51), approved by the owner. Live on Vercel since then
