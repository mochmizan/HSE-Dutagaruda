import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { auth } from "../auth/config.js";
import { db } from "../db/client.js";
import { member, organization } from "../db/auth-schema.js";
import {
  aparInspections,
  aparPeriodRecommendations,
  aparUnits,
  companies,
  hydrantInspections,
  hydrantUnits,
  p3kBoxes,
  p3kInspectionItems,
  p3kInspections,
  pdfJobs,
  photos,
  projectMaps,
  projectPreferences,
  safetyPatrolChecklists,
  safetyPatrolFindings,
  safetyPatrolReports,
  sites,
  sopCategories,
  sopFiles,
  trashItems,
  zones,
} from "../db/schema.js";
import { companyId, requireSession } from "../auth/middleware.js";
import {
  blockedByChildren,
  deleteObjectsBestEffort,
  listPage,
  newId,
  notFound,
} from "./helpers.js";
import { collectS3Keys, snapshotToTrash } from "./trash-helper.js";
import {
  companyBodySchema,
  idParamSchema,
  listQuerySchema,
  proyekAktifSchema,
  siteBodySchema,
  zoneBodySchema,
} from "./schemas.js";

export const companiesApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", listQuerySchema), async (c) => {
  const { cursor, limit } = c.req.valid("query");
  const owned = companyId(c);
  const page = await listPage({
    limit,
    fetch: (n) =>
      db
        .select()
        .from(companies)
        .where(and(eq(companies.id, owned), cursor ? gt(companies.id, cursor) : undefined))
        .orderBy(asc(companies.id))
        .limit(n),
  });
  return c.json(page);
  })

  .post("/", zValidator("json", companyBodySchema), async () => {
  throw new HTTPException(403, {
    message: "Gunakan /api/projects untuk membuat proyek baru.",
  });
  })

  .get("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  if (id !== owned) throw notFound("Perusahaan");
  const rows = await db.select().from(companies).where(eq(companies.id, owned)).limit(1);
  if (rows.length === 0) throw notFound("Perusahaan");
  return c.json(rows[0]);
  })

  .patch(
  "/:id",
  zValidator("param", idParamSchema),
  zValidator("json", companyBodySchema.partial()),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    if (id !== owned) throw notFound("Perusahaan");
    const body = c.req.valid("json");
    const rows = await db.select().from(companies).where(eq(companies.id, owned)).limit(1);
    if (rows.length === 0) throw notFound("Perusahaan");
    const [row] = await db.update(companies).set(body).where(eq(companies.id, owned)).returning();
    return c.json(row);
  },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  if (id !== owned) throw notFound("Perusahaan");
  const rows = await db.select().from(companies).where(eq(companies.id, owned)).limit(1);
  if (rows.length === 0) throw notFound("Perusahaan");
  const kids = await db
    .select({ id: sites.id })
    .from(sites)
    .where(eq(sites.companyId, owned))
    .limit(1);
  if (kids.length > 0) throw blockedByChildren("Perusahaan");
  await db.delete(companies).where(eq(companies.id, owned));
  return c.json({ ok: true });
});

export const clientsApp = new Hono()
  .use("*", requireSession)
  .route("/", companiesApp);

/** Slug unik organisasi dari nama (kolom slug wajib unik). */
function slugProyek(nama: string): string {
  const dasar =
    nama
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "proyek";
  return `${dasar}-${newId().slice(0, 8).toLowerCase()}`;
}

function pemintaId(c: { get(key: string): { id: string } }): string {
  return (c.get("user") as { id: string }).id;
}

async function wajibAnggota(organizationId: string, userId: string): Promise<void> {
  const shots = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  if (shots.length === 0) throw notFound("Proyek");
}

async function catatProyekAktif(
  userId: string,
  organizationId: string,
  executor: Pick<typeof db, "insert"> = db,
): Promise<void> {
  await executor
    .insert(projectPreferences)
    .values({ userId, projectId: organizationId })
    .onConflictDoUpdate({
      target: projectPreferences.userId,
      set: { projectId: organizationId, updatedAt: new Date() },
    });
}

