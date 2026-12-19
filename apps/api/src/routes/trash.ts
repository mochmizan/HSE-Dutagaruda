import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { companyId, requireSession } from "../auth/middleware.js";
import { db } from "../db/client.js";
import {
  aparInspections,
  aparUnits,
  hydrantInspections,
  hydrantUnits,
  p3kBoxes,
  p3kInspectionItems,
  p3kInspections,
  photos,
  safetyPatrolFindings,
  safetyPatrolReports,
  sites,
  trashItems,
  zones,
} from "../db/schema.js";
import { deleteObjectsBestEffort, notFound } from "./helpers.js";
import { idParamSchema } from "./schemas.js";
import {
  collectS3Keys,
  reviveTimestamps,
  type TrashEntityType,
  type TrashPayloadByType,
} from "./trash-helper.js";

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  return e.code === "23505" || e.cause?.code === "23505";
}

function conflictMissingParent(message: string): HTTPException {
  return new HTTPException(409, { message });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function siteExists(tx: Tx, siteId: string, owned: string): Promise<boolean> {
  const rows = await tx
    .select({ id: sites.id })
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.companyId, owned)))
    .limit(1);
  return rows.length > 0;
}

async function zoneExists(tx: Tx, zoneId: string, owned: string): Promise<boolean> {
  const rows = await tx
    .select({ id: zones.id })
    .from(zones)
    .where(and(eq(zones.id, zoneId), eq(zones.companyId, owned)))
    .limit(1);
  return rows.length > 0;
}

async function restorePayload(
  tx: Tx,
  owned: string,
  entityType: TrashEntityType,
  payload: unknown,
): Promise<void> {
  switch (entityType) {
    case "zone": {
      const { zone } = payload as TrashPayloadByType["zone"];
      if (!(await siteExists(tx, zone.siteId, owned))) {
        throw conflictMissingParent(
          "Lokasi induk sudah tidak ada sehingga zona tidak dapat dipulihkan.",
        );
      }
      await tx.insert(zones).values(reviveTimestamps(zone)).onConflictDoNothing();
      return;
    }

    case "apar_unit": {
      const { unit, inspections, photos: fotoList } =
        payload as TrashPayloadByType["apar_unit"];
      if (
        !(await siteExists(tx, unit.siteId, owned)) ||
        !(await zoneExists(tx, unit.zoneId, owned))
      ) {
        throw conflictMissingParent(
          "Lokasi atau zona induk sudah tidak ada. Pulihkan zona terlebih dahulu.",
        );
      }
      await tx.insert(aparUnits).values(reviveTimestamps(unit));
      for (const insp of inspections) {
        await tx.insert(aparInspections).values(reviveTimestamps(insp));
      }
      for (const foto of fotoList) {
        await tx.insert(photos).values(reviveTimestamps(foto));
      }
      return;
    }

    case "hydrant_unit": {
      const { unit, inspections, photos: fotoList } =
        payload as TrashPayloadByType["hydrant_unit"];
      if (
        !(await siteExists(tx, unit.siteId, owned)) ||
        !(await zoneExists(tx, unit.zoneId, owned))
      ) {
        throw conflictMissingParent(
          "Lokasi atau zona induk sudah tidak ada. Pulihkan zona terlebih dahulu.",
        );
      }
      await tx.insert(hydrantUnits).values(reviveTimestamps(unit));
      for (const insp of inspections) {
        await tx.insert(hydrantInspections).values(reviveTimestamps(insp));
      }
      for (const foto of fotoList) {
        await tx.insert(photos).values(reviveTimestamps(foto));
      }
      return;
    }

    case "p3k_box": {
      const { box, inspections, items } = payload as TrashPayloadByType["p3k_box"];
      if (!(await siteExists(tx, box.siteId, owned))) {
        throw conflictMissingParent(
          "Lokasi induk sudah tidak ada sehingga kotak P3K tidak dapat dipulihkan.",
        );
      }
      await tx.insert(p3kBoxes).values(reviveTimestamps(box));
      for (const insp of inspections) {
        await tx.insert(p3kInspections).values(reviveTimestamps(insp));
      }
      for (const item of items) {
        await tx.insert(p3kInspectionItems).values(reviveTimestamps(item));
      }
      return;
    }

    case "apar_inspection": {
      const { inspection, photos: fotoList } =
        payload as TrashPayloadByType["apar_inspection"];
      const unitRows = await tx
        .select({ id: aparUnits.id })
        .from(aparUnits)
        .where(and(eq(aparUnits.id, inspection.unitId), eq(aparUnits.companyId, owned)))
        .limit(1);
      if (unitRows.length === 0) {
        throw conflictMissingParent(
          "Unit APAR induk sudah tidak ada. Pulihkan unit APAR terlebih dahulu.",
        );
      }
      await tx.insert(aparInspections).values(reviveTimestamps(inspection));
      for (const foto of fotoList) {
        await tx.insert(photos).values(reviveTimestamps(foto));
      }
      return;
    }

    case "hydrant_inspection": {
      const { inspection, photos: fotoList } =
        payload as TrashPayloadByType["hydrant_inspection"];
      const unitRows = await tx
        .select({ id: hydrantUnits.id })
        .from(hydrantUnits)
        .where(
          and(eq(hydrantUnits.id, inspection.unitId), eq(hydrantUnits.companyId, owned)),
        )
        .limit(1);
      if (unitRows.length === 0) {
        throw conflictMissingParent(
          "Unit Hydrant induk sudah tidak ada. Pulihkan unit Hydrant terlebih dahulu.",
        );
      }
      await tx.insert(hydrantInspections).values(reviveTimestamps(inspection));
      for (const foto of fotoList) {
        await tx.insert(photos).values(reviveTimestamps(foto));
      }
      return;
    }

    case "p3k_inspection": {
      const { inspection, items } = payload as TrashPayloadByType["p3k_inspection"];
      const boxRows = await tx
        .select({ id: p3kBoxes.id })
        .from(p3kBoxes)
        .where(and(eq(p3kBoxes.id, inspection.boxId), eq(p3kBoxes.companyId, owned)))
        .limit(1);
      if (boxRows.length === 0) {
        throw conflictMissingParent(
          "Kotak P3K induk sudah tidak ada. Pulihkan kotak P3K terlebih dahulu.",
        );
      }
      await tx.insert(p3kInspections).values(reviveTimestamps(inspection));
      for (const item of items) {
        await tx.insert(p3kInspectionItems).values(reviveTimestamps(item));
      }
      return;
    }

    case "patrol_finding": {
      const { finding, report } = payload as TrashPayloadByType["patrol_finding"];
      if (report) {
        if (!(await siteExists(tx, report.siteId, owned))) {
          throw conflictMissingParent(
            "Lokasi induk sudah tidak ada sehingga temuan patroli tidak dapat dipulihkan.",
          );
        }
        await tx
          .insert(safetyPatrolReports)
          .values(reviveTimestamps(report))
          .onConflictDoNothing();
      } else {
        const repRows = await tx
          .select({ id: safetyPatrolReports.id })
          .from(safetyPatrolReports)
          .where(
            and(
              eq(safetyPatrolReports.id, finding.reportId),
              eq(safetyPatrolReports.companyId, owned),
            ),
          )
          .limit(1);
        if (repRows.length === 0) {
          throw conflictMissingParent(
            "Laporan patroli induk sudah tidak ada sehingga temuan tidak dapat dipulihkan.",
          );
        }
      }
      await tx.insert(safetyPatrolFindings).values(reviveTimestamps(finding));
      return;
    }
  }
}

