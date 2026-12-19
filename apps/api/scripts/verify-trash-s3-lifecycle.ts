import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type RestorePc = "idle" | "read_trash" | "done";
type PurgePc = "idle" | "read_trash" | "deleted_row" | "done";

interface ModelState {
  readonly livePhoto: boolean;
  readonly trashRow: boolean;
  readonly s3Object: boolean;
  readonly restorePc: RestorePc;
  readonly purgeByIdPc: PurgePc;
  readonly purgeExpiredPc: PurgePc;
  readonly purgeByIdHasKey: boolean;
  readonly purgeExpiredHasKey: boolean;
}

interface GuardReport {
  readonly purgeExpiredUsesReturning: boolean;
  readonly purgeByIdUsesReturning: boolean;
  readonly purgeUsesAtomicReturning: boolean;
  readonly restoreClaimsInsideTx: boolean;
}

interface Transition {
  readonly action: string;
  readonly codeRef: string;
  readonly next: ModelState;
}

interface InvariantDef {
  readonly name: string;
  readonly summary: string;
  readonly check: (state: ModelState) => boolean;
}

interface TraceStep {
  readonly action: string;
  readonly codeRef: string;
  readonly state: ModelState;
}

interface ParentEdge {
  readonly prevKey: string;
  readonly action: string;
  readonly codeRef: string;
}

interface BfsResult {
  readonly statesExplored: number;
  readonly transitionsEvaluated: number;
  readonly actionCounts: ReadonlyMap<string, number>;
  readonly violations: ReadonlyMap<string, readonly TraceStep[]>;
}

const INITIAL_STATE: ModelState = {
  livePhoto: false,
  trashRow: true,
  s3Object: true,
  restorePc: "idle",
  purgeByIdPc: "idle",
  purgeExpiredPc: "idle",
  purgeByIdHasKey: false,
  purgeExpiredHasKey: false,
};

const INVARIANTS: readonly InvariantDef[] = [
  {
    name: "NoDanglingLiveS3Ref",
    summary: "A live Postgres photo row must never point to a deleted S3 object.",
    check: (s) => !(s.livePhoto && !s.s3Object),
  },
  {
    name: "NoDualLiveAndTrash",
    summary: "An entity must never exist simultaneously in live tables and trash_items.",
    check: (s) => !(s.livePhoto && s.trashRow),
  },
  {
    name: "NoS3LeakAfterTerminalPurge",
    summary: "After a terminal purge with no live row, no trash row, and no active actors, S3 must be deleted.",
    check: (s) => {
      const allSettled =
        (s.restorePc === "idle" || s.restorePc === "done") &&
        (s.purgeByIdPc === "idle" || s.purgeByIdPc === "done") &&
        (s.purgeExpiredPc === "idle" || s.purgeExpiredPc === "done");
      const aPurgeCompleted = s.purgeByIdPc === "done" || s.purgeExpiredPc === "done";
      if (!s.livePhoto && !s.trashRow && allSettled && aPurgeCompleted) {
        return !s.s3Object;
      }
      return true;
    },
  },
];

function extractBlock(source: string, startMarker: string, endMarker?: string): string {
  const start = source.indexOf(startMarker);
  if (start === -1) {
    throw new Error(`Could not locate handler marker ${startMarker} in trash.ts`);
  }
  if (!endMarker) return source.slice(start);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (end === -1) {
    throw new Error(`Could not locate end marker ${endMarker} after ${startMarker} in trash.ts`);
  }
  return source.slice(start, end);
}

