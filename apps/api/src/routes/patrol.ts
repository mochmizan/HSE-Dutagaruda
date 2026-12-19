import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, gt, gte, inArray, lt } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db/client.js";
import {
  safetyPatrolChecklists,
  safetyPatrolFindings,
  safetyPatrolReports,
  sites,
} from "../db/schema.js";
import { companyId, requireSession } from "../auth/middleware.js";
import {
  deleteObjectsBestEffort,
  listPage,
  newId,
  notFound,
  parseAndStoreImage,
  periodRange,
} from "./helpers.js";
import { snapshotToTrash } from "./trash-helper.js";
import { presignedGet } from "../storage.js";
import {
  idParamSchema,
  listQuerySchema,
  patrolChecklistBodySchema,
  patrolChecklistQuerySchema,
  patrolFindingBodySchema,
  patrolReportBodySchema,
  photoOrientationSchema,
  type PhotoOrientation,
} from "./schemas.js";

function normalizeChecklistPeriod(period: string): string {
  return `${period.slice(0, 7)}-01`;
}

const findingParamSchema = idParamSchema.extend({ fid: z.string().min(1) });

const findingPhotoFormSchema = z.object({
  description: z.string().min(1, "Uraian temuan wajib diisi."),
  locationNote: z.string().optional(),
});

const findingPatchSchema = z
  .object({
    description: z.string().trim().min(1, "Uraian temuan wajib diisi.").optional(),
    locationNote: z.string().nullable().optional(),
    orientation: photoOrientationSchema.optional(),
  })
  .refine(
    (data) =>
      data.description !== undefined ||
      data.locationNote !== undefined ||
      data.orientation !== undefined,
    { message: "Minimal satu kolom harus diisi." },
  );