export const trashApp = new Hono()
  .use("*", requireSession)

  .get("/", async (c) => {
    const owned = companyId(c);
    const items = await db
      .select({
        id: trashItems.id,
        entityType: trashItems.entityType,
        entityId: trashItems.entityId,
        label: trashItems.label,
        deletedBy: trashItems.deletedBy,
        deletedAt: trashItems.deletedAt,
        expiresAt: trashItems.expiresAt,
      })
      .from(trashItems)
      .where(eq(trashItems.companyId, owned))
      .orderBy(desc(trashItems.deletedAt))
      .limit(100);
    return c.json({ items });
  })

  .post("/purge-expired", async (c) => {
    const owned = companyId(c);
    const expired = await db
      .select()
      .from(trashItems)
      .where(and(eq(trashItems.companyId, owned), lt(trashItems.expiresAt, new Date())));
    if (expired.length === 0) {
      return c.json({ ok: true, purged: 0 });
    }
    const ids = expired.map((r) => r.id);
    await db
      .delete(trashItems)
      .where(and(eq(trashItems.companyId, owned), inArray(trashItems.id, ids)));
    const keys = expired.flatMap((r) => collectS3Keys(r.payload));
    await deleteObjectsBestEffort(keys);
    return c.json({ ok: true, purged: expired.length });
  })

  .post("/:id/restore", zValidator("param", idParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const rows = await db
      .select()
      .from(trashItems)
      .where(and(eq(trashItems.id, id), eq(trashItems.companyId, owned)))
      .limit(1);
    if (rows.length === 0) throw notFound("Item sampah");
    const item = rows[0];
    const entityType = item.entityType as TrashEntityType;
    try {
      await db.transaction(async (tx) => {
        await restorePayload(tx, owned, entityType, item.payload);
        await tx
          .delete(trashItems)
          .where(and(eq(trashItems.id, id), eq(trashItems.companyId, owned)));
      });
    } catch (err) {
      if (err instanceof HTTPException) throw err;
      if (isUniqueViolation(err)) {
        throw new HTTPException(409, {
          message: "Data dengan identitas atau periode yang sama sudah ada.",
        });
      }
      throw err;
    }
    return c.json({ ok: true, entityType, entityId: item.entityId });
  })

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const owned = companyId(c);
    const rows = await db
      .select()
      .from(trashItems)
      .where(and(eq(trashItems.id, id), eq(trashItems.companyId, owned)))
      .limit(1);
    if (rows.length === 0) throw notFound("Item sampah");
    await db
      .delete(trashItems)
      .where(and(eq(trashItems.id, id), eq(trashItems.companyId, owned)));
    const keys = collectS3Keys(rows[0].payload);
    await deleteObjectsBestEffort(keys);
    return c.json({ ok: true });
  });
