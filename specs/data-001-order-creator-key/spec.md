# DATA-001: the creator of an order is not always checked by the database

**Created:** 2026-12-27. **Status:** corrected by V12 in a draft pull request, **not applied to the live database**. It is a defect of its own and not part of Phase 7.

## Problem

`orders.created_by` must be an existing user. A foreign key enforces that. On MySQL 9.6 and later it is **not checked** for an order without an `idempotency_key`.

**In simple words:** the guard at the door looks at a list with two columns, "user" and "key". If the key is empty, the guard skips the line and lets it pass, without looking at the user.

## Cause

Since MySQL 9.6 the server itself checks foreign keys, no longer the storage engine InnoDB ([MySQL blog](https://blogs.oracle.com/mysql/no-more-hidden-changes-how-mysql-9-6-transforms-foreign-key-management), [manual](https://dev.mysql.com/doc/refman/en/create-table-foreign-keys.html)). In the test the new check uses the **first** index that starts with the column of the foreign key. If that index has another column, and that one is empty in the row, the check is skipped. For `orders` it is `(created_by, idempotency_key)`.

This is what the tests show. I found no official entry about it, neither in the bug list of MySQL nor in the documentation. There is a [similar report](https://github.com/kuasar-mknd/gym-tracker/issues/2095) from another project. By the documentation only an empty column **of the foreign key itself** may skip the check, so it looks like a bug of MySQL.

## Versions, tested with [reproduction.sql](reproduction.sql)

Official images, empty throwaway databases without a network. "Accepted" is wrong.

| Version | New row, key empty | Changed row, key empty | New row with a key |
|---|---|---|---|
| 8.0.46 (local, CI) | Refused | Refused | Refused |
| 8.4.13 | Refused | Refused | Refused |
| 9.5.0 | Refused | Refused | Refused |
| **9.6.0** | **Accepted** | **Accepted** | Refused |
| **9.7.4 (live)** | **Accepted** | **Accepted** | Refused |
| **26.10.0** | **Accepted** | **Accepted** | Refused |
| 9.7.4 with `innodb_native_foreign_keys=ON` | Refused | Refused | Refused |

Other versions between 9.6 and 26.10 were not tested.

## Effect on StockLedger

| Question | Answer |
|---|---|
| Wrong data today? | No. A restored copy of the live database has no order of an unknown user |
| Can the application cause it? | No. The user comes from the sign-in, and users are never deleted |
| Can a user with orders be deleted by hand? | No, that is still refused |
| Other tables? | All 15 indexes that start with a foreign key column were checked. Only this one has a second column that can be empty |
| Who could cause it? | Somebody who writes SQL by hand, or a later mistake in the code |

**Priority: low.** A safety net is missing, but nobody falls.

## Recommended correction, needs approval

```sql
ALTER TABLE orders
    DROP INDEX uk_orders_created_by_idempotency_key,
    ADD CONSTRAINT uk_orders_created_by_idempotency_key UNIQUE (idempotency_key, created_by),
    ADD INDEX idx_orders_created_by (created_by);
```

The unique rule stays the same, only the order of its columns changes. The name stays too, because the server uses it to recognise a repeated order.

**Tested** with the full schema V1 to V10 on 9.7.4 and 8.0.46: unknown user refused with and without a key, several orders without a key allowed, the same key twice refused, a user with orders cannot be deleted, and the search for a key still reads one row.

| Alternative | Result |
|---|---|
| **Only add an index on `created_by`** (first proposal) | **Does not work.** The old index stays the first one |
| `innodb_native_foreign_keys=ON` | Works, but it is a setting of the live database, needs a restart, and MySQL will remove it |
| Wait for MySQL | Possible, because the risk is small. No date known |
| Check in the application | Exists already in practice. Does not help against SQL by hand |

## How to do it

1. A migration of its own with the next free number, **not** together with V11 of Phase 7.
2. Tests on MySQL 8.0 and 9.7: the rows of `reproduction.sql`, and the order pairs of [BUG-007](../bug-007-order-replay/spec.md).
3. Before the release: backup, restore, and a count of orders of unknown users. The change locks `orders` for a moment, so do it when nobody works.
4. Way back: the reverse `ALTER TABLE`. An older server works with both.

**A rule for new tables:** the first index that starts with a foreign key column must not have a column that can be empty.

**Optional, for the owner:** report it to MySQL with `reproduction.sql`. It needs an Oracle account.
