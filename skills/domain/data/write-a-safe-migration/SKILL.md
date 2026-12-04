---
name: write-a-safe-migration
description: Use when you add or change a database migration that will run against data that already exists. Keeps each migration additive and reversible. Do not use for throwaway local databases or for query tuning without a schema change.
---

# Write a safe migration

A migration runs once against data you cannot see, often while the old version of the code is still serving traffic. Assume it can fail halfway and assume it may have to be undone.

## Rules

1. **Add, do not change.** Add columns, tables and indexes. Do not rename or drop anything in the same release that stops using it.
2. **One concern per migration.** A schema change and a data backfill are separate migrations, so a failure shows which one broke.
3. **Write the down step.** Every migration has a way back, or a comment that says why it cannot be undone and what the plan is instead.
4. **Keep old code working.** After the migration runs, the previous release of the application must still work against the new schema.

## New columns

- Add the column as nullable, or with a default the database applies without rewriting the table. Check how your database engine handles this.
- Do not add a `NOT NULL` constraint until every row has a value and the application writes it.
- Never change a column's type in place. Add a new column, copy, switch reads, then remove the old one later.

## Removing or renaming something

Use the expand and contract order across separate releases:

1. Add the new column or table.
2. Write to both old and new, and backfill the old rows.
3. Switch reads to the new one.
4. Stop writing to the old one.
5. Drop the old one in a later release.

## Backfills

- Process in batches, with a pause between them, so locks stay short.
- Make the backfill safe to run twice.
- Log how many rows it touched.

## Indexes and locks

- Build large indexes in the way your engine allows without blocking writes, for example `CREATE INDEX CONCURRENTLY` on PostgreSQL.
- Find out which statements take a table lock and how long they hold it on the real table size, not on a development copy.

## Before you merge

- Run the migration up, down and up again on a copy of realistic data.
- Run the application's tests against the migrated schema.
- Write in the pull request how long it is expected to take and how to roll it back.
