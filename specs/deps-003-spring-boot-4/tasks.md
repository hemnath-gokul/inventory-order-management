# Tasks: Spring Boot 4.2.1

**Input:** [spec.md](spec.md) and [plan.md](plan.md).

- [x] T001 Check the newest versions, read the migration guides, record the tests, coverage and libraries of 3.5.16
- [x] T002 Test for simultaneous low-stock notices, green on 3.5.16 (SB-03)
- [x] T003 Tests for the login limit behind a proxy, hidden cost prices, error positions and the health answer, green on 3.5.16 (SB-01)
- [x] T004 21 tests for JSON in and out, green on 3.5.16 (SB-01)
- [x] T005 Upgrade `pom.xml`, delete the pins, use the new names
- [x] T006 Run T002 to T004 on 4.2.1, see the notice, the health answer and text after JSON fail, correct them
- [x] T007 All tests in two time zones and on MySQL 8.0 and 9.7.4 (SB-02)
- [x] T008 Compare 813 requests, the API description and the database, old and new (SB-01)
- [x] T009 Compare speed, queries, memory, start, recovery and simultaneous use with 500 MB and 1 processor (SB-03, SB-06, SB-07)
- [x] T010 Rehearse old, new, old on one database, and on a restored backup (SB-04, SB-05)
- [x] T011 Scan the libraries with two databases (SB-08)
- [x] T012 Test for the headers of the proxy, which 4.2 reads in another way
- [x] T013 Documents and draft pull request
- [ ] T014 Review and merge. **Needs approval**
- [ ] T015 Release on Railway with a fresh backup, then check sleeping, waking, memory and the login limit. **Needs approval**
