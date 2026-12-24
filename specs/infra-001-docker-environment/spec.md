# Infrastructure: one permanent Docker environment

**ID:** INFRA-001. **Created:** 2026-12-24, against `cec3c74`. Separate from pull request 35.

## Problem

`localhost:3000` showed an old application without the demo login. `GET /api/auth/demo` answered 401.

The containers came from a second copy of the repository in another folder. That copy stopped at commit `6042281` (12 December 2026), and its images were built at 00:43 that day. The demo login was added on 21 December (`5cc823d`). The old backend has no such address, and unknown addresses need a login, hence 401.

Three things let this go unnoticed:

1. Compose named the project after its folder, so each copy of the repository made its own images and its own database.
2. `docker compose up` reuses an existing image. It does not notice that the code has changed.
3. Nothing showed which commit an image was built from.

## Requirements

- **DK-01** One Compose project, `stockledger`, whatever the folder is called. Fixed container, image and volume names.
- **DK-02** Frontend on 3000, backend on 8080, MySQL on 3307, reachable only from this computer by default.
- **DK-03** Existing data is kept. A backup is restored and compared before anything is replaced.
- **DK-04** Every image carries its Git commit, version and build time. The backend shows them at `/actuator/info` and the frontend at `/version.json`. Neither shows secrets, paths or settings.
- **DK-05** The start script compares each image with the current code and rebuilds an outdated one.
- **DK-06** Two modes share one database: development (hot reload) and production-like (compiled files, Nginx, packaged JAR).
- **DK-07** The backend and frontend use the same business time zone, from one setting.
- **DK-08** No script deletes a volume or runs a prune command.
- **DK-09** Login rules, demo restrictions, CORS checks and security headers are not weakened.
- **DK-10** `docker compose up --build` still works on a fresh clone without the scripts.
- **DK-11** A restore never loses a saved record. The file is tried in a temporary database first, nothing can write between the safety backup and the restore, and a failed restore puts the previous data back.
- **DK-12** Only a complete backup is restored. It must contain every table, column, index and link that our migrations make for its own version, from version 1 on, without gaps, failed changes or rows that point to nothing.
- **DK-13** A restore starts only when the database is positively identified: exactly one mount for `/var/lib/mysql`, of the type volume, named `stockledger_mysql_data`, and MySQL uses that folder. Anything unclear stops it.
- **DK-14** From before the safety backup until the restore has worked, the database refuses changes, also through connections that last only a moment. The known limits are in the [Docker guide](../../docs/DOCKER_GUIDE.md#backup-and-recovery).

## Out of scope

Railway, Vercel, GitHub Actions, application features, MySQL 9, and joining data from different databases.

## State after the cleanup of 2026-12-24

| Item | State |
|---|---|
| Permanent environment | Compose project `stockledger`: `stockledger-frontend`, `stockledger-backend`, `stockledger-mysql` |
| Current data | Volume `stockledger_mysql_data`, database version 10 |
| Original data | Volume `inventoryordermanagementsystem_mysql_data`, database version 7. **Preserved**, no container uses it |
| Verified backup of the original | `StockLedger-Backups\inventory-original-20261224-010905.sql` in the owner's user folder. SHA-256 starts with `777a9e80cf41` |
| Removed with the owner's approval | Containers `inventory-frontend`, `inventory-backend`, `inventory-mysql`, their two images and network, and two test images |

No volume and no backup was deleted. The original volume can go only after a new decision by the owner.

## Recovery

The old containers cannot be started again, because they were removed. The data has three separate copies.

**Something is wrong with the application.** Go back to a commit that worked and run `.\scripts\docker-start.ps1`. If that commit has an older database version, also restore the backup from before the update.

**The current data is damaged.** Restore the newest good backup with `.\scripts\docker-restore.ps1`. See the [Docker guide](../../docs/DOCKER_GUIDE.md#backup-and-recovery).

**A restore failed.** See [If a restore fails](../../docs/DOCKER_GUIDE.md#if-a-restore-fails).

**The original data is needed.** Restore the verified backup with the same script. The backend then upgrades it from version 7 to 10.

**The verified backup is lost or damaged.** Make a new one from the original volume. It is opened read-only, and MySQL runs on a copy in memory:

```powershell
docker run -d --name stockledger-original-copy --network none --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=root_password_change_me -v inventoryordermanagementsystem_mysql_data:/old:ro --entrypoint sh mysql:8.0 -c "cp -a /old/. /var/lib/mysql/ && exec docker-entrypoint.sh mysqld"
```

Wait 20 seconds, then:

```powershell
docker exec stockledger-original-copy sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysqldump -uroot --single-transaction --hex-blob --no-tablespaces inventory_db > /tmp/original.sql && tail -n 1 /tmp/original.sql'
```

It must print `-- Dump completed`. Copy the file out and remove the temporary container:

```powershell
docker cp stockledger-original-copy:/tmp/original.sql "$HOME\StockLedger-Backups\original-from-volume.sql"
```

```powershell
docker rm -f stockledger-original-copy
```

The password is the development default from `.env.example`. Tested on 2026-12-24: every row equals the verified backup.