export const proyekAktifApp = new Hono()
  .get("/", async (c) => {
    const sesi = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sesi?.user?.id) {
      throw new HTTPException(401, { message: "Sesi tidak valid. Masuk terlebih dahulu." });
    }
    const rows = await db
      .select({ projectId: projectPreferences.projectId })
      .from(projectPreferences)
      .where(eq(projectPreferences.userId, sesi.user.id))
      .limit(1);
    const tersimpan = rows[0]?.projectId ?? null;
    if (!tersimpan) return c.json({ organizationId: null });
    const anggota = await db
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.organizationId, tersimpan), eq(member.userId, sesi.user.id)))
      .limit(1);
    if (anggota.length === 0) {
      await db.delete(projectPreferences).where(eq(projectPreferences.userId, sesi.user.id));
      return c.json({ organizationId: null });
    }
    return c.json({ organizationId: tersimpan });
  })

  .post("/", requireSession, zValidator("json", proyekAktifSchema), async (c) => {
    const { organizationId } = c.req.valid("json");
    const userId = pemintaId(c);
    await wajibAnggota(organizationId, userId);
    await catatProyekAktif(userId, organizationId);
    return c.json({ organizationId });
  });

export const projectsApp = new Hono()
  .use("*", requireSession)

  .post("/", zValidator("json", companyBodySchema), async (c) => {
    const body = c.req.valid("json");
    const nama = body.name.trim();
    const id = newId();
    const userId = pemintaId(c);
    await db.transaction(async (tx) => {
      await tx.insert(organization).values({
        id,
        name: nama,
        slug: slugProyek(nama),
        createdAt: new Date(),
      });
      await tx.insert(companies).values({ id, name: nama });
      await tx.insert(member).values({
        id: newId(),
        organizationId: id,
        userId,
        role: "owner",
        createdAt: new Date(),
      });
      await catatProyekAktif(userId, id, tx);
    });
    return c.json({ id, name: nama }, 201);
  })

  .patch(
    "/:id",
    zValidator("param", idParamSchema),
    zValidator("json", companyBodySchema.partial()),
    async (c) => {
      const { id } = c.req.valid("param");
      await wajibAnggota(id, pemintaId(c));
      const body = c.req.valid("json");
      if (body.name !== undefined) {
        const nama = body.name.trim();
        await db.transaction(async (tx) => {
          await tx.update(organization).set({ name: nama }).where(eq(organization.id, id));
          await tx.update(companies).set({ name: nama }).where(eq(companies.id, id));
        });
      }
      const rows = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
      if (rows.length === 0) throw notFound("Proyek");
      return c.json(rows[0]);
    },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const force = c.req.query("force") === "1";
    await wajibAnggota(id, pemintaId(c));
    const kids = await db
      .select({ id: sites.id })
      .from(sites)
      .where(eq(sites.companyId, id))
      .limit(1);
    if (!force && kids.length > 0) throw blockedByChildren("Proyek");

    const s3Keys: string[] = [];
    await db.transaction(async (tx) => {
      if (force) {
        const companyPhotos = await tx
          .select({ s3Key: photos.s3Key })
          .from(photos)
          .where(eq(photos.companyId, id));
        const companyFindings = await tx
          .select({ s3Key: safetyPatrolFindings.s3Key })
          .from(safetyPatrolFindings)
          .where(eq(safetyPatrolFindings.companyId, id));
        const companyMaps = await tx
          .select({ s3Key: projectMaps.s3Key })
          .from(projectMaps)
          .where(eq(projectMaps.companyId, id));
        const companyTrash = await tx
          .select({ payload: trashItems.payload })
          .from(trashItems)
          .where(eq(trashItems.companyId, id));
        const companySopFiles = await tx
          .select({ s3Key: sopFiles.s3Key })
          .from(sopFiles)
          .where(eq(sopFiles.companyId, id));

        for (const r of companyPhotos) if (r.s3Key) s3Keys.push(r.s3Key);
        for (const r of companyFindings) if (r.s3Key) s3Keys.push(r.s3Key);
        for (const r of companyMaps) if (r.s3Key) s3Keys.push(r.s3Key);
        for (const r of companyTrash) s3Keys.push(...collectS3Keys(r.payload));
        for (const r of companySopFiles) if (r.s3Key) s3Keys.push(r.s3Key);

        await tx.delete(sopFiles).where(eq(sopFiles.companyId, id));
        await tx.delete(sopCategories).where(eq(sopCategories.companyId, id));
        await tx.delete(photos).where(eq(photos.companyId, id));
        await tx.delete(hydrantInspections).where(eq(hydrantInspections.companyId, id));
        await tx.delete(aparInspections).where(eq(aparInspections.companyId, id));
        await tx.delete(p3kInspectionItems).where(eq(p3kInspectionItems.companyId, id));
        await tx.delete(p3kInspections).where(eq(p3kInspections.companyId, id));
        await tx.delete(hydrantUnits).where(eq(hydrantUnits.companyId, id));
        await tx.delete(aparUnits).where(eq(aparUnits.companyId, id));
        await tx.delete(p3kBoxes).where(eq(p3kBoxes.companyId, id));
        await tx.delete(safetyPatrolFindings).where(eq(safetyPatrolFindings.companyId, id));
        await tx.delete(safetyPatrolReports).where(eq(safetyPatrolReports.companyId, id));
        await tx.delete(safetyPatrolChecklists).where(eq(safetyPatrolChecklists.companyId, id));
        await tx
          .delete(aparPeriodRecommendations)
          .where(eq(aparPeriodRecommendations.companyId, id));
        await tx.delete(projectMaps).where(eq(projectMaps.companyId, id));
        await tx.delete(zones).where(eq(zones.companyId, id));
        await tx.delete(sites).where(eq(sites.companyId, id));
        await tx.delete(trashItems).where(eq(trashItems.companyId, id));
        await tx.delete(pdfJobs).where(eq(pdfJobs.companyId, id));
      }
      await tx.delete(projectPreferences).where(eq(projectPreferences.projectId, id));
      await tx.delete(organization).where(eq(organization.id, id));
      await tx.delete(companies).where(eq(companies.id, id));
    });
    if (s3Keys.length > 0) {
      await deleteObjectsBestEffort(s3Keys);
    }
    return c.json({ ok: true });
  });

