/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import {
  aparInspections,
  aparUnits,
  photos,
  safetyPatrolFindings,
  safetyPatrolReports,
  sites,
  trashItems,
  zones,
} from "../db/schema.js";

type Row = Record<string, unknown> & { id: string };

const tables = new Map<unknown, Map<string, Row>>();
const allTables = [
  sites,
  zones,
  aparUnits,
  aparInspections,
  photos,
  safetyPatrolReports,
  safetyPatrolFindings,
  trashItems,
];
for (const t of allTables) {
  tables.set(t, new Map<string, Row>());
}

let activeCompanyId = "comp-a";
const deletedS3Keys: string[] = [];

const SNAKE_TO_CAMEL: Record<string, string> = {
  id: "id",
  company_id: "companyId",
  site_id: "siteId",
  zone_id: "zoneId",
  unit_id: "unitId",
  apar_inspection_id: "aparInspectionId",
  hydrant_inspection_id: "hydrantInspectionId",
  report_id: "reportId",
  deleted_at: "deletedAt",
  expires_at: "expiresAt",
};

interface FilterOp {
  col: string;
  op: "eq" | "in";
  value: unknown;
}

function extractFilters(expr: unknown): FilterOp[] {
  const filters: FilterOp[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const chunks = (node as { queryChunks?: unknown[] }).queryChunks;
    if (!Array.isArray(chunks)) return;
    let colName: string | null = null;
    for (const chunk of chunks) {
      if (chunk && typeof chunk === "object") {
        if ("name" in chunk && "table" in chunk) {
          colName = String((chunk as { name: string }).name);
        } else if ("encoder" in chunk && "value" in chunk && colName) {
          const val = (chunk as { value: unknown }).value;
          filters.push({
            col: SNAKE_TO_CAMEL[colName] ?? colName,
            op: Array.isArray(val) ? "in" : "eq",
            value: val,
          });
          colName = null;
        } else if ("queryChunks" in chunk) {
          walk(chunk);
        }
      }
    }
  };
  walk(expr);
  return filters;
}

function matchRow(row: Row, filters: FilterOp[]): boolean {
  for (const f of filters) {
    const actual = row[f.col];
    if (f.op === "in") {
      if (!Array.isArray(f.value) || !f.value.includes(actual)) return false;
    } else if (actual !== f.value) {
      return false;
    }
  }
  return true;
}

function getStore(table: unknown): Map<string, Row> {
  const s = tables.get(table);
  if (!s) throw new Error("Tabel tidak dikenal di fakeDb");
  return s;
}

function queryRows(table: unknown, expr?: unknown): Row[] {
  const rows = [...getStore(table).values()];
  if (!expr) return rows;
  const filters = extractFilters(expr);
  return rows.filter((r) => matchRow(r, filters));
}

const fakeDbOps = {
  select: (_cols?: unknown) => ({
    from: (table: unknown) => {
      const makeResult = (expr?: unknown) => {
        const list = () => queryRows(table, expr);
        const promiseLike = {
          limit: async (n: number) => list().slice(0, n),
          orderBy: () => ({
            limit: async (n: number) =>
              list()
                .sort((a, b) => {
                  const ta = a.deletedAt instanceof Date ? a.deletedAt.getTime() : 0;
                  const tb = b.deletedAt instanceof Date ? b.deletedAt.getTime() : 0;
                  return tb - ta;
                })
                .slice(0, n),
          }),
          then: (resolve: (v: Row[]) => void, reject: (e: unknown) => void) =>
            Promise.resolve(list()).then(resolve, reject),
        };
        return promiseLike;
      };
      return {
        where: (expr: unknown) => makeResult(expr),
        limit: async (n: number) => queryRows(table).slice(0, n),
      };
    },
  }),
  insert: (table: unknown) => ({
    values: (val: Row) => {
      const store = getStore(table);
      const clone: Row =
        table === trashItems
          ? {
              ...val,
              deletedAt: val.deletedAt ?? new Date(),
              payload: JSON.parse(JSON.stringify(val.payload)),
            }
          : { ...val };

      const run = (ignoreConflict: boolean) => {
        if (store.has(clone.id)) {
          if (ignoreConflict) return;
          const err = new Error("duplicate key") as Error & { code?: string };
          err.code = "23505";
          throw err;
        }
        store.set(clone.id, clone);
      };

      return {
        onConflictDoNothing: async () => {
          run(true);
        },
        then: (resolve: (v: void) => void, reject: (e: unknown) => void) =>
          Promise.resolve()
            .then(() => run(false))
            .then(resolve, reject),
      };
    },
  }),
  delete: (table: unknown) => ({
    where: (expr: unknown) => {
      let executed: Row[] | null = null;
      const runOnce = () => {
        if (executed !== null) return executed;
        const store = getStore(table);
        const filters = extractFilters(expr);
        const removed: Row[] = [];
        for (const [key, row] of store.entries()) {
          if (matchRow(row, filters)) {
            removed.push(row);
            store.delete(key);
          }
        }
        executed = removed;
        return removed;
      };
      return {
        returning: async () => runOnce(),
        then: (resolve: (v: void) => void, reject: (e: unknown) => void) =>
          Promise.resolve()
            .then(() => {
              runOnce();
            })
            .then(resolve, reject),
      };
    },
  }),
};

