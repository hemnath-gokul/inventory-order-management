# Docker guide

How to run StockLedger in Docker on Windows. The commands are for PowerShell. Run them from the project folder.

## The commands you need

| I want to | Command |
|---|---|
| Start the application | `.\scripts\docker-start.ps1` |
| Write code and see changes at once | `.\scripts\docker-dev.ps1` |
| Rebuild after changing code | `.\scripts\docker-rebuild.ps1` |
| See what is running and if it is outdated | `.\scripts\docker-status.ps1` |
| Check that everything works | `.\scripts\docker-verify.ps1` |
| Read error messages | `.\scripts\docker-logs.ps1` |
| Save a copy of the data | `.\scripts\docker-backup.ps1` |
| Stop | `.\scripts\docker-stop.ps1` |

| Address | What it is |
|---|---|
| http://localhost:3000 | The application |
| http://localhost:8080 | The backend |
| http://localhost:8080/swagger-ui/index.html | API pages |
| http://localhost:8080/actuator/info | Version of the backend |
| http://localhost:3000/version.json | Version of the frontend (normal mode only) |
| localhost:3307 | MySQL, for a database program |

Only your own computer can open these addresses.

## How a Docker build works

- **Your code** is the set of files in the project folder.
- An **image** is a photo of the finished application, taken at one moment. `docker build` takes the photo.
- A **container** is that photo, running.
- A **volume** is a separate box for data. The database lives there, so containers can be replaced without losing data.

A photo does not change when you edit your files. After a code change you need a new photo (a rebuild) and a new container made from it. Restarting only runs the old photo again.

Docker keeps finished steps in a cache. If `pom.xml` and `package-lock.json` have not changed, it skips downloading libraries. It compares file contents, so it does not reuse a step whose files changed.

## Architecture

```text
Browser -> localhost:3000 -> stockledger-frontend (Nginx, compiled React)
                               |-- /api/... -> stockledger-backend:8080 (Spring Boot) -> stockledger-mysql:3306
                               '-- all else -> React files
```

They start in order: MySQL, then the backend, then the frontend. Each waits until the one before is healthy.

| Thing | Name |
|---|---|
| Compose project | `stockledger` |
| Containers | `stockledger-frontend`, `stockledger-backend`, `stockledger-mysql` |
| Images | `stockledger-frontend:local`, `stockledger-backend:local` (`:dev` in development mode) |
| Data | volume `stockledger_mysql_data` |
| Download caches | volumes `stockledger_maven_cache`, `stockledger_frontend_node_modules` |

The project name is fixed in `docker-compose.yml`. Every copy of the repository therefore controls the same containers and the same database. Before, each folder made its own set, and an old one stayed in use.

