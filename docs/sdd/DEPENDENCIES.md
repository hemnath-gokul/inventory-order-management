# Dependency review

Checked on 2026-12-23 and 2026-12-24 with `npm audit` in `frontend/`. GitHub's Dependabot alerts are disabled for this repository, and no backend scanner is set up, so **Maven dependencies were not scanned**.

| | Before | After |
|---|---|---|
| Critical | 3 | 0 |
| High | 3 | 1 |
| Moderate | 3 | 0 |
| **In the live app** | 1 (`zod`) | 1 (`zod`) |

`npm audit fix` without `--force` changed nothing: every fix needs a major version.

## Findings

"Dev" means it runs only on a developer's computer or in CI and never reaches visitors.

| Package | Installed | Used in | Severity | What it affects here | Action | Compatibility |
|---|---|---|---|---|---|---|
| `vite` | 5.4.21 | Dev | Critical | Local dev server and build. The worst finding needs the server open to the network, and ours is not. Several findings concern Windows, which is used here | **Upgraded to 6.4.6** | No code change. Bundle grew by 5 kB (0.3%) |
| `esbuild` | 0.21.5 | Dev | Moderate | Vite's internal compiler | **Fixed with Vite** (0.25.12) | None |
| `vitest` | 2.1.9 | Dev | Critical | Test runner. The worst finding needs Vitest UI, which is not installed | **Upgraded to 4.1.12** | No API change needed |
| `@vitest/mocker` | 2.1.9 | Dev | Moderate | Test mocks | **Fixed with Vitest** (4.1.12) | None |
| `vite-node` | 2.1.9 | Dev | Moderate | Vitest internals | **Removed by Vitest 4** | None |
| `tinypool` | 1.1.1 | Dev | Critical | Vitest worker pool. Needs attacker-controlled options | **Removed by Vitest 4** | None. Vitest 3 would have kept it |
| `jsdom` | 25.0.1 | Dev | High | Simulated browser in tests | **Upgraded to 27.4.0** | Needs Node 20.19 or newer. CI's Node 20 qualifies |
| `parse5` | 7.3.0 | Dev | High | HTML parser inside jsdom | **Fixed with jsdom** (8.1.1) | None |
| `zod` | 3.25.76 | **Production** | High | Checks form input in the visitor's own browser. The finding is memory use on very large lists | **Deferred**, with a tested upgrade path | Three form types must change. See below |

`vite` is now listed in `package.json`. The build scripts always called it directly, but it was only installed because Vitest needed it.

## The remaining warning: zod

| | |
|---|---|
| Advisory | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), CVE-2023-54404, high (CVSS 7.5), published 2026-10-01 |
| Problem | Checking a very long list with no maximum length collects one error per bad item, until memory runs out |
| Affected | Every version below 4.6.6. Installed: 3.25.76. **No fixed version 3 exists** |

**Exposure here is low.**

- Eight files use zod, all of them forms in the visitor's own browser. The backend does not use it.
- Only one form checks a list: the lines of a new purchase order in `NewPurchaseOrderPage.tsx`. It has no maximum, so the pattern in the advisory is present.
- The lines come from the person filling in the form. Someone could only freeze their own browser tab. They could not affect the server or another user.
- The advisory names a version 4 function, and our forms run on the version 3 code. We still treat the app as affected, because the published range includes our version.

**Safe upgrade path**, tried on 2026-12-24 in a throwaway copy with zod 4.6.7 on Node 20:

1. Set `zod` to `^4.6.7`.
2. Give three forms separate input and output types: the receive and adjust forms in `InventoryPage.tsx`, and the product form in `ProductsPage.tsx`. For example `useForm<z.input<typeof receiveSchema>, unknown, ReceiveFormValues>`. Without this, type checking and the build fail.
3. Check each form's messages by hand, because version 4 changed some default texts and number rules.

With steps 1 and 2, lint, type checks, all 83 tests and the build passed, and `npm audit` reported 0 findings. The bundle grew by 36 kB (13 kB compressed). Step 3 was not done, so the upgrade is **not** in this branch. It should be its own change. The warning is not suppressed.

## Raised time limits

A first run on a cold or busy machine is slow. With the new tools, `DashboardPage` failed on 3 of 4 fresh installs because the test library stopped looking after 1 second. With the old tools, three form tests passed the 5-second limit on a first run while the backend suite was also running. The limits are therefore part of the test fix, not of the upgrade. Both limits are ceilings: a test still continues as soon as its condition is met.

| Limit | Before | After | File |
|---|---|---|---|
| Waiting for something to appear | 1 s | 5 s | `src/test/setup.ts` |
| One whole test | 5 s | 15 s | `vite.config.ts` |

## Later

ESLint 9 prints a "no longer supported" notice on install. It is not a security finding.
