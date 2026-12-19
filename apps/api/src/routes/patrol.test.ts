/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createMiddleware } from "hono/factory";

interface FindingRow {
  id: string;
  companyId: string;
  reportId: string;
  description: string;
  s3Key: string;
  mime: string | null;
  bytes: number | null;
  sha256: string | null;
  locationNote: string | null;
  createdAt: Date;
}

const store = new Map<string, FindingRow>();
let activeCompanyId = "comp-a";

function extractEqFilters(expr: unknown): Record<string, unknown> {
  const filters: Record<string, unknown> = {};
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
          filters[colName] = (chunk as { value: unknown }).value;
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

function matchRow(row: FindingRow, filters: Record<string, unknown>): boolean {
  if ("id" in filters && row.id !== filters.id) return false;
  if ("company_id" in filters && row.companyId !== filters.company_id) return false;
  return true;
}

const fakeDb = {
  select: () => ({
    from: () => ({
      where: (expr: unknown) => ({
        limit: async (n: number) => {
          const filters = extractEqFilters(expr);
          return [...store.values()].filter((r) => matchRow(r, filters)).slice(0, n);
        },
      }),
    }),
  }),
  update: () => ({
    set: (patch: Partial<FindingRow>) => ({
      where: (expr: unknown) => ({
        returning: async () => {
          const filters = extractEqFilters(expr);
          const updated: FindingRow[] = [];
          for (const row of store.values()) {
            if (matchRow(row, filters)) {
              const next = { ...row, ...patch };
              store.set(row.id, next);
              updated.push(next);
            }
          }
          return updated;
        },
      }),
    }),
  }),
};

mock.module("../db/client.js", () => ({ db: fakeDb }));
mock.module("../storage.js", () => ({
  presignedGet: async () => "https://example.test/photo.jpg",
  putBytes: async () => {},
  deleteObject: async () => {},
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

const { patrolApp } = await import("./patrol.js");

function seedFinding(overrides: Partial<FindingRow> = {}): FindingRow {
  const row: FindingRow = {
    id: "finding-1",
    companyId: "comp-a",
    reportId: "report-1",
    description: "Kabel listrik melintang di koridor",
    s3Key: "foto/comp-a/finding-1.jpg",
    mime: "image/jpeg",
    bytes: 1234,
    sha256: "abc",
    locationNote: "Lantai 2",
    createdAt: new Date("2026-09-10T08:00:00.000Z"),
    ...overrides,
  };
  store.set(row.id, row);
  return row;
}

describe("PATCH /findings/:fid", () => {
  beforeEach(() => {
    store.clear();
    activeCompanyId = "comp-a";
  });

  test("updates description and trims surrounding whitespace", async () => {
    seedFinding();
    const res = await patrolApp.request("/findings/finding-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "  Kabel listrik sudah dirapikan  " }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as FindingRow;
    expect(body.id).toBe("finding-1");
    expect(body.description).toBe("Kabel listrik sudah dirapikan");
    expect(body.locationNote).toBe("Lantai 2");
    expect(store.get("finding-1")?.description).toBe("Kabel listrik sudah dirapikan");
  });

  test("updates locationNote when explicitly provided including null", async () => {
    seedFinding();
    const res = await patrolApp.request("/findings/finding-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "APAR terhalang kardus", locationNote: null }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as FindingRow;
    expect(body.description).toBe("APAR terhalang kardus");
    expect(body.locationNote).toBeNull();
  });

  test("rejects blank description with 400", async () => {
    seedFinding();
    const res = await patrolApp.request("/findings/finding-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "   " }),
    });
    expect(res.status).toBe(400);
    expect(store.get("finding-1")?.description).toBe("Kabel listrik melintang di koridor");
  });

  test("returns 404 for unknown finding id", async () => {
    const res = await patrolApp.request("/findings/tidak-ada", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "Temuan baru" }),
    });
    expect(res.status).toBe(404);
  });

  test("returns 404 for cross-company finding", async () => {
    seedFinding({ id: "finding-other", companyId: "comp-b" });
    activeCompanyId = "comp-a";
    const res = await patrolApp.request("/findings/finding-other", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "Coba ubah lintas perusahaan" }),
    });
    expect(res.status).toBe(404);
    expect(store.get("finding-other")?.description).toBe("Kabel listrik melintang di koridor");
  });
});
