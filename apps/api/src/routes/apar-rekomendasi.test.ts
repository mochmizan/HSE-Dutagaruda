/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createMiddleware } from "hono/factory";
import { aparPeriodRecommendations, aparUnits, sites, zones } from "../db/schema.js";

interface SiteRow {
  id: string;
  companyId: string;
  name: string;
}

interface ZoneRow {
  id: string;
  companyId: string;
  siteId: string;
  name: string;
}

interface AparUnitRow {
  id: string;
  companyId: string;
  siteId: string;
  zoneId: string;
  kode: string;
  tahun: number | null;
  jenis: "POWDER" | "CO2" | "FOAM" | "OTHER" | null;
  ukuran: string | null;
  tanggalRefill: string | null;
  expiredDate: string;
  sortOrder: number;
  createdAt: Date;
}

interface RecommendationRow {
  id: string;
  companyId: string;
  siteId: string;
  period: string;
  content: string;
  updatedAt: Date;
}

const siteStore = new Map<string, SiteRow>();
const zoneStore = new Map<string, ZoneRow>();
const unitStore = new Map<string, AparUnitRow>();
const recStore = new Map<string, RecommendationRow>();
let activeCompanyId = "comp-a";

function recKey(companyId: string, siteId: string, period: string): string {
  return `${companyId}::${siteId}::${period}`;
}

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

function matchSite(row: SiteRow, f: Record<string, unknown>): boolean {
  if ("id" in f && row.id !== f.id) return false;
  if ("company_id" in f && row.companyId !== f.company_id) return false;
  return true;
}

function matchZone(row: ZoneRow, f: Record<string, unknown>): boolean {
  if ("id" in f && row.id !== f.id) return false;
  if ("company_id" in f && row.companyId !== f.company_id) return false;
  if ("site_id" in f && row.siteId !== f.site_id) return false;
  return true;
}

function matchUnit(row: AparUnitRow, f: Record<string, unknown>): boolean {
  if ("id" in f && row.id !== f.id) return false;
  if ("company_id" in f && row.companyId !== f.company_id) return false;
  if ("site_id" in f && row.siteId !== f.site_id) return false;
  return true;
}

function matchRec(row: RecommendationRow, f: Record<string, unknown>): boolean {
  if ("company_id" in f && row.companyId !== f.company_id) return false;
  if ("site_id" in f && row.siteId !== f.site_id) return false;
  if ("period" in f && row.period !== f.period) return false;
  return true;
}

