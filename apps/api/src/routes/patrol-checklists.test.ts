/// <reference types="bun-types" />
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createMiddleware } from "hono/factory";
import { safetyPatrolChecklists, sites } from "../db/schema.js";

interface SiteRow {
  id: string;
  companyId: string;
  name: string;
}

interface ChecklistItem {
  no: number;
  answer: "YA" | "TIDAK" | "NA";
  comment: string;
}

interface ChecklistRow {
  id: string;
  companyId: string;
  siteId: string;
  variant: string;
  period: string;
  inspectionDate: string | null;
  docNo: string;
  effectiveDate: string;
  revision: string;
  inspectorName: string;
  items: ChecklistItem[];
  kesimpulan: string;
  rekomendasi: string;
  updatedAt: Date;
}

const siteStore = new Map<string, SiteRow>();
const checklistStore = new Map<string, ChecklistRow>();
let activeCompanyId = "comp-a";

function checklistKey(companyId: string, siteId: string, variant: string, period: string): string {
  return `${companyId}::${siteId}::${variant}::${period}`;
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

function matchChecklist(row: ChecklistRow, f: Record<string, unknown>): boolean {
  if ("company_id" in f && row.companyId !== f.company_id) return false;
  if ("site_id" in f && row.siteId !== f.site_id) return false;
  if ("variant" in f && row.variant !== f.variant) return false;
  if ("period" in f && row.period !== f.period) return false;
  return true;
}

const fakeDb = {
  select: () => ({
    from: (table: unknown) => ({
      where: (expr: unknown) => {
        const filters = extractEqFilters(expr);
        return {
          limit: async (n: number) => {
            if (table === sites) {
              return [...siteStore.values()].filter((r) => matchSite(r, filters)).slice(0, n);
            }
            if (table === safetyPatrolChecklists) {
              return [...checklistStore.values()]
                .filter((r) => matchChecklist(r, filters))
                .slice(0, n);
            }
            return [];
          },
        };
      },
    }),
  }),
  insert: (table: unknown) => ({
    values: (val: Record<string, unknown>) => ({
      onConflictDoUpdate: (opts: { set: Partial<ChecklistRow> }) => ({
        returning: async () => {
          if (table !== safetyPatrolChecklists) return [];
          const key = checklistKey(
            String(val.companyId),
            String(val.siteId),
            String(val.variant),
            String(val.period),
          );
          const existing = checklistStore.get(key);
          const row: ChecklistRow = existing
            ? {
                ...existing,
                inspectionDate:
                  opts.set.inspectionDate !== undefined
                    ? opts.set.inspectionDate
                    : existing.inspectionDate,
                docNo: opts.set.docNo ?? existing.docNo,
                effectiveDate: opts.set.effectiveDate ?? existing.effectiveDate,
                revision: opts.set.revision ?? existing.revision,
                inspectorName: opts.set.inspectorName ?? existing.inspectorName,
                items: (opts.set.items as ChecklistItem[] | undefined) ?? existing.items,
                kesimpulan: opts.set.kesimpulan ?? existing.kesimpulan,
                rekomendasi: opts.set.rekomendasi ?? existing.rekomendasi,
                updatedAt: opts.set.updatedAt ?? new Date(),
              }
            : {
                id: String(val.id),
                companyId: String(val.companyId),
                siteId: String(val.siteId),
                variant: String(val.variant),
                period: String(val.period),
                inspectionDate: (val.inspectionDate as string | null) ?? null,
                docNo: String(val.docNo ?? "DPP/FO/48/K3/02/01"),
                effectiveDate: String(val.effectiveDate ?? ""),
                revision: String(val.revision ?? ""),
                inspectorName: String(val.inspectorName ?? ""),
                items: (val.items as ChecklistItem[]) ?? [],
                kesimpulan: String(val.kesimpulan ?? ""),
                rekomendasi: String(val.rekomendasi ?? ""),
                updatedAt: (val.updatedAt as Date) ?? new Date(),
              };
          checklistStore.set(key, row);
          return [row];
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

const SAMPLE_ITEMS: ChecklistItem[] = [
  { no: 1, answer: "YA", comment: "APD tersedia lengkap" },
  { no: 2, answer: "YA", comment: "Sign K3 terpasang" },
  { no: 3, answer: "TIDAK", comment: "Perlu perapian gudang" },
  { no: 4, answer: "YA", comment: "" },
  { no: 5, answer: "NA", comment: "Jadwal bulan depan" },
  { no: 6, answer: "TIDAK", comment: "Semua patuh" },
  { no: 7, answer: "TIDAK", comment: "Nihil" },
];

describe("Safety Patrol Checklists (DPP/FO/48/K3/02/01)", () => {
  beforeEach(() => {
    siteStore.clear();
    checklistStore.clear();
    activeCompanyId = "comp-a";

    siteStore.set("site-a", { id: "site-a", companyId: "comp-a", name: "Kantor Pusat" });
    siteStore.set("site-b", { id: "site-b", companyId: "comp-b", name: "Cabang Lain" });
  });

  test("GET /checklists returns null before save", async () => {
    const res = await patrolApp.request(
      "/checklists?siteId=site-a&variant=keamanan&period=2026-10",
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { checklist: ChecklistRow | null };
    expect(json.checklist).toBeNull();
  });

  test("PUT /checklists creates and upserts on same site, variant, and period", async () => {
    const createRes = await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10",
        inspectionDate: "2026-10-15",
        inspectorName: "Ahmad Mizan",
        items: SAMPLE_ITEMS,
        kesimpulan: "Kondisi lokasi aman",
        rekomendasi: "Lanjutkan inspeksi rutin",
      }),
    });
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as { checklist: ChecklistRow };
    expect(created.checklist.period).toBe("2026-10-01");
    expect(created.checklist.docNo).toBe("DPP/FO/48/K3/02/01");
    expect(created.checklist.items).toHaveLength(7);

    const updateRes = await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10-20",
        inspectionDate: "2026-10-20",
        inspectorName: "Budi Santoso",
        items: SAMPLE_ITEMS.map((item) =>
          item.no === 3 ? { ...item, answer: "YA", comment: "Sudah dirapikan" } : item,
        ),
        kesimpulan: "Semua sesuai standar",
        rekomendasi: "Pertahankan 5R",
      }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as { checklist: ChecklistRow };
    expect(updated.checklist.id).toBe(created.checklist.id);
    expect(updated.checklist.inspectorName).toBe("Budi Santoso");
    expect(updated.checklist.items[2].answer).toBe("YA");
    expect(updated.checklist.kesimpulan).toBe("Semua sesuai standar");

    const getRes = await patrolApp.request(
      "/checklists?siteId=site-a&variant=keamanan&period=2026-10",
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as { checklist: ChecklistRow | null };
    expect(fetched.checklist?.id).toBe(created.checklist.id);
    expect(fetched.checklist?.rekomendasi).toBe("Pertahankan 5R");
  });

  test("keeps keamanan and kebersihan checklists separate on same site and period", async () => {
    await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10",
        inspectorName: "Inspektor Keamanan",
        items: SAMPLE_ITEMS,
        kesimpulan: "Aman",
      }),
    });

    await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "kebersihan",
        period: "2026-10",
        inspectorName: "Inspektor Kebersihan",
        items: SAMPLE_ITEMS,
        kesimpulan: "Bersih",
      }),
    });

    const secRes = await patrolApp.request(
      "/checklists?siteId=site-a&variant=keamanan&period=2026-10",
    );
    const clnRes = await patrolApp.request(
      "/checklists?siteId=site-a&variant=kebersihan&period=2026-10",
    );
    const sec = (await secRes.json()) as { checklist: ChecklistRow };
    const cln = (await clnRes.json()) as { checklist: ChecklistRow };
    expect(sec.checklist.id).not.toBe(cln.checklist.id);
    expect(sec.checklist.kesimpulan).toBe("Aman");
    expect(cln.checklist.kesimpulan).toBe("Bersih");
  });

  test("rejects invalid answer with 400", async () => {
    const res = await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10",
        items: [{ no: 1, answer: "MUNGKIN", comment: "" }],
      }),
    });
    expect(res.status).toBe(400);
  });

  test("enforces cross-company isolation on GET and PUT", async () => {
    await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10",
        items: SAMPLE_ITEMS,
      }),
    });

    activeCompanyId = "comp-b";

    const getOther = await patrolApp.request(
      "/checklists?siteId=site-a&variant=keamanan&period=2026-10",
    );
    expect(getOther.status).toBe(404);

    const putOther = await patrolApp.request("/checklists", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: "site-a",
        variant: "keamanan",
        period: "2026-10",
        items: SAMPLE_ITEMS,
      }),
    });
    expect(putOther.status).toBe(404);
  });
});
