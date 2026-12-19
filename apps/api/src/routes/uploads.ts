import { zValidator } from "@hono/zod-validator";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { companyId, requireSession } from "../auth/middleware.js";
import { db } from "../db/client.js";
import { aparInspections, hydrantInspections, photos } from "../db/schema.js";
import { notFound, parseAndStoreImage } from "./helpers.js";
import { idParamSchema, photoOrientationSchema, type PhotoOrientation } from "./schemas.js";
import { deleteObject, presignedGet } from "../storage.js";

const uploadFormSchema = z.object({
  inspectionKind: z.enum(["hydrant", "apar"]),
  inspectionId: z.string().min(1),
  caption: z.string().max(500).optional(),
  /** `true` = foto catatan hasil temuan (Section B); default bukti inspeksi. */
  temuan: z.enum(["true", "false"]).optional(),
});

export const uploadsApp = new Hono()
  .use("*", requireSession)

  .post("/", zValidator("form", uploadFormSchema), async (c) => {
  const { inspectionKind, inspectionId, caption, temuan } = c.req.valid("form");
  const owned = companyId(c);
  const table = inspectionKind === "hydrant" ? hydrantInspections : aparInspections;
  const head = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, inspectionId), eq(table.companyId, owned)))
    .limit(1);
  if (head.length === 0) throw notFound("Inspeksi");

  const body = await c.req.parseBody();
  const stored = await parseAndStoreImage({
    file: body.file,
    companyId: owned,
    prefix: "foto",
    maxMb: 8,
    label: "foto",
  });
  const [row] = await db
    .insert(photos)
    .values({
      id: stored.id,
      companyId: owned,
      s3Key: stored.key,
      mime: stored.mime,
      bytes: stored.bytes,
      sha256: stored.sha256,
      caption: caption ?? null,
      temuan: temuan === "true",
      hydrantInspectionId: inspectionKind === "hydrant" ? inspectionId : null,
      aparInspectionId: inspectionKind === "apar" ? inspectionId : null,
    })
    .returning();
  return c.json({ id: row.id, key: row.s3Key, temuan: row.temuan, orientation: row.orientation }, 201);
});

const photoListQuerySchema = z.object({
  inspectionKind: z.enum(["hydrant", "apar"]),
  inspectionId: z.string().min(1),
});

const photoPatchSchema = z
  .object({
    caption: z.string().max(500).optional(),
    orientation: photoOrientationSchema.optional(),
  })
  .refine((data) => data.caption !== undefined || data.orientation !== undefined, {
    message: "Minimal satu kolom harus diisi.",
  });

export const photosApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", photoListQuerySchema), async (c) => {
  const { inspectionKind, inspectionId } = c.req.valid("query");
  const owned = companyId(c);
  const table = inspectionKind === "hydrant" ? hydrantInspections : aparInspections;
  const ownerCol = inspectionKind === "hydrant" ? photos.hydrantInspectionId : photos.aparInspectionId;
  const ownedInspection = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, inspectionId), eq(table.companyId, owned)))
    .limit(1);
  if (ownedInspection.length === 0) throw notFound("Inspeksi");
  const rows = await db
    .select({
      id: photos.id,
      caption: photos.caption,
      temuan: photos.temuan,
      orientation: photos.orientation,
      createdAt: photos.createdAt,
    })
    .from(photos)
    .where(and(eq(photos.companyId, owned), eq(ownerCol, inspectionId)))
    .orderBy(asc(photos.createdAt));
  return c.json({ items: rows });
})

  .get("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select()
    .from(photos)
    .where(and(eq(photos.id, id), eq(photos.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Foto");
  const url = await presignedGet(rows[0].s3Key, 60);
  return c.redirect(url, 302);
  })

  .patch(
    "/:id",
    zValidator("param", idParamSchema),
    zValidator("json", photoPatchSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const { caption, orientation } = c.req.valid("json");
      const owned = companyId(c);
      const rows = await db
        .select({ id: photos.id })
        .from(photos)
        .where(and(eq(photos.id, id), eq(photos.companyId, owned)))
        .limit(1);
      if (rows.length === 0) throw notFound("Foto");
      const patch: { caption?: string | null; orientation?: PhotoOrientation } = {};
      if (caption !== undefined) patch.caption = caption;
      if (orientation !== undefined) patch.orientation = orientation;
      const [updated] = await db
        .update(photos)
        .set(patch)
        .where(and(eq(photos.id, id), eq(photos.companyId, owned)))
        .returning({ id: photos.id, caption: photos.caption, orientation: photos.orientation });
      return c.json(updated);
    },
  )

  .delete("/:id", zValidator("param", idParamSchema), async (c) => {
  const { id } = c.req.valid("param");
  const owned = companyId(c);
  const rows = await db
    .select({ s3Key: photos.s3Key })
    .from(photos)
    .where(and(eq(photos.id, id), eq(photos.companyId, owned)))
    .limit(1);
  if (rows.length === 0) throw notFound("Foto");
  await deleteObject(rows[0].s3Key);
  await db.delete(photos).where(eq(photos.id, id));
  return c.json({ ok: true });
});
