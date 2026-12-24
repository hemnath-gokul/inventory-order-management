# StockLedger contributor guidance

Follow [.specify/memory/constitution.md](.specify/memory/constitution.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

**Before starting**
- Run `git status` and read the local diff. Preserve unrelated edits.
- Read [docs/sdd/PROGRESS.md](docs/sdd/PROGRESS.md), then the active spec, plan, contracts and tasks.
- Check existing docs/implementation-plan.md, docs/walkthrough.md, ARCHITECTURE_DECISIONS.md and CI before proposing new behavior. The first two describe the original build and are not updated.

**While working**
- Work only on the requested phase. Scope each change to a named acceptance criterion.
- Use disposable test data. Redact credentials, cookies, customer details and environment values from reports.
- Tests must pass in any time zone. Get "today" from `BusinessClock`, never from `LocalDate.now()`. See [docs/sdd/TESTING.md](docs/sdd/TESTING.md).

**Before finishing**
- Never infer test success from a configured CI job.
- Report changed files, executed checks, remaining risks and the next task. Update PROGRESS.md.
- Respect the user's requested Git and deployment scope. Merging to `main` publishes the frontend.