export const sitesApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", listQuerySchema), async (c) => {
  const { cursor, limit, clientId } = c.req.valid("query");
  const owned = companyId(c);
  const scope = clientId ?? owned;
  if (scope !== owned) throw notFound("Lokasi");
  const page = await listPage({
    limit,
    fetch: (n) =>
      db
        .select()
        .from(sites)
        .where(and(eq(sites.companyId, scope), cursor ? gt(sites.id, cursor) : undefined))
        .orderBy(asc(sites.id))
        .limit(n),
  });
  return c.json(page);
  })

  .post("/", zValidator("json", siteBodySchema), async (c) => {
  const body = c.req.valid("json");
  const owned = companyId(c);
  const target = body.companyId ?? owned;
  if (target !== owned) throw notFound("Perusahaan");
  const [row] = await db
    .insert(sites)
    .values({ id: newId(), companyId: target, name: body.name, address: body.address ?? null })
    .returning();
  return c.json(row, 201);
  })

  .get("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, id), eq(sites.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Lokasi");
  return c.json(rows[0]);
  })

  .patch(
  "/:id",
  zValidator("param", idParamSchema),
  zValidator("json", siteBodySchema.partial()),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const rows = await db
      .select()
      .from(sites)
      .where(and(eq(sites.id, id), eq(sites.companyId, owned)))
      .limit(1);
    if (rows.length === 0) throw notFound("Lokasi");
    const body = c.req.valid("json");
    if (body.companyId && body.companyId !== owned) throw notFound("Perusahaan");
    const [row] = await db
      .update(sites)
      .set({ name: body.name, address: body.address })
      .where(eq(sites.id, id))
      .returning();
    return c.json(row);
  },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const force = c.req.query("force") === "1";
  const owned = companyId(c);
  const user = c.get("user");
  const deletedBy = user.name || user.email || user.id;
  const rows = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, id), eq(sites.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Lokasi");

  if (!force) {
    const [zKids, hKids, aKids, bKids, pKids] = await Promise.all([
      db.select({ id: zones.id }).from(zones).where(eq(zones.siteId, id)).limit(1),
      db.select({ id: hydrantUnits.id }).from(hydrantUnits).where(eq(hydrantUnits.siteId, id)).limit(1),
      db.select({ id: aparUnits.id }).from(aparUnits).where(eq(aparUnits.siteId, id)).limit(1),
      db.select({ id: p3kBoxes.id }).from(p3kBoxes).where(eq(p3kBoxes.siteId, id)).limit(1),
      db
        .select({ id: safetyPatrolReports.id })
        .from(safetyPatrolReports)
        .where(eq(safetyPatrolReports.siteId, id))
        .limit(1),
    ]);
    if (
      zKids.length > 0 ||
      hKids.length > 0 ||
      aKids.length > 0 ||
      bKids.length > 0 ||
      pKids.length > 0
    ) {
      throw blockedByChildren("Lokasi");
    }
  }

  await db.transaction(async (tx) => {
    await snapshotToTrash(tx, {
      companyId: owned,
      entityType: "site",
      entityId: id,
      label: `Lokasi ${rows[0].name}`,
      payload: { site: rows[0] },
      deletedBy,
    });

    if (force) {
      const siteZones = await tx
        .select()
        .from(zones)
        .where(and(eq(zones.siteId, id), eq(zones.companyId, owned)));
      const hUnits = await tx
        .select()
        .from(hydrantUnits)
        .where(and(eq(hydrantUnits.siteId, id), eq(hydrantUnits.companyId, owned)));
      const aUnits = await tx
        .select()
        .from(aparUnits)
        .where(and(eq(aparUnits.siteId, id), eq(aparUnits.companyId, owned)));
      const boxes = await tx
        .select()
        .from(p3kBoxes)
        .where(and(eq(p3kBoxes.siteId, id), eq(p3kBoxes.companyId, owned)));
      const patrolReports = await tx
        .select()
        .from(safetyPatrolReports)
        .where(and(eq(safetyPatrolReports.siteId, id), eq(safetyPatrolReports.companyId, owned)));

      const hIds = hUnits.map((u) => u.id);
      const aIds = aUnits.map((u) => u.id);
      const boxIds = boxes.map((b) => b.id);
      const reportIds = patrolReports.map((r) => r.id);

      const hInsp =
        hIds.length > 0
          ? await tx
              .select()
              .from(hydrantInspections)
              .where(inArray(hydrantInspections.unitId, hIds))
          : [];
      const hInspIds = hInsp.map((i) => i.id);
      const hPhotos =
        hInspIds.length > 0
          ? await tx.select().from(photos).where(inArray(photos.hydrantInspectionId, hInspIds))
          : [];

      const aInsp =
        aIds.length > 0
          ? await tx.select().from(aparInspections).where(inArray(aparInspections.unitId, aIds))
          : [];
      const aInspIds = aInsp.map((i) => i.id);
      const aPhotos =
        aInspIds.length > 0
          ? await tx.select().from(photos).where(inArray(photos.aparInspectionId, aInspIds))
          : [];

      const p3kInsp =
        boxIds.length > 0
          ? await tx.select().from(p3kInspections).where(inArray(p3kInspections.boxId, boxIds))
          : [];
      const p3kInspIds = p3kInsp.map((i) => i.id);
      const p3kItems =
        p3kInspIds.length > 0
          ? await tx
              .select()
              .from(p3kInspectionItems)
              .where(inArray(p3kInspectionItems.inspectionId, p3kInspIds))
          : [];

      const patrolFindings =
        reportIds.length > 0
          ? await tx
              .select()
              .from(safetyPatrolFindings)
              .where(inArray(safetyPatrolFindings.reportId, reportIds))
          : [];

      for (const z of siteZones) {
        await snapshotToTrash(tx, {
          companyId: owned,
          entityType: "zone",
          entityId: z.id,
          label: `Zona ${z.name}`,
          payload: { zone: z },
          deletedBy,
        });
      }
      for (const u of hUnits) {
        const uInsp = hInsp.filter((i) => i.unitId === u.id);
        const uInspIdSet = new Set(uInsp.map((i) => i.id));
        const uPhotos = hPhotos.filter(
          (p) => p.hydrantInspectionId !== null && uInspIdSet.has(p.hydrantInspectionId),
        );
        await snapshotToTrash(tx, {
          companyId: owned,
          entityType: "hydrant_unit",
          entityId: u.id,
          label: `Unit Hydrant ${u.kode}`,
          payload: { unit: u, inspections: uInsp, photos: uPhotos },
          deletedBy,
        });
      }
      for (const u of aUnits) {
        const uInsp = aInsp.filter((i) => i.unitId === u.id);
        const uInspIdSet = new Set(uInsp.map((i) => i.id));
        const uPhotos = aPhotos.filter(
          (p) => p.aparInspectionId !== null && uInspIdSet.has(p.aparInspectionId),
        );
        await snapshotToTrash(tx, {
          companyId: owned,
          entityType: "apar_unit",
          entityId: u.id,
          label: `Unit APAR ${u.kode}`,
          payload: { unit: u, inspections: uInsp, photos: uPhotos },
          deletedBy,
        });
      }
      for (const b of boxes) {
        const bInsp = p3kInsp.filter((i) => i.boxId === b.id);
        const bInspIdSet = new Set(bInsp.map((i) => i.id));
        const bItems = p3kItems.filter((it) => bInspIdSet.has(it.inspectionId));
        await snapshotToTrash(tx, {
          companyId: owned,
          entityType: "p3k_box",
          entityId: b.id,
          label: `Kotak P3K ${b.name}`,
          payload: { box: b, inspections: bInsp, items: bItems },
          deletedBy,
        });
      }
      const reportById = new Map(patrolReports.map((r) => [r.id, r]));
      for (const f of patrolFindings) {
        await snapshotToTrash(tx, {
          companyId: owned,
          entityType: "patrol_finding",
          entityId: f.id,
          label: f.description.slice(0, 80),
          payload: { finding: f, report: reportById.get(f.reportId) ?? null },
          deletedBy,
        });
      }

      if (hInspIds.length > 0) {
        await tx.delete(photos).where(inArray(photos.hydrantInspectionId, hInspIds));
        await tx.delete(hydrantInspections).where(inArray(hydrantInspections.id, hInspIds));
      }
      if (aInspIds.length > 0) {
        await tx.delete(photos).where(inArray(photos.aparInspectionId, aInspIds));
        await tx.delete(aparInspections).where(inArray(aparInspections.id, aInspIds));
      }
      if (p3kInspIds.length > 0) {
        await tx
          .delete(p3kInspectionItems)
          .where(inArray(p3kInspectionItems.inspectionId, p3kInspIds));
        await tx.delete(p3kInspections).where(inArray(p3kInspections.id, p3kInspIds));
      }
      if (hIds.length > 0) {
        await tx.delete(hydrantUnits).where(inArray(hydrantUnits.id, hIds));
      }
      if (aIds.length > 0) {
        await tx.delete(aparUnits).where(inArray(aparUnits.id, aIds));
      }
      if (boxIds.length > 0) {
        await tx.delete(p3kBoxes).where(inArray(p3kBoxes.id, boxIds));
      }
      if (reportIds.length > 0) {
        await tx
          .delete(safetyPatrolFindings)
          .where(inArray(safetyPatrolFindings.reportId, reportIds));
        await tx.delete(safetyPatrolReports).where(inArray(safetyPatrolReports.id, reportIds));
      }
      await tx.delete(safetyPatrolChecklists).where(eq(safetyPatrolChecklists.siteId, id));
      await tx
        .delete(aparPeriodRecommendations)
        .where(eq(aparPeriodRecommendations.siteId, id));
      await tx.delete(zones).where(eq(zones.siteId, id));
    }

    await tx.delete(sites).where(eq(sites.id, id));
  });
  return c.json({ ok: true });
});

