# Tasks: INFRA-001

- [x] T1 Find the cause and record it (spec, Problem)
- [x] T2 Back up the original database, restore it into a temporary one and compare every table (DK-03)
- [x] T3 Fixed names and local-only ports (DK-01, DK-02)
- [x] T4 Multi-stage images with development and production-like targets (DK-06)
- [x] T5 Version details in images, `/actuator/info` and `/version.json`, with a test (DK-04)
- [x] T6 One business time zone setting (DK-07)
- [x] T7 Windows scripts (DK-05, DK-08)
- [x] T8 Upgrade a restored copy from schema 7 to 10 in an isolated project and run all write tests there (DK-03, DK-09)
- [x] T9 Restore into the permanent volume and compare every table (DK-03)
- [x] T10 Check the permanent environment: scripts, browser, restart, recreated backend, both modes
- [x] T11 [Docker guide](../../docs/DOCKER_GUIDE.md) and README
- [x] T12 Remove the old containers, images and network, with the owner's approval. The original database volume and all backups are kept
- [x] T13 Test the recovery steps: restore the verified backup, and make a new one from the original volume
- [x] T14 Build `backend/Dockerfile` without arguments, as Railway does, and run it with the `prod` profile on MySQL 9.7
- [x] T15 Safe order of a restore, with a trial load and a way back (DK-11)
- [x] T16 Check that a backup is complete for its version (DK-12)
- [x] T17 Identify the database volume, and refuse anything unclear (DK-13)
- [x] T18 Refuse changes during a restore (DK-14)

## Found while testing

- Maven deletes all classes before it compiles, so a mistake in a Java file left development mode with an empty application. Compiling now happens in a separate folder. The old version answers until the new one is ready, and a change shows after about 17 seconds instead of 37.
- `vite.config.ts` used `process`, which the type check rejects. It now uses `loadEnv` from Vite.
- Two frontend tests can time out when the computer is busy with builds. All 83 pass with two workers.