## First-time setup

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and [Git](https://git-scm.com/).
2. Open Docker Desktop and wait for "Engine running".
3. In the project folder run `.\scripts\docker-start.ps1`. The first build takes several minutes.
4. Open http://localhost:3000 and choose **Try the demo**, or sign in with the development login in the [README](../README.md).

An empty database is filled with sample data.

Settings are optional. To change one, copy `.env.example` to `.env` and edit it. Git ignores `.env`. The MySQL user names and passwords are used only when the database is created. Changing them later does not change the existing database, and the backend can no longer sign in.

If Windows refuses to run the scripts, allow local scripts for your user once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Two modes

| | Normal: `docker-start.ps1` | Development: `docker-dev.ps1` |
|---|---|---|
| Frontend | Compiled files in Nginx | Vite. The browser updates when you save |
| Backend | Packaged JAR | Compiles and restarts when you save a Java file |
| Good for | Checking the real result, showing the app | Writing code |
| Update | Rebuild | Automatic |

Both use the same ports and database, so only one runs at a time. Each command switches to its mode.

In development mode:

- A React change shows in about a second. A Java change needs about 20 seconds.
- A Java mistake does not stop the application. The old version keeps running, and the error is in `.\scripts\docker-logs.ps1 -Service backend`.
- After a change to `package.json` or `pom.xml`, run `.\scripts\docker-dev.ps1` again.

"Normal" is production-like, not production. It uses development passwords and the `dev` profile.

## A normal day

```powershell
.\scripts\docker-dev.ps1
```

Before you show or finish your work:

```powershell
.\scripts\docker-start.ps1
```

```powershell
.\scripts\docker-verify.ps1
```

`docker-start.ps1` compares each image with your code. When they differ, it saves a backup and rebuilds that image.

## Switching Git branches

1. Commit your work.
2. `git switch <branch>`
3. `.\scripts\docker-start.ps1`

**Watch out for database changes.** The backend upgrades the database when it starts. A branch with a newer database version upgrades your data, and going back to an older branch does not undo that. The scripts save a backup before each rebuild. Restore it if the older branch no longer works.

## Backup and recovery

```powershell
.\scripts\docker-backup.ps1 -TestRestore
```

This saves a file in `StockLedger-Backups` in your user folder. `-TestRestore` also loads it into a temporary database and compares every table. Old backups are not removed automatically.

To go back to a backup:

```powershell
.\scripts\docker-restore.ps1 -BackupFile "$HOME\StockLedger-Backups\NAME.sql"
```

What it does, in this order:

1. Checks that the database keeps its data in the volume `stockledger_mysql_data`. If that is not certain, it stops.
2. Loads the file into a temporary database, and builds a second one from our own migrations for the version of the backup. A damaged or wrong file, or one without a table, column, index or link of its version, is refused here.
3. Asks you to type `RESTORE`.
4. Stops the backend, makes the database read-only and checks that no other program is connected. The site shows errors during this time, usually for less than a minute.
5. Saves the current data as `stockledger-before-restore-...sql`.
6. Replaces the data, compares every table with the backup, allows changes again and starts the backend.

Close database programs such as MySQL Workbench first. If one is connected, the script stops and changes nothing.

Older backups work too, from version 1 on. A backup of a newer version than the code in your folder is refused: switch to the branch that made it first.

What the script cannot do:

- **It does not notice deleted rows that nothing points to.** It finds a missing customer that an order needs, but not an order that was removed together with its items. The `.sha256` file next to a backup shows whether the file changed after it was made.
- **It cannot stop an administrator of the database.** The user `root` can turn the protection off, and can save changes during step 6. The application and other normal users cannot.
- **Restarting the database container during a restore removes the protection.** Do not run `docker restart` or `docker compose up` until the script is done.

### If a restore fails

- **"Nothing was changed":** correct what the message says and try again.
- **"Your previous data is back":** the application works as before. The backup could not be used.
- **"The database is not complete":** the backend stays stopped and the database stays read-only, so nobody works with half of the data. Your data is in the file that the message names. Correct the cause, which is shown above the message. A full disk is a common one. Then restore that file:

```powershell
.\scripts\docker-restore.ps1 -BackupFile "$HOME\StockLedger-Backups\stockledger-before-restore-DATE-TIME.sql"
```

```powershell
docker start stockledger-backend
```

- **You closed the window in the middle, or the computer stopped:** restore the newest `stockledger-before-restore-...sql` in the same way. If the script did not get as far as saving that file, your data is unchanged. Then run `docker restart stockledger-mysql`, wait a minute, and run `docker start stockledger-backend`.
- **The site can show data but not save it:** the database may still be read-only after a restore that did not finish. Finish the restore first, as above. A restore that works turns the protection off.

These cases are tested with throwaway databases. The test does not touch your data:

```powershell
.\scripts\tests\docker-restore.test.ps1
```

Backups contain customer details and password hashes. Keep them out of Git, email and shared folders.

The volume `inventoryordermanagementsystem_mysql_data` holds the original data from before 24 December 2026. Nothing uses it, but do not delete it. How to read it: [Recovery](../specs/infra-001-docker-environment/spec.md#recovery).

**Never run** `docker compose down -v`, `docker volume prune` or `docker system prune --volumes`. They can delete the database.

## Problems

### I see an old version of the application

1. Run `.\scripts\docker-status.ps1`. It shows the commit of each container and your current commit.
2. If it says outdated, run `.\scripts\docker-rebuild.ps1`.
3. Check "Your code" at the top. You may be in another folder or branch than you think.
4. Reload the browser with Ctrl+F5.
5. Only if that does not help: `.\scripts\docker-rebuild.ps1 -NoCache`.

If "Other copies of StockLedger" lists containers named `inventory-...`, those belong to an old folder.

### The demo login does not work

| What you see | Reason | What to do |
|---|---|---|
| `/api/auth/demo` answers 401 | The backend is older than the demo feature | Rebuild |
| 200, but `enabled` is `false` | The demo is turned off | Set `DEMO_ENABLED=true` in `.env`, then start again |
| 502 | The backend is starting or has stopped | Wait a minute, then read its messages |
| 403 | The page address is not allowed | Use http://localhost:3000, or add the address to `CORS_ALLOWED_ORIGINS` |

### A port is already in use

The script names the program or container. Stop it, or choose other ports in `.env`:

```text
FRONTEND_PORT=3001
BACKEND_PORT=8081
DB_PORT=3308
```

If you change the frontend port, also add the new address, such as `http://localhost:3001`, to `CORS_ALLOWED_ORIGINS`.

### The backend keeps restarting

Read `.\scripts\docker-logs.ps1 -Service backend`.

- **Access denied for user:** the password in `.env` is not the one the database was created with.
- **Flyway** or **Validate failed:** the database belongs to a newer or different branch. Restore a backup from before the switch.

### Docker Desktop

- **"Docker Desktop is not running":** open it and wait for "Engine running".
- **It hangs at "Starting":** quit it from the tray icon and open it again. If that fails, run `wsl --shutdown` and open it again. This stops all your containers, not only StockLedger.
- **Slow, or containers stop by themselves:** close other projects. This environment needs about 2 GB of memory.
- **Disk is full:** run `docker system df` to see what uses space. `docker builder prune` clears only the build cache. The next build is slower, and data is not touched. It affects every project on the computer.

## Without the scripts

These work on any system, but do not record the commit:

```bash
docker compose up -d --build
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
docker compose stop
```

## Differences from the live site

The live site runs on Railway and Vercel, not on this Compose file. It uses the `prod` profile and MySQL 9, while this environment uses MySQL 8.0. See [deployment.md](deployment.md).