export const zonesApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", listQuerySchema), async (c) => {
  const { cursor, limit, siteId } = c.req.valid("query");
  const owned = companyId(c);
  const page = await listPage({
    limit,
    fetch: (n) =>
      db
        .select()
        .from(zones)
        .where(
          and(
            eq(zones.companyId, owned),
            siteId ? eq(zones.siteId, siteId) : undefined,
            cursor ? gt(zones.id, cursor) : undefined,
          ),
        )
        .orderBy(asc(zones.id))
        .limit(n),
  });
  return c.json(page);
  })

  .post("/", zValidator("json", zoneBodySchema), async (c) => {
  const body = c.req.valid("json");
  const owned = companyId(c);
  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, body.siteId), eq(sites.companyId, owned)))
    .limit(1);
  if (site.length === 0) throw notFound("Lokasi");
  const namaBersih = body.name.trim();
  const existing = await db
    .select()
    .from(zones)
    .where(and(eq(zones.companyId, owned), eq(zones.siteId, body.siteId)));
  const dup = existing.find((z) => z.name.trim().toLowerCase() === namaBersih.toLowerCase());
  if (dup) {
    return c.json(dup, 200);
  }
  const [row] = await db
    .insert(zones)
    .values({ id: newId(), companyId: owned, siteId: body.siteId, name: namaBersih })
    .returning();
  return c.json(row, 201);
  })

  .get("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(zones)
    .where(and(eq(zones.id, id), eq(zones.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Zona");
  return c.json(rows[0]);
  })

  .patch(
  "/:id",
  zValidator("param", idParamSchema),
  zValidator("json", zoneBodySchema.partial()),
  async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const rows = await db
      .select()
      .from(zones)
      .where(and(eq(zones.id, id), eq(zones.companyId, owned)))
      .limit(1);
    if (rows.length === 0) throw notFound("Zona");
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
      .update(zones)
      .set({ name: body.name, siteId: body.siteId })
      .where(eq(zones.id, id))
      .returning();
    return c.json(row);
  },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const force = c.req.query("force") === "1";
  const owned = companyId(c);
  const user = c.get("user");
  const deletedBy = user.name || user.email || user.id;
  const rows = await db
    .select()
    .from(zones)
    .where(and(eq(zones.id, id), eq(zones.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Zona");

  const hUnits = await db
    .select()
    .from(hydrantUnits)
    .where(and(eq(hydrantUnits.zoneId, id), eq(hydrantUnits.companyId, owned)));
  const aUnits = await db
    .select()
    .from(aparUnits)
    .where(and(eq(aparUnits.zoneId, id), eq(aparUnits.companyId, owned)));
  if (!force && (hUnits.length > 0 || aUnits.length > 0)) {
    throw blockedByChildren("Zona");
  }

  await db.transaction(async (tx) => {
    await snapshotToTrash(tx, {
      companyId: owned,
      entityType: "zone",
      entityId: id,
      label: `Zona ${rows[0].name}`,
      payload: { zone: rows[0] },
      deletedBy,
    });

    const hIds = hUnits.map((u) => u.id);
    const aIds = aUnits.map((u) => u.id);

    const hInsp =
      hIds.length > 0
        ? await tx
            .select()
            .from(hydrantInspections)
            .where(inArray(hydrantInspections.unitId, hIds))
        : [];
    const hInspIds = hInsp.map((i) => i.id);
    const hPhotos =
      hInspIds.length > 0
        ? await tx.select().from(photos).where(inArray(photos.hydrantInspectionId, hInspIds))
        : [];

    const aInsp =
      aIds.length > 0
        ? await tx.select().from(aparInspections).where(inArray(aparInspections.unitId, aIds))
        : [];
    const aInspIds = aInsp.map((i) => i.id);
    const aPhotos =
      aInspIds.length > 0
        ? await tx.select().from(photos).where(inArray(photos.aparInspectionId, aInspIds))
        : [];

    for (const u of hUnits) {
      const uInsp = hInsp.filter((i) => i.unitId === u.id);
      const uInspIdSet = new Set(uInsp.map((i) => i.id));
      const uPhotos = hPhotos.filter(
        (p) => p.hydrantInspectionId !== null && uInspIdSet.has(p.hydrantInspectionId),
      );
      await snapshotToTrash(tx, {
        companyId: owned,
        entityType: "hydrant_unit",
        entityId: u.id,
        label: `Unit Hydrant ${u.kode}`,
        payload: { unit: u, inspections: uInsp, photos: uPhotos },
        deletedBy,
      });
    }
    for (const u of aUnits) {
      const uInsp = aInsp.filter((i) => i.unitId === u.id);
      const uInspIdSet = new Set(uInsp.map((i) => i.id));
      const uPhotos = aPhotos.filter(
        (p) => p.aparInspectionId !== null && uInspIdSet.has(p.aparInspectionId),
      );
      await snapshotToTrash(tx, {
        companyId: owned,
        entityType: "apar_unit",
        entityId: u.id,
        label: `Unit APAR ${u.kode}`,
        payload: { unit: u, inspections: uInsp, photos: uPhotos },
        deletedBy,
      });
    }

    if (hInspIds.length > 0) {
      await tx.delete(photos).where(inArray(photos.hydrantInspectionId, hInspIds));
      await tx.delete(hydrantInspections).where(inArray(hydrantInspections.id, hInspIds));
    }
    if (aInspIds.length > 0) {
      await tx.delete(photos).where(inArray(photos.aparInspectionId, aInspIds));
      await tx.delete(aparInspections).where(inArray(aparInspections.id, aInspIds));
    }
    if (hIds.length > 0) {
      await tx.delete(hydrantUnits).where(inArray(hydrantUnits.id, hIds));
    }
    if (aIds.length > 0) {
      await tx.delete(aparUnits).where(inArray(aparUnits.id, aIds));
    }
    await tx.delete(zones).where(eq(zones.id, id));
  });
  return c.json({ ok: true });
});
