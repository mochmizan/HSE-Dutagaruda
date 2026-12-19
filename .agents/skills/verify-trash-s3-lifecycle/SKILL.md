---
name: verify-trash-s3-lifecycle
description: "Formally model-check the Trash / Restore and deferred S3 cleanup lifecycle in apps/api/src/routes/trash.ts across all concurrent interleavings of restore, manual purge, expired purge, and soft-delete. Use whenever editing apps/api/src/routes/trash.ts, apps/api/src/routes/trash-helper.ts, or soft-delete callers."
---

# Verify Trash / Restore + Deferred S3 Cleanup Lifecycle

This skill runs an exhaustive breadth-first search (BFS) state-space model checker over the concurrent Postgres and S3 lifecycle for soft-deleted entities. It inspects `apps/api/src/routes/trash.ts` directly to detect which concurrency guards exist in the code, then explores every reachable interleaving to check three safety invariants.

## Sync-Commit SHA

- Verified against commit `836ff00` (`836ff00a22250717f1dd33aa3726dca48aa26717`).
- Advance this SHA only after re-reading `apps/api/src/routes/trash.ts`, confirming every modeled step still matches one indivisible step in code, and re-running the checker.

## Rerun Commands

Run against the live `apps/api/src/routes/trash.ts` implementation:

```bash
PATH="$HOME/.bun/bin:$PATH" bun run apps/api/scripts/verify-trash-s3-lifecycle.ts
```

Run with per-action transition counts:

```bash
PATH="$HOME/.bun/bin:$PATH" bun run apps/api/scripts/verify-trash-s3-lifecycle.ts --verbose
```

Simulate the atomic-claim protocol (both `purgeUsesAtomicReturning` and `restoreClaimsInsideTx` enabled) to confirm the model passes when both guards hold:

```bash
PATH="$HOME/.bun/bin:$PATH" bun run apps/api/scripts/verify-trash-s3-lifecycle.ts --force-atomic
```

Exit code is `0` when all invariants hold and `1` when any invariant fails.

## Verified Properties and Harms

1. `NoDanglingLiveS3Ref`. A live Postgres photo row must never point to a deleted S3 object. Violating this leaves a restored inspection or unit with permanently broken photo URLs.
2. `NoDualLiveAndTrash`. An entity must never exist simultaneously in live tables and `trash_items`. Violating this causes duplicate records, restore conflicts, and inconsistent purge behavior.
3. `NoS3LeakAfterTerminalPurge`. Once a terminal purge completes with no live row, no trash row, and no active actors, the S3 object must be deleted. Violating this leaks orphaned S3 storage indefinitely.

## Tool Choice Rationale

The verifier uses a zero-dependency TypeScript/Bun BFS model checker (`apps/api/scripts/verify-trash-s3-lifecycle.ts`) instead of an external TLC/Java toolchain. Bun is already installed in this repo, execution finishes in under 5ms, and the script reads `apps/api/src/routes/trash.ts` directly so guard detection stays coupled to the real handler source.

## Coverage Map

### Covered Files and Functions

| File | Handler / Function | Lines | Modeled Steps |
| --- | --- | --- | --- |
| `apps/api/src/routes/trash.ts` | `POST /purge-expired` | `256-272` | `PurgeExpired_ReadTrash`, `PurgeExpired_ReadTrash_Empty`, `PurgeExpired_DeleteRow`, `PurgeExpired_DeleteS3` |
| `apps/api/src/routes/trash.ts` | `POST /:id/restore` (`restorePayload` + `db.transaction`) | `61-232`, `274-302` | `Restore_ReadTrash`, `Restore_ReadTrash_404`, `Restore_TxCommit`, `Restore_TxAbort404`, `Restore_TxAbort409` |
| `apps/api/src/routes/trash.ts` | `DELETE /:id` | `304-319` | `PurgeById_ReadTrash`, `PurgeById_ReadTrash_404`, `PurgeById_DeleteRow`, `PurgeById_DeleteS3` |
| `apps/api/src/routes/trash-helper.ts` | `snapshotToTrash`, `collectS3Keys` | `67-111` | Atomic soft-delete snapshot and S3 key extraction |
| `apps/api/src/routes/units.ts` | Unit soft-delete routes | `208`, `330`, `441` | `LiveDeleteToTrash` |
| `apps/api/src/routes/patrol.ts` | Patrol finding soft-delete route | `436` | `LiveDeleteToTrash` |
| `apps/api/src/routes/inspections.ts` | Inspection soft-delete routes | `254`, `498`, `687` | `LiveDeleteToTrash` |