function hasAtomicDeleteReturning(block: string): boolean {
  return /\.delete\(\s*trashItems\s*\)[^;]*\.returning\(/.test(block);
}

function inspectTrashRouteGuards(source: string): GuardReport {
  const purgeExpiredBlock = extractBlock(source, '.post("/purge-expired"', '.post("/:id/restore"');
  const restoreBlock = extractBlock(source, '.post("/:id/restore"', '.delete("/:id"');
  const purgeByIdBlock = extractBlock(source, '.delete("/:id"');

  const purgeExpiredUsesReturning = hasAtomicDeleteReturning(purgeExpiredBlock);
  const purgeByIdUsesReturning = hasAtomicDeleteReturning(purgeByIdBlock);
  const purgeUsesAtomicReturning = purgeExpiredUsesReturning && purgeByIdUsesReturning;

  const txStart = restoreBlock.indexOf("db.transaction(");
  const txEnd = restoreBlock.indexOf("} catch", txStart);
  const txBlock =
    txStart === -1
      ? ""
      : restoreBlock.slice(txStart, txEnd === -1 ? restoreBlock.length : txEnd);
  const restoreDeletesWithReturning = hasAtomicDeleteReturning(txBlock);
  const restoreChecksClaim =
    /(?:\.length\s*(?:===?\s*0|!==?\s*1|<\s*1)|if\s*\(\s*!\s*[a-zA-Z_$][\w$]*\s*\))/.test(txBlock);

  return {
    purgeExpiredUsesReturning,
    purgeByIdUsesReturning,
    purgeUsesAtomicReturning,
    restoreClaimsInsideTx: restoreDeletesWithReturning && restoreChecksClaim,
  };
}

function encodeState(s: ModelState): string {
  return [
    s.livePhoto ? "1" : "0",
    s.trashRow ? "1" : "0",
    s.s3Object ? "1" : "0",
    s.restorePc,
    s.purgeByIdPc,
    s.purgeExpiredPc,
    s.purgeByIdHasKey ? "1" : "0",
    s.purgeExpiredHasKey ? "1" : "0",
  ].join("|");
}

function formatState(s: ModelState): string {
  return (
    `livePhoto=${s.livePhoto} trashRow=${s.trashRow} s3Object=${s.s3Object} ` +
    `restore=${s.restorePc} purgeById=${s.purgeByIdPc}(key=${s.purgeByIdHasKey}) ` +
    `purgeExpired=${s.purgeExpiredPc}(key=${s.purgeExpiredHasKey})`
  );
}

function nextTransitions(s: ModelState, guards: GuardReport): Transition[] {
  const out: Transition[] = [];

  if (s.restorePc === "idle") {
    if (s.trashRow) {
      out.push({
        action: "Restore_ReadTrash",
        codeRef: "apps/api/src/routes/trash.ts:277-282",
        next: { ...s, restorePc: "read_trash" },
      });
    } else {
      out.push({
        action: "Restore_ReadTrash_404",
        codeRef: "apps/api/src/routes/trash.ts:277-282",
        next: { ...s, restorePc: "done" },
      });
    }
  }

  if (s.restorePc === "read_trash") {
    if (guards.restoreClaimsInsideTx) {
      if (s.trashRow && !s.livePhoto) {
        out.push({
          action: "Restore_TxCommit",
          codeRef: "apps/api/src/routes/trash.ts:286-291",
          next: { ...s, livePhoto: true, trashRow: false, restorePc: "done" },
        });
      } else {
        out.push({
          action: "Restore_TxAbort404",
          codeRef: "apps/api/src/routes/trash.ts:286-291",
          next: { ...s, restorePc: "done" },
        });
      }
    } else if (!s.livePhoto) {
      out.push({
        action: "Restore_TxCommit",
        codeRef: "apps/api/src/routes/trash.ts:286-291",
        next: { ...s, livePhoto: true, trashRow: false, restorePc: "done" },
      });
    } else {
      out.push({
        action: "Restore_TxAbort409",
        codeRef: "apps/api/src/routes/trash.ts:294-298",
        next: { ...s, restorePc: "done" },
      });
    }
  }

  if (s.purgeByIdPc === "idle") {
    if (s.trashRow) {
      out.push({
        action: "PurgeById_ReadTrash",
        codeRef: "apps/api/src/routes/trash.ts:307-312",
        next: { ...s, purgeByIdPc: "read_trash", purgeByIdHasKey: true },
      });
    } else {
      out.push({
        action: "PurgeById_ReadTrash_404",
        codeRef: "apps/api/src/routes/trash.ts:307-312",
        next: { ...s, purgeByIdPc: "done", purgeByIdHasKey: false },
      });
    }
  }

  if (s.purgeByIdPc === "read_trash") {
    const oldTrashRow = s.trashRow;
    out.push({
      action: "PurgeById_DeleteRow",
      codeRef: "apps/api/src/routes/trash.ts:313-315",
      next: {
        ...s,
        trashRow: false,
        purgeByIdPc: "deleted_row",
        purgeByIdHasKey: guards.purgeUsesAtomicReturning ? oldTrashRow : s.purgeByIdHasKey,
      },
    });
  }

  if (s.purgeByIdPc === "deleted_row") {
    out.push({
      action: "PurgeById_DeleteS3",
      codeRef: "apps/api/src/routes/trash.ts:316-317",
      next: {
        ...s,
        s3Object: s.purgeByIdHasKey ? false : s.s3Object,
        purgeByIdPc: "done",
      },
    });
  }

  if (s.purgeExpiredPc === "idle") {
    if (s.trashRow) {
      out.push({
        action: "PurgeExpired_ReadTrash",
        codeRef: "apps/api/src/routes/trash.ts:258-264",
        next: { ...s, purgeExpiredPc: "read_trash", purgeExpiredHasKey: true },
      });
    } else {
      out.push({
        action: "PurgeExpired_ReadTrash_Empty",
        codeRef: "apps/api/src/routes/trash.ts:258-264",
        next: { ...s, purgeExpiredPc: "done", purgeExpiredHasKey: false },
      });
    }
  }

  if (s.purgeExpiredPc === "read_trash") {
    const oldTrashRow = s.trashRow;
    out.push({
      action: "PurgeExpired_DeleteRow",
      codeRef: "apps/api/src/routes/trash.ts:266-268",
      next: {
        ...s,
        trashRow: false,
        purgeExpiredPc: "deleted_row",
        purgeExpiredHasKey: guards.purgeUsesAtomicReturning ? oldTrashRow : s.purgeExpiredHasKey,
      },
    });
  }

  if (s.purgeExpiredPc === "deleted_row") {
    out.push({
      action: "PurgeExpired_DeleteS3",
      codeRef: "apps/api/src/routes/trash.ts:269-270",
      next: {
        ...s,
        s3Object: s.purgeExpiredHasKey ? false : s.s3Object,
        purgeExpiredPc: "done",
      },
    });
  }

  if (s.livePhoto && !s.trashRow) {
    out.push({
      action: "LiveDeleteToTrash",
      codeRef: "apps/api/src/routes/units.ts:208,330,441;patrol.ts:436;inspections.ts:254,498,687",
      next: { ...s, livePhoto: false, trashRow: true },
    });
  }

  return out;
}

function reconstructTrace(
  targetKey: string,
  parentByKey: ReadonlyMap<string, ParentEdge | null>,
  stateByKey: ReadonlyMap<string, ModelState>,
): TraceStep[] {
  const steps: TraceStep[] = [];
  let cursor: string | null = targetKey;
  while (cursor !== null) {
    const state = stateByKey.get(cursor);
    if (!state) break;
    const edge: ParentEdge | null = parentByKey.get(cursor) ?? null;
    if (edge === null) {
      steps.push({ action: "INIT", codeRef: "soft-deleted entity in trash_items", state });
      break;
    }
    steps.push({ action: edge.action, codeRef: edge.codeRef, state });
    cursor = edge.prevKey;
  }
  steps.reverse();
  return steps;
}

function runBfs(guards: GuardReport): BfsResult {
  const initialKey = encodeState(INITIAL_STATE);
  const stateByKey = new Map<string, ModelState>([[initialKey, INITIAL_STATE]]);
  const parentByKey = new Map<string, ParentEdge | null>([[initialKey, null]]);
  const queue: string[] = [initialKey];
  const actionCounts = new Map<string, number>();
  const violations = new Map<string, readonly TraceStep[]>();
  let transitionsEvaluated = 0;

  let head = 0;
  while (head < queue.length) {
    const key = queue[head++];
    const state = stateByKey.get(key)!;

    for (const inv of INVARIANTS) {
      if (!violations.has(inv.name) && !inv.check(state)) {
        violations.set(inv.name, reconstructTrace(key, parentByKey, stateByKey));
      }
    }

    for (const tr of nextTransitions(state, guards)) {
      transitionsEvaluated++;
      actionCounts.set(tr.action, (actionCounts.get(tr.action) ?? 0) + 1);
      const nextKey = encodeState(tr.next);
      if (!stateByKey.has(nextKey)) {
        stateByKey.set(nextKey, tr.next);
        parentByKey.set(nextKey, { prevKey: key, action: tr.action, codeRef: tr.codeRef });
        queue.push(nextKey);
      }
    }
  }

  return {
    statesExplored: stateByKey.size,
    transitionsEvaluated,
    actionCounts,
    violations,
  };
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const forceAtomic = args.has("--force-atomic");
  const verbose = args.has("--verbose");

  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const trashRoutePath = resolve(scriptDir, "../src/routes/trash.ts");
  const source = readFileSync(trashRoutePath, "utf8");
  const detectedGuards = inspectTrashRouteGuards(source);
  const activeGuards: GuardReport = forceAtomic
    ? {
        purgeExpiredUsesReturning: true,
        purgeByIdUsesReturning: true,
        purgeUsesAtomicReturning: true,
        restoreClaimsInsideTx: true,
      }
    : detectedGuards;

  const startedAt = performance.now();
  const result = runBfs(activeGuards);
  const elapsedMs = (performance.now() - startedAt).toFixed(2);

  console.log("=== Trash / Restore + Deferred S3 Cleanup Lifecycle Model Checker ===");
  console.log(`Source: ${trashRoutePath}`);
  console.log(`Mode: ${forceAtomic ? "SIMULATED (--force-atomic)" : "CODE-DERIVED (live trash.ts)"}`);
  console.log("Detected code guards:");
  console.log(`  purgeExpiredUsesReturning: ${detectedGuards.purgeExpiredUsesReturning}`);
  console.log(`  purgeByIdUsesReturning:    ${detectedGuards.purgeByIdUsesReturning}`);
  console.log(`  purgeUsesAtomicReturning:  ${detectedGuards.purgeUsesAtomicReturning}`);
  console.log(`  restoreClaimsInsideTx:     ${detectedGuards.restoreClaimsInsideTx}`);
  if (forceAtomic) {
    console.log("Active model guards (--force-atomic override):");
    console.log(`  purgeUsesAtomicReturning:  ${activeGuards.purgeUsesAtomicReturning}`);
    console.log(`  restoreClaimsInsideTx:     ${activeGuards.restoreClaimsInsideTx}`);
  }
  console.log(
    `Explored ${result.statesExplored} reachable states (${result.transitionsEvaluated} transitions) in ${elapsedMs}ms`,
  );

  if (verbose) {
    console.log("Action counts:");
    for (const [action, count] of [...result.actionCounts.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      console.log(`  ${action}: ${count}`);
    }
  }

  console.log("Invariants:");
  for (const inv of INVARIANTS) {
    const trace = result.violations.get(inv.name);
    const status = trace ? "FAIL" : "PASS";
    console.log(`  [${status}] ${inv.name} - ${inv.summary}`);
    if (trace) {
      console.log(`    Shortest counterexample (${trace.length - 1} steps):`);
      trace.forEach((step, idx) => {
        console.log(`      ${idx}. ${step.action} [${step.codeRef}]`);
        console.log(`         ${formatState(step.state)}`);
      });
    }
  }

  process.exit(result.violations.size === 0 ? 0 : 1);
}

main();
