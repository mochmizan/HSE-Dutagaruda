/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createMiddleware } from "hono/factory";
import { photos, safetyPatrolFindings } from "../db/schema.js";

interface PhotoRow {
  id: string;
  companyId: string;
  s3Key: string;
  mime: string | null;
  bytes: number | null;
  sha256: string | null;
  caption: string | null;
  temuan: boolean;
  orientation: "auto" | "horizontal" | "vertical";
  hydrantInspectionId: string | null;
  aparInspectionId: string | null;
  createdAt: Date;
}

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
  orientation: "auto" | "horizontal" | "vertical";
  createdAt: Date;
}

const photoStore = new Map<string, PhotoRow>();
const findingStore = new Map<string, FindingRow>();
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

function matchByIdAndCompany<T extends { id: string; companyId: string }>(
  row: T,
  filters: Record<string, unknown>,
): boolean {
  if ("id" in filters && row.id !== filters.id) return false;
  if ("company_id" in filters && row.companyId !== filters.company_id) return false;
  return true;
}

const fakeDb = {
  select: () => ({
    from: (table: unknown) => ({
      where: (expr: unknown) => ({
        limit: async (n: number) => {
          const filters = extractEqFilters(expr);
          if (table === photos) {
            return [...photoStore.values()]
              .filter((r) => matchByIdAndCompany(r, filters))
              .slice(0, n);
          }
          if (table === safetyPatrolFindings) {
            return [...findingStore.values()]
              .filter((r) => matchByIdAndCompany(r, filters))
              .slice(0, n);
          }
          return [];
        },
      }),
    }),
  }),
  update: (table: unknown) => ({
    set: (patch: Record<string, unknown>) => ({
      where: (expr: unknown) => ({
        returning: async () => {
          const filters = extractEqFilters(expr);
          if (table === photos) {
            const updated: PhotoRow[] = [];
            for (const row of photoStore.values()) {
              if (matchByIdAndCompany(row, filters)) {
                const next = { ...row, ...patch } as PhotoRow;
                photoStore.set(row.id, next);
                updated.push(next);
              }
            }
            return updated;
          }
          if (table === safetyPatrolFindings) {
            const updated: FindingRow[] = [];
            for (const row of findingStore.values()) {
              if (matchByIdAndCompany(row, filters)) {
                const next = { ...row, ...patch } as FindingRow;
                findingStore.set(row.id, next);
                updated.push(next);
              }
            }
            return updated;
          }
          return [];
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

const { photosApp } = await import("./uploads.js");
const { patrolApp } = await import("./patrol.js");

function seedPhoto(overrides: Partial<PhotoRow> = {}): PhotoRow {
  const row: PhotoRow = {
    id: "photo-1",
    companyId: "comp-a",
    s3Key: "foto/comp-a/photo-1.jpg",
    mime: "image/jpeg",
    bytes: 2048,
    sha256: "hash",
    caption: "Temuan selang bocor",
    temuan: true,
    orientation: "auto",
    hydrantInspectionId: "insp-1",
    aparInspectionId: null,
    createdAt: new Date("2026-09-10T08:00:00.000Z"),
    ...overrides,
  };
  photoStore.set(row.id, row);
  return row;
}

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
    orientation: "auto",
    createdAt: new Date("2026-09-10T08:00:00.000Z"),
    ...overrides,
  };
  findingStore.set(row.id, row);
  return row;
}

describe("PATCH /api/photos/:id (orientation)", () => {
  beforeEach(() => {
    photoStore.clear();
    findingStore.clear();
    activeCompanyId = "comp-a";
  });

  test("updates orientation to horizontal, vertical, and auto while preserving caption", async () => {
    seedPhoto();
    for (const orientation of ["horizontal", "vertical", "auto"] as const) {
      const res = await photosApp.request("/photo-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orientation }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { id: string; caption: string | null; orientation: string };
      expect(body.id).toBe("photo-1");
      expect(body.orientation).toBe(orientation);
      expect(body.caption).toBe("Temuan selang bocor");
      expect(photoStore.get("photo-1")?.orientation).toBe(orientation);
    }
  });

  test("rejects invalid orientation value with 400", async () => {
    seedPhoto();
    const res = await photosApp.request("/photo-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orientation: "diagonal" }),
    });
    expect(res.status).toBe(400);
    expect(photoStore.get("photo-1")?.orientation).toBe("auto");
  });

  test("rejects empty payload with 400", async () => {
    seedPhoto();
    const res = await photosApp.request("/photo-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/safety-patrol-reports/findings/:fid (orientation)", () => {
  beforeEach(() => {
    photoStore.clear();
    findingStore.clear();
    activeCompanyId = "comp-a";
  });

  test("updates orientation to horizontal, vertical, and auto while preserving description", async () => {
    seedFinding();
    for (const orientation of ["horizontal", "vertical", "auto"] as const) {
      const res = await patrolApp.request("/findings/finding-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orientation }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as FindingRow;
      expect(body.id).toBe("finding-1");
      expect(body.orientation).toBe(orientation);
      expect(body.description).toBe("Kabel listrik melintang di koridor");
      expect(findingStore.get("finding-1")?.orientation).toBe(orientation);
    }
  });

  test("rejects invalid orientation value with 400", async () => {
    seedFinding();
    const res = await patrolApp.request("/findings/finding-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orientation: "landscape" }),
    });
    expect(res.status).toBe(400);
    expect(findingStore.get("finding-1")?.orientation).toBe("auto");
  });

  test("rejects empty payload with 400", async () => {
    seedFinding();
    const res = await patrolApp.request("/findings/finding-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