const fakeDb = {
  ...fakeDbOps,
  transaction: async <T>(fn: (tx: typeof fakeDbOps) => Promise<T>): Promise<T> => {
    const snapshot = new Map<unknown, Map<string, Row>>();
    for (const [t, m] of tables.entries()) {
      snapshot.set(t, new Map(m));
    }
    try {
      return await fn(fakeDbOps);
    } catch (err) {
      for (const [t, m] of snapshot.entries()) {
        tables.set(t, m);
      }
      throw err;
    }
  },
};

mock.module("../db/client.js", () => ({ db: fakeDb }));
mock.module("../storage.js", () => ({
  presignedGet: async () => "https://example.test/photo.jpg",
  putBytes: async () => {},
  deleteObject: async (key: string) => {
    deletedS3Keys.push(key);
  },
}));
mock.module("../auth/middleware.js", () => ({
  requireSession: createMiddleware(async (c, next) => {
    c.set("user", {
      id: "user-1",
      email: "petugas@example.test",
      name: "Petugas K3",
      role: "admin",
      companyId: activeCompanyId,
    });
    await next();
  }),
  companyId: (c: { get(key: string): { companyId: string } }) => c.get("user").companyId,
}));

const { aparUnitsApp } = await import("./units.js");
const { patrolApp } = await import("./patrol.js");
const { trashApp } = await import("./trash.js");

const testApp = new Hono()
  .route("/api/apar-units", aparUnitsApp)
  .route("/api/safety-patrol-reports", patrolApp)
  .route("/api/trash", trashApp);

function resetAll() {
  for (const s of tables.values()) s.clear();
  deletedS3Keys.length = 0;
  activeCompanyId = "comp-a";
}