### Bounds

- 1 entity with 1 associated S3 photo (`livePhoto`, `trashRow`, `s3Object`).
- 3 concurrent lifecycle actors: 1 `POST /:id/restore`, 1 `DELETE /:id`, and 1 `POST /purge-expired`.
- Arbitrary interleaving of `LiveDeleteToTrash` whenever `livePhoto && !trashRow`.

### Assumptions

- Postgres transactions (`db.transaction`) are atomic and serializable for the single entity row and its `trash_items` row.
- Unique primary key constraints reject duplicate inserts into live tables (`23505` mapped to HTTP 409 in `trash.ts:294-298`).
- `deleteObjectsBestEffort` succeeds once invoked with a non-empty key list.
- Parent records (`sites`, `zones`, parent units, parent reports) remain present so `restorePayload` does not fail with HTTP 409 missing-parent errors.

### Exclusions

- Multi-photo partial S3 failures inside `deleteObjectsBestEffort` (network timeouts or partial batch deletion).
- Process crashes between `DELETE FROM trash_items` and `deleteObjectsBestEffort`.
- Cross-tenant isolation (`companyId` scoping) and authentication middleware.
- Parent-child cascade ordering across multiple distinct entities (such as restoring an inspection before its parent unit).

## Known Baseline Finding at `836ff00`

At commit `836ff00`, running the checker against live `apps/api/src/routes/trash.ts` fails `NoDanglingLiveS3Ref` in 5 steps. Both detected guards are `false`:

- `purgeUsesAtomicReturning` is `false`. Both `DELETE /:id` (`trash.ts:307-317`) and `POST /purge-expired` (`trash.ts:258-270`) select rows first, delete without `.returning()`, and then delete S3 keys from the stale pre-delete read.
- `restoreClaimsInsideTx` is `false`. `POST /:id/restore` (`trash.ts:277-291`) reads `trashItems` outside `db.transaction` and deletes inside the transaction without checking `.returning()`.

Fixing both races requires deleting from `trashItems` with `.returning(...)` in both purge routes (deriving S3 keys strictly from returned rows) and claiming the `trashItems` row via `tx.delete(trashItems)...returning()` inside `POST /:id/restore`'s transaction (aborting with 404 when zero rows are returned).

## Distinguishing a Code Bug from a Modeling Error

1. Read the shortest counterexample trace printed by the script. Every step cites exact `apps/api/src/routes/trash.ts` line numbers.
2. Open each cited line range in `apps/api/src/routes/trash.ts` and check whether two concurrent HTTP requests can actually pause between those exact `await` boundaries.
3. If the interleaving is real in Postgres and S3, the counterexample is a **real code bug**. Fix `apps/api/src/routes/trash.ts`, not the model.
4. If `apps/api/src/routes/trash.ts` uses a new synchronization mechanism (such as `SELECT ... FOR UPDATE`, advisory locks, or a different Drizzle query pattern) that `inspectTrashRouteGuards` does not recognize, the failure is a **modeling error**. Update `inspectTrashRouteGuards` and `nextTransitions` in `apps/api/scripts/verify-trash-s3-lifecycle.ts`, verify that a scratch break still fails the check, and advance the Sync-Commit SHA.
