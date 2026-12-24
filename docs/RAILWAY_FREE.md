# Railway Free guide

How to run the live demo at no cost. Background and measurements: [INFRA-002](../specs/infra-002-railway-free/spec.md). First-time setup: [deployment guide](deployment.md).

## What the Free plan allows

| | Limit | StockLedger needs |
|---|---|---|
| Memory per service | 0.5 GB | Backend about 0.3 GB, MySQL about 0.2 GB |
| Usage per month | $5, then everything stops until the next month | See below |
| Volume | 0.5 GB | The current volume is 500 MB |
| Services | 3 in one project | 2 |
| Backups by Railway | None | Make your own, see step 1 |

## Settings

**Both services:** Settings, Serverless: on. It takes effect with the next deployment. On the Free plan all services sleep anyway; the setting matters during the trial.

**MySQL**, Settings, Custom Start Command:

```text
docker-entrypoint.sh mysqld --innodb-use-native-aio=0 --disable-log-bin --performance_schema=0 --innodb-buffer-pool-size=64M --max-connections=30 --table-open-cache=400 --mysqlx=0
```

The old command reserved up to 1 GB for the cache, twice the Free limit. **Keep it for a rollback:**

```text
docker-entrypoint.sh mysqld --innodb-use-native-aio=0 --disable-log-bin --performance_schema=0 --innodb-buffer-pool-size=1G
```

**Support:** Railway shows a notice when the start command of a database is changed. From then on, its support does not troubleshoot, configure or recover this database. Your own backups are the way back.

**MySQL public address:** remove it under Settings, Networking. Scanners on the internet can otherwise wake the database. The backend uses the private address. A backup from your computer needs the public address, so add it for the backup and remove it again.

**Backend:** no new variables. The Dockerfile and the `prod` profile contain the memory and connection settings. To try other Java settings without a new build, set `_JAVA_OPTIONS`.

**Do not add** an uptime monitor or a scheduled ping. It would keep both services awake and use up the $5.

## Order of deployment

1. Make a fresh backup of the live database and check it. Copy it to a second place.
2. Merge the pull requests in order. Vercel publishes the frontend from `main` by itself. The new frontend also works with the old backend.
3. Choose the Free plan when the trial ends, then deploy both services again. During the trial, the Plans page offers only paid plans. The trial ends after 30 days or when its credit is used up, and the services stop. Do not wait long: Railway deletes the volumes of a trial 30 days after its credit is used up.
4. MySQL: set the start command, turn on Serverless, deploy. The data is on the volume and stays. The site is down for about a minute.
5. Backend: turn on Serverless, deploy the latest commit.
6. Check: `/api/health` answers, the demo opens, an administrator can sign in, and the numbers match the backup.
7. Remove the public address of MySQL.
8. Leave the site alone for 15 minutes. Close the MySQL page in Railway too: its live statistics keep a connection open and MySQL awake. Both services must show as sleeping. Then open the demo and note the waiting time.

Look at the usage page after one day and after one week.

## Rollback

There is no new database version, so the old and new backend work with the same data.

| Problem | Do this |
|---|---|
| Backend does not start or runs out of memory | Railway, backend, Deployments: choose the last good deployment. **Rollback** works for 24 hours after it was replaced. Later, use **Redeploy**, which builds the old version again |
| MySQL does not start | Put the old start command back and deploy. On Free this is only a short-term fix, because the old command can outgrow 0.5 GB |
| Wake-up fails | Read the logs of the service that does not start. Then go back to the last good version, as above. Sleeping cannot be avoided on Free |
| Frontend problem | Vercel, Deployments: Instant Rollback |
| Data is damaged | Restore the backup into a **new** database first and compare it. Never delete the volume |

## Monthly usage

Railway prices: $10 for 1 GB of memory and $20 for 1 vCPU, for a full month.

| Case | Estimate per month |
|---|---|
| Before, always on | $9.70 |
| After, always on | $5.30 to $6.90, over the limit. About $7.50 with the memory measured in the trial |
| After, sleeping, 10 separate visits a day | about $1 |

The $5 pays for about 16 to 22 awake hours a day. The range exists because Railway showed 20 to 40% more memory than the same program used locally. The table assumes that each visit keeps the server awake for 20 minutes.