function seedAparWithInspectionAndPhoto() {
  getStore(sites).set("site-1", {
    id: "site-1",
    companyId: "comp-a",
    name: "Kantor Pusat",
    address: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  getStore(zones).set("zone-1", {
    id: "zone-1",
    companyId: "comp-a",
    siteId: "site-1",
    name: "Lantai 1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  getStore(aparUnits).set("apar-1", {
    id: "apar-1",
    companyId: "comp-a",
    siteId: "site-1",
    zoneId: "zone-1",
    kode: "APAR-01",
    tahun: 2025,
    jenis: "POWDER",
    ukuran: "3 kg",
    tanggalRefill: "2025-05-01",
    expiredDate: "2027-05-01",
    sortOrder: 0,
    createdAt: new Date("2026-02-01T00:00:00.000Z"),
  });
  getStore(aparInspections).set("insp-1", {
    id: "insp-1",
    companyId: "comp-a",
    unitId: "apar-1",
    period: "2026-09-01",
    safetyPin: "BAIK",
    corong: "BAIK",
    segel: "BAIK",
    tekanan: "BAIK",
    tabung: "BAIK",
    selang: "BAIK",
    katupTuas: "BAIK",
    beratCo2Kg: null,
    overallStatus: "LAYAK",
    overallOverridden: false,
    approvalStatus: "DRAFT",
    notes: "Aman",
    createdAt: new Date("2026-09-05T08:00:00.000Z"),
  });
  getStore(photos).set("photo-1", {
    id: "photo-1",
    companyId: "comp-a",
    s3Key: "foto/comp-a/apar-photo-1.jpg",
    mime: "image/jpeg",
    bytes: 4096,
    sha256: "hash1",
    caption: "Bukti APAR-01",
    temuan: false,
    orientation: "auto",
    hydrantInspectionId: null,
    aparInspectionId: "insp-1",
    createdAt: new Date("2026-09-05T08:05:00.000Z"),
  });
}

function seedPatrolFinding() {
  getStore(sites).set("site-1", {
    id: "site-1",
    companyId: "comp-a",
    name: "Kantor Pusat",
    address: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  getStore(safetyPatrolReports).set("rep-1", {
    id: "rep-1",
    companyId: "comp-a",
    siteId: "site-1",
    patrolDate: "2026-09-12",
    inspectorUserId: "user-1",
    createdAt: new Date("2026-09-12T07:00:00.000Z"),
  });
  getStore(safetyPatrolFindings).set("find-1", {
    id: "find-1",
    companyId: "comp-a",
    reportId: "rep-1",
    description: "Kabel terkelupas di ruang panel",
    s3Key: "foto/comp-a/patrol-1.jpg",
    mime: "image/jpeg",
    bytes: 2048,
    sha256: "hash2",
    locationNote: "Ruang Panel",
    orientation: "auto",
    createdAt: new Date("2026-09-12T07:30:00.000Z"),
  });
}

describe("Trash & Backup API (/api/trash)", () => {
  beforeEach(() => {
    resetAll();
  });

  test("deleting APAR unit with inspection & photo snapshots to trash, keeps S3, and restores all rows", async () => {
    seedAparWithInspectionAndPhoto();

    const delRes = await testApp.request("/api/apar-units/apar-1?force=1", {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(getStore(aparUnits).size).toBe(0);
    expect(getStore(aparInspections).size).toBe(0);
    expect(getStore(photos).size).toBe(0);
    expect(deletedS3Keys).toEqual([]);

    const listRes = await testApp.request("/api/trash");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ id: string; entityType: string; entityId: string; label: string }>;
    };
    expect(listBody.items).toHaveLength(1);
    expect(listBody.items[0].entityType).toBe("apar_unit");
    expect(listBody.items[0].entityId).toBe("apar-1");
    expect(listBody.items[0].label).toContain("APAR-01");

    const trashId = listBody.items[0].id;
    const restoreRes = await testApp.request(`/api/trash/${trashId}/restore`, {
      method: "POST",
    });
    expect(restoreRes.status).toBe(200);
    const restoreBody = (await restoreRes.json()) as {
      ok: boolean;
      entityType: string;
      entityId: string;
    };
    expect(restoreBody).toEqual({
      ok: true,
      entityType: "apar_unit",
      entityId: "apar-1",
    });

    const restoredUnit = getStore(aparUnits).get("apar-1");
    const restoredInsp = getStore(aparInspections).get("insp-1");
    const restoredPhoto = getStore(photos).get("photo-1");
    expect(restoredUnit).toBeDefined();
    expect(restoredUnit?.createdAt).toBeInstanceOf(Date);
    expect(restoredInsp).toBeDefined();
    expect(restoredInsp?.createdAt).toBeInstanceOf(Date);
    expect(restoredPhoto).toBeDefined();
    expect(restoredPhoto?.s3Key).toBe("foto/comp-a/apar-photo-1.jpg");

    const afterListRes = await testApp.request("/api/trash");
    const afterList = (await afterListRes.json()) as { items: unknown[] };
    expect(afterList.items).toHaveLength(0);
  });

  test("deleting Safety Patrol finding snapshots to trash and restores finding with parent report", async () => {
    seedPatrolFinding();

    const delRes = await testApp.request("/api/safety-patrol-reports/findings/find-1", {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(getStore(safetyPatrolFindings).size).toBe(0);
    expect(deletedS3Keys).toEqual([]);

    const listRes = await testApp.request("/api/trash");
    const listBody = (await listRes.json()) as {
      items: Array<{ id: string; entityType: string; entityId: string }>;
    };
    expect(listBody.items).toHaveLength(1);
    expect(listBody.items[0].entityType).toBe("patrol_finding");
    expect(listBody.items[0].entityId).toBe("find-1");

    getStore(safetyPatrolReports).delete("rep-1");

    const restoreRes = await testApp.request(`/api/trash/${listBody.items[0].id}/restore`, {
      method: "POST",
    });
    expect(restoreRes.status).toBe(200);
    expect(getStore(safetyPatrolReports).get("rep-1")).toBeDefined();
    expect(getStore(safetyPatrolFindings).get("find-1")).toBeDefined();
    expect(getStore(safetyPatrolFindings).get("find-1")?.s3Key).toBe(
      "foto/comp-a/patrol-1.jpg",
    );
  });

  test("DELETE /api/trash/:id permanently removes trash item and cleans S3 keys, while cross-company returns 404", async () => {
    seedAparWithInspectionAndPhoto();

    const delRes = await testApp.request("/api/apar-units/apar-1?force=1", {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);

    const listRes = await testApp.request("/api/trash");
    const listBody = (await listRes.json()) as { items: Array<{ id: string }> };
    const trashId = listBody.items[0].id;

    activeCompanyId = "comp-b";
    const crossRestore = await testApp.request(`/api/trash/${trashId}/restore`, {
      method: "POST",
    });
    expect(crossRestore.status).toBe(404);

    const crossDelete = await testApp.request(`/api/trash/${trashId}`, {
      method: "DELETE",
    });
    expect(crossDelete.status).toBe(404);
    expect(getStore(trashItems).has(trashId)).toBe(true);
    expect(deletedS3Keys).toEqual([]);

    activeCompanyId = "comp-a";
    const permDelete = await testApp.request(`/api/trash/${trashId}`, {
      method: "DELETE",
    });
    expect(permDelete.status).toBe(200);
    expect(getStore(trashItems).has(trashId)).toBe(false);
    expect(deletedS3Keys).toEqual(["foto/comp-a/apar-photo-1.jpg"]);
  });
});