export const patrolApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", listQuerySchema), async (c) => {
  const { cursor, limit, siteId, period } = c.req.valid("query");
  const owned = companyId(c);
  const rentang = period ? periodRange(period) : null;
  const page = await listPage({
    limit,
    fetch: (n) =>
      db
        .select()
        .from(safetyPatrolReports)
        .where(
          and(
            eq(safetyPatrolReports.companyId, owned),
            siteId ? eq(safetyPatrolReports.siteId, siteId) : undefined,
            rentang ? gte(safetyPatrolReports.patrolDate, rentang.from) : undefined,
            rentang ? lt(safetyPatrolReports.patrolDate, rentang.to) : undefined,
            cursor ? gt(safetyPatrolReports.id, cursor) : undefined,
          ),
        )
        .orderBy(asc(safetyPatrolReports.id))
        .limit(n),
  });
  // Sertakan temuan dalam satu query. Sebelumnya klien memanggil satu request
  // per laporan, jadi 40 laporan berarti 41 round trip hanya untuk membuka
  // halaman patroli.
  const ids = page.items.map((r) => r.id);
  const temuan = ids.length
    ? await db
        .select()
        .from(safetyPatrolFindings)
        .where(
          and(
            eq(safetyPatrolFindings.companyId, owned),
            inArray(safetyPatrolFindings.reportId, ids),
          ),
        )
        .orderBy(asc(safetyPatrolFindings.createdAt))
    : [];
  const perLaporan = new Map<string, typeof temuan>();
  for (const f of temuan) {
    const daftar = perLaporan.get(f.reportId);
    if (daftar) daftar.push(f);
    else perLaporan.set(f.reportId, [f]);
  }
  return c.json({
    ...page,
    items: page.items.map((r) => ({ ...r, findings: perLaporan.get(r.id) ?? [] })),
  });
  })

  .post("/", zValidator("json", patrolReportBodySchema), async (c) => {
  const body = c.req.valid("json");
  const owned = companyId(c);
  const user = c.get("user");
  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, body.siteId), eq(sites.companyId, owned)))
    .limit(1);
  if (site.length === 0) throw notFound("Lokasi");
  const [row] = await db
    .insert(safetyPatrolReports)
    .values({
      id: newId(),
      companyId: owned,
      siteId: body.siteId,
      patrolDate: body.patrolDate,
      inspectorUserId: user.id,
    })
    .returning();
  return c.json(row, 201);
  })

  .get("/checklists", zValidator("query", patrolChecklistQuerySchema), async (c) => {
  const { siteId, variant, period } = c.req.valid("query");
  const owned = companyId(c);
  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.companyId, owned)))
    .limit(1);
  if (site.length === 0) throw notFound("Lokasi");
  const normalizedPeriod = normalizeChecklistPeriod(period);
  const rows = await db
    .select()
    .from(safetyPatrolChecklists)
    .where(
      and(
        eq(safetyPatrolChecklists.companyId, owned),
        eq(safetyPatrolChecklists.siteId, siteId),
        eq(safetyPatrolChecklists.variant, variant),
        eq(safetyPatrolChecklists.period, normalizedPeriod),
      ),
    )
    .limit(1);
  return c.json({ checklist: rows[0] ?? null });
  })

  .put("/checklists", zValidator("json", patrolChecklistBodySchema), async (c) => {
  const body = c.req.valid("json");
  const owned = companyId(c);
  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, body.siteId), eq(sites.companyId, owned)))
    .limit(1);
  if (site.length === 0) throw notFound("Lokasi");
  const normalizedPeriod = normalizeChecklistPeriod(body.period);
  const now = new Date();
  const docNo = body.docNo !== undefined ? body.docNo : "DPP/FO/48/K3/02/01";
  const effectiveDate = body.effectiveDate ?? "";
  const revision = body.revision ?? "";
  const inspectorName = body.inspectorName ?? "";
  const kesimpulan = body.kesimpulan ?? "";
  const rekomendasi = body.rekomendasi ?? "";
  const inspectionDate = body.inspectionDate ?? null;

  const [row] = await db
    .insert(safetyPatrolChecklists)
    .values({
      id: newId(),
      companyId: owned,
      siteId: body.siteId,
      variant: body.variant,
      period: normalizedPeriod,
      inspectionDate,
      docNo,
      effectiveDate,
      revision,
      inspectorName,
      items: body.items,
      kesimpulan,
      rekomendasi,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        safetyPatrolChecklists.companyId,
        safetyPatrolChecklists.siteId,
        safetyPatrolChecklists.variant,
        safetyPatrolChecklists.period,
      ],
      set: {
        inspectionDate,
        docNo,
        effectiveDate,
        revision,
        inspectorName,
        items: body.items,
        kesimpulan,
        rekomendasi,
        updatedAt: now,
      },
    })
    .returning();
  return c.json({ checklist: row });
  })

  .get("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(safetyPatrolReports)
    .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Laporan patroli");
  const findings = await db
    .select()
    .from(safetyPatrolFindings)
    .where(eq(safetyPatrolFindings.reportId, id));
  return c.json({ ...rows[0], findings });
  })

  .patch(
  "/:id",
  zValidator("param", idParamSchema),
  zValidator("json", patrolReportBodySchema.partial()),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const rows = await db
      .select()
      .from(safetyPatrolReports)
      .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
      .limit(1);
    if (rows.length === 0) throw notFound("Laporan patroli");
    const body = c.req.valid("json");
    if (body.siteId) {
      const site = await db
        .select()
        .from(sites)
        .where(and(eq(sites.id, body.siteId), eq(sites.companyId, owned)))
        .limit(1);
      if (site.length === 0) throw notFound("Lokasi");
    }
    const [row] = await db
      .update(safetyPatrolReports)
      .set(body)
      .where(eq(safetyPatrolReports.id, id))
      .returning();
    return c.json(row);
  },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(safetyPatrolReports)
    .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Laporan patroli");
  const olds = await db
    .select({ s3Key: safetyPatrolFindings.s3Key })
    .from(safetyPatrolFindings)
    .where(eq(safetyPatrolFindings.reportId, id));
  await db.delete(safetyPatrolFindings).where(eq(safetyPatrolFindings.reportId, id));
  await db.delete(safetyPatrolReports).where(eq(safetyPatrolReports.id, id));
  await deleteObjectsBestEffort(olds.map((o) => o.s3Key));
  return c.json({ ok: true });
  })

  .get("/:id/findings", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const head = await db
    .select()
    .from(safetyPatrolReports)
    .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
    .limit(1);
  if (head.length === 0) throw notFound("Laporan patroli");
  const rows = await db
    .select()
    .from(safetyPatrolFindings)
    .where(eq(safetyPatrolFindings.reportId, id));
  return c.json({ items: rows });
  })

  .post(
  "/:id/findings",
  zValidator("param", idParamSchema),
  zValidator("json", patrolFindingBodySchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const head = await db
      .select()
      .from(safetyPatrolReports)
      .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
      .limit(1);
    if (head.length === 0) throw notFound("Laporan patroli");
    const body = c.req.valid("json");
    const [row] = await db
      .insert(safetyPatrolFindings)
      .values({ id: newId(), companyId: owned, reportId: id, ...body })
      .returning();
    return c.json(row, 201);
  },
  )

  .post(
  "/:id/findings/photo",
  zValidator("param", idParamSchema),
  zValidator("form", findingPhotoFormSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const head = await db
      .select()
      .from(safetyPatrolReports)
      .where(and(eq(safetyPatrolReports.id, id), eq(safetyPatrolReports.companyId, owned)))
      .limit(1);
    if (head.length === 0) throw notFound("Laporan patroli");
    const form = c.req.valid("form");
    const body = await c.req.parseBody();
    const stored = await parseAndStoreImage({
      file: body.file,
      companyId: owned,
      prefix: "foto",
      maxMb: 8,
      label: "foto",
    });
    const [row] = await db
      .insert(safetyPatrolFindings)
      .values({
        id: stored.id,
        companyId: owned,
        reportId: id,
        description: form.description,
        s3Key: stored.key,
        mime: stored.mime,
        bytes: stored.bytes,
        sha256: stored.sha256,
        locationNote: form.locationNote ?? null,
      })
      .returning();
    return c.json(row, 201);
  },
  )

  .get("/findings/:fid/photo", zValidator("param", findingParamSchema.pick({ fid: true })), async (c) => {
  const { fid } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(safetyPatrolFindings)
    .where(and(eq(safetyPatrolFindings.id, fid), eq(safetyPatrolFindings.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Temuan patroli");
  const url = await presignedGet(rows[0].s3Key, 60);
  return c.redirect(url, 302);
  })

  .patch(
  "/findings/:fid",
  zValidator("param", findingParamSchema.pick({ fid: true })),
  zValidator("json", findingPatchSchema),
  async (c) => {
    const { fid } = c.req.valid("param");
    const owned = companyId(c);
    const body = c.req.valid("json");
    const existing = await db
      .select()
      .from(safetyPatrolFindings)
      .where(and(eq(safetyPatrolFindings.id, fid), eq(safetyPatrolFindings.companyId, owned)))
      .limit(1);
    if (existing.length === 0) throw notFound("Temuan patroli");
    const patch: {
      description?: string;
      locationNote?: string | null;
      orientation?: PhotoOrientation;
    } = {};
    if (body.description !== undefined) {
      patch.description = body.description;
    }
    if (body.locationNote !== undefined) {
      patch.locationNote = body.locationNote;
    }
    if (body.orientation !== undefined) {
      patch.orientation = body.orientation;
    }
    const [row] = await db
      .update(safetyPatrolFindings)
      .set(patch)
      .where(and(eq(safetyPatrolFindings.id, fid), eq(safetyPatrolFindings.companyId, owned)))
      .returning();
    return c.json(row);
  },
  )

  .delete("/findings/:fid", zValidator("param", findingParamSchema.pick({ fid: true })), async (c) => {
  const { fid } = c.req.valid("param");
  const owned = companyId(c);
  const user = c.get("user");
  const deletedBy = user.name || user.email || user.id;
  const rows = await db
    .select()
    .from(safetyPatrolFindings)
    .where(and(eq(safetyPatrolFindings.id, fid), eq(safetyPatrolFindings.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Temuan patroli");
  const reportRows = await db
    .select()
    .from(safetyPatrolReports)
    .where(
      and(
        eq(safetyPatrolReports.id, rows[0].reportId),
        eq(safetyPatrolReports.companyId, owned),
      ),
    )
    .limit(1);
  await db.transaction(async (tx) => {
    await snapshotToTrash(tx, {
      companyId: owned,
      entityType: "patrol_finding",
      entityId: fid,
      label: rows[0].description.slice(0, 80),
      payload: { finding: rows[0], report: reportRows[0] ?? null },
      deletedBy,
    });
    await tx.delete(safetyPatrolFindings).where(eq(safetyPatrolFindings.id, fid));
  });
  return c.json({ ok: true });
});