const fakeDb = {
  select: (projection?: Record<string, unknown>) => ({
    from: (table: unknown) => ({
      where: (expr: unknown) => {
        const filters = extractEqFilters(expr);
        if (projection && "maks" in projection && table === aparUnits) {
          const rows = [...unitStore.values()].filter((r) => matchUnit(r, filters));
          const maks = rows.reduce((m, r) => Math.max(m, r.sortOrder), -1);
          return Promise.resolve([{ maks }]);
        }
        return {
          limit: async (n: number) => {
            if (table === sites) {
              return [...siteStore.values()].filter((r) => matchSite(r, filters)).slice(0, n);
            }
            if (table === zones) {
              return [...zoneStore.values()].filter((r) => matchZone(r, filters)).slice(0, n);
            }
            if (table === aparUnits) {
              return [...unitStore.values()].filter((r) => matchUnit(r, filters)).slice(0, n);
            }
            if (table === aparPeriodRecommendations) {
              return [...recStore.values()].filter((r) => matchRec(r, filters)).slice(0, n);
            }
            return [];
          },
        };
      },
    }),
  }),
  insert: (table: unknown) => ({
    values: (val: Record<string, unknown>) => ({
      returning: async () => {
        if (table === aparUnits) {
          const row: AparUnitRow = {
            id: String(val.id),
            companyId: String(val.companyId),
            siteId: String(val.siteId),
            zoneId: String(val.zoneId),
            kode: String(val.kode),
            tahun: (val.tahun as number | undefined) ?? null,
            jenis: (val.jenis as AparUnitRow["jenis"]) ?? null,
            ukuran: (val.ukuran as string | undefined) ?? null,
            tanggalRefill:
              val.tanggalRefill === undefined ? null : (val.tanggalRefill as string | null),
            expiredDate: String(val.expiredDate),
            sortOrder: Number(val.sortOrder ?? 0),
            createdAt: new Date("2026-09-01T00:00:00.000Z"),
          };
          unitStore.set(row.id, row);
          return [row];
        }
        return [];
      },
      onConflictDoUpdate: (opts: { set: Partial<RecommendationRow> }) => ({
        returning: async () => {
          if (table === aparPeriodRecommendations) {
            const key = recKey(String(val.companyId), String(val.siteId), String(val.period));
            const existing = recStore.get(key);
            const row: RecommendationRow = existing
              ? {
                  ...existing,
                  content: String(opts.set.content ?? val.content ?? ""),
                  updatedAt: (opts.set.updatedAt as Date | undefined) ?? new Date(),
                }
              : {
                  id: String(val.id),
                  companyId: String(val.companyId),
                  siteId: String(val.siteId),
                  period: String(val.period),
                  content: String(val.content ?? ""),
                  updatedAt: (val.updatedAt as Date | undefined) ?? new Date(),
                };
            recStore.set(key, row);
            return [row];
          }
          return [];
        },
      }),
    }),
  }),
  update: (table: unknown) => ({
    set: (patch: Partial<AparUnitRow>) => ({
      where: (expr: unknown) => ({
        returning: async () => {
          if (table !== aparUnits) return [];
          const filters = extractEqFilters(expr);
          const updated: AparUnitRow[] = [];
          for (const row of unitStore.values()) {
            if (matchUnit(row, filters)) {
              const next: AparUnitRow = { ...row, ...patch };
              unitStore.set(row.id, next);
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

const { aparUnitsApp } = await import("./units.js");
const { aparInspectionsApp } = await import("./inspections.js");

describe("APAR tanggalRefill & site-level rekomendasi", () => {
  beforeEach(() => {
    siteStore.clear();
    zoneStore.clear();
    unitStore.clear();
    recStore.clear();
    activeCompanyId = "comp-a";

    siteStore.set("site-a", { id: "site-a", companyId: "comp-a", name: "Kantor Pusat" });
    siteStore.set("site-b", { id: "site-b", companyId: "comp-b", name: "Cabang Lain" });
    zoneStore.set("zone-a", {
      id: "zone-a",
      companyId: "comp-a",
      siteId: "site-a",
      name: "Lantai 1",
    });
  });

  test("POST and PATCH /apar-units persist, update, and clear tanggalRefill", async () => {
    const createRes = await aparUnitsApp.request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        zoneId: "zone-a",
        kode: "APAR 01",
        tahun: 2025,
        jenis: "POWDER",
        ukuran: "3 kg",
        tanggalRefill: "2025-04-12",
        expiredDate: "2027-04-12",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as AparUnitRow;
    expect(created.tanggalRefill).toBe("2025-04-12");

    const patchRes = await aparUnitsApp.request(`/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tanggalRefill: "2026-01-20" }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as AparUnitRow;
    expect(patched.tanggalRefill).toBe("2026-01-20");

    const clearRes = await aparUnitsApp.request(`/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tanggalRefill: null }),
    });
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as AparUnitRow;
    expect(cleared.tanggalRefill).toBeNull();
  });

  test("GET and PUT /rekomendasi normalize period and upsert per site+period", async () => {
    const emptyRes = await aparInspectionsApp.request("/rekomendasi?siteId=site-a&period=2026-09");
    expect(emptyRes.status).toBe(200);
    const emptyBody = (await emptyRes.json()) as {
      siteId: string;
      period: string;
      content: string;
      updatedAt: string | null;
    };
    expect(emptyBody.siteId).toBe("site-a");
    expect(emptyBody.period).toBe("2026-09-01");
    expect(emptyBody.content).toBe("");
    expect(emptyBody.updatedAt).toBeNull();

    const put1 = await aparInspectionsApp.request("/rekomendasi", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        period: "2026-09",
        content: "Segera refill APAR 02 dan ganti selang APAR 04.",
      }),
    });
    expect(put1.status).toBe(200);
    const put1Body = (await put1.json()) as {
      siteId: string;
      period: string;
      content: string;
      updatedAt: string;
    };
    expect(put1Body.period).toBe("2026-09-01");
    expect(put1Body.content).toBe("Segera refill APAR 02 dan ganti selang APAR 04.");
    expect(put1Body.updatedAt).toBeTruthy();

    const put2 = await aparInspectionsApp.request("/rekomendasi", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        period: "2026-09-18",
        content: "Refill APAR 02 dijadwalkan minggu depan.",
      }),
    });
    expect(put2.status).toBe(200);
    const put2Body = (await put2.json()) as { period: string; content: string };
    expect(put2Body.period).toBe("2026-09-01");
    expect(put2Body.content).toBe("Refill APAR 02 dijadwalkan minggu depan.");
    expect(recStore.size).toBe(1);

    const getRes = await aparInspectionsApp.request("/rekomendasi?siteId=site-a&period=2026-09-25");
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as { period: string; content: string };
    expect(getBody.period).toBe("2026-09-01");
    expect(getBody.content).toBe("Refill APAR 02 dijadwalkan minggu depan.");
  });

  test("GET and PUT /rekomendasi isolate sites across companies", async () => {
    activeCompanyId = "comp-a";
    const getOther = await aparInspectionsApp.request("/rekomendasi?siteId=site-b&period=2026-09");
    expect(getOther.status).toBe(404);

    const putOther = await aparInspectionsApp.request("/rekomendasi", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-b",
        period: "2026-09",
        content: "Coba tulis lintas perusahaan",
      }),
    });
    expect(putOther.status).toBe(404);
    expect(recStore.size).toBe(0);
  });
});
