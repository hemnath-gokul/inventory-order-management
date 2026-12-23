# Plan: INFRA-001

| Decision | Choice | Why |
|---|---|---|
| Database | Restore a verified backup into a new volume | The original volume stays unchanged and is a second copy of the original data |
| MySQL version | Stay on 8.0 | Same as the old data and the tests. Production runs 9 and is not part of this change |
| Modes | One base file and a small development override | Settings cannot drift apart, and both modes use one database |
| Hot reload, frontend | Vite, with polling | File change events do not cross from Windows into containers |
| Hot reload, backend | Poll the sources, compile, then Spring DevTools restarts | Same reason. DevTools was already in `pom.xml` |
| `node_modules` | A volume, refreshed when `package-lock.json` changes | Windows and Linux need different files, and an old volume would hide new packages |
| Version details | Build arguments, image labels, `/actuator/info`, `/version.json` | No new endpoint or library |
| Nginx to backend | Look the address up again every 10 seconds | Nginx kept the old address after the backend was recreated and answered 502 |
| `index.html` | `Cache-Control: no-cache` | A browser could keep showing the old application after an update |
| MySQL health check | A real query over TCP | `mysqladmin ping` also succeeds when login fails, or during first-time setup |

Restoring is the only script that replaces data. It asks for confirmation and makes a backup first.
