import { createHash } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { companyId, requireSession, requireSupervisor } from "../auth/middleware.js";
import { db } from "../db/client.js";
import { sopCategories, sopFiles } from "../db/schema.js";
import { getBytes, putBytes } from "../storage.js";
import { deleteObjectsBestEffort, newId, notFound } from "./helpers.js";
import { idParamSchema } from "./schemas.js";

const MAX_SOP_BYTES = 20 * 1024 * 1024;
const PDF_MIME = "application/pdf";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama kategori SOP wajib diisi.")
    .max(120, "Nama kategori SOP maksimal 120 karakter."),
});

const sopFileColumns = {
  id: sopFiles.id,
  categoryId: sopFiles.categoryId,
  title: sopFiles.title,
  fileName: sopFiles.fileName,
  fileType: sopFiles.fileType,
  mime: sopFiles.mime,
  bytes: sopFiles.bytes,
  uploadedBy: sopFiles.uploadedBy,
  createdAt: sopFiles.createdAt,
};

function detectSopFileType(
  bytes: Uint8Array,
  fileName: string,
): { fileType: "pdf" | "xlsx"; mime: string; ext: "pdf" | "xlsx" } | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { fileType: "pdf", mime: PDF_MIME, ext: "pdf" };
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04 &&
    fileName.toLowerCase().endsWith(".xlsx")
  ) {
    return { fileType: "xlsx", mime: XLSX_MIME, ext: "xlsx" };
  }
  return null;
}

function titleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^./\\]+$/, "").trim();
  return (withoutExt || "Dokumen SOP").slice(0, 160);
}

function safeDispositionFileName(fileName: string): string {
  return fileName.replace(/[\r\n"\\]/g, "_").trim() || "dokumen-sop";
}

export const sopApp = new Hono()
  .use("*", requireSession)

  .get("/categories", async (c) => {
    const owned = companyId(c);
    const categories = await db
      .select({
        id: sopCategories.id,
        name: sopCategories.name,
        sortOrder: sopCategories.sortOrder,
        createdAt: sopCategories.createdAt,
      })
      .from(sopCategories)
      .where(eq(sopCategories.companyId, owned))
      .orderBy(asc(sopCategories.sortOrder), asc(sopCategories.createdAt));

    const files = await db
      .select(sopFileColumns)
      .from(sopFiles)
      .where(eq(sopFiles.companyId, owned))
      .orderBy(asc(sopFiles.createdAt));

    const filesByCategory = new Map<string, typeof files>();
    for (const f of files) {
      const list = filesByCategory.get(f.categoryId) ?? [];
      list.push(f);
      filesByCategory.set(f.categoryId, list);
    }

    const items = categories.map((cat) => ({
      ...cat,
      files: filesByCategory.get(cat.id) ?? [],
    }));
    return c.json({ items });
  })

  .post(
    "/categories",
    requireSupervisor,
    zValidator("json", createCategorySchema),
    async (c) => {
      const owned = companyId(c);
      const user = c.get("user");
      const { name } = c.req.valid("json");

      const last = await db
        .select({ sortOrder: sopCategories.sortOrder })
        .from(sopCategories)
        .where(eq(sopCategories.companyId, owned))
        .orderBy(desc(sopCategories.sortOrder))
        .limit(1);
      const sortOrder = (last[0]?.sortOrder ?? -1) + 1;

      const [row] = await db
        .insert(sopCategories)
        .values({
          id: newId(),
          companyId: owned,
          name,
          sortOrder,
          createdBy: user.id,
        })
        .returning({
          id: sopCategories.id,
          name: sopCategories.name,
          sortOrder: sopCategories.sortOrder,
          createdAt: sopCategories.createdAt,
        });

      return c.json({ ...row, files: [] }, 201);
    },
  )

  .delete(
    "/categories/:id",
    requireSupervisor,
    zValidator("param", idParamSchema),
    async (c) => {
      const owned = companyId(c);
      const { id } = c.req.valid("param");

      const childFiles = await db
        .select({ s3Key: sopFiles.s3Key })
        .from(sopFiles)
        .where(and(eq(sopFiles.categoryId, id), eq(sopFiles.companyId, owned)));

      const deleted = await db
        .delete(sopCategories)
        .where(and(eq(sopCategories.id, id), eq(sopCategories.companyId, owned)))
        .returning({ id: sopCategories.id });

      if (deleted.length === 0) throw notFound("Kategori SOP");

      if (childFiles.length > 0) {
        await deleteObjectsBestEffort(childFiles.map((f) => f.s3Key));
      }

      return c.json({ ok: true });
    },
  )

  .post(
    "/categories/:id/files",
    requireSupervisor,
    zValidator("param", idParamSchema),
    async (c) => {
      const owned = companyId(c);
      const user = c.get("user");
      const { id: categoryId } = c.req.valid("param");

      const catRows = await db
        .select({ id: sopCategories.id })
        .from(sopCategories)
        .where(and(eq(sopCategories.id, categoryId), eq(sopCategories.companyId, owned)))
        .limit(1);
      if (catRows.length === 0) throw notFound("Kategori SOP");

      const body = await c.req.parseBody();
      const rawFile = body.file;
      if (!(rawFile instanceof File)) {
        throw new HTTPException(400, { message: "Berkas SOP wajib diunggah." });
      }

      const bytes = new Uint8Array(await rawFile.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_SOP_BYTES) {
        throw new HTTPException(400, { message: "Ukuran berkas SOP maksimal 20 MB." });
      }

      const detected = detectSopFileType(bytes, rawFile.name);
      if (!detected) {
        throw new HTTPException(400, {
          message: "Hanya file PDF (.pdf) dan Excel (.xlsx) yang diizinkan.",
        });
      }

      const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
      const title = (rawTitle || titleFromFileName(rawFile.name)).slice(0, 160);
      const fileId = newId();
      const s3Key = `sop/${owned}/${fileId}.${detected.ext}`;
      const sha256 = createHash("sha256").update(bytes).digest("hex");

      await putBytes(s3Key, bytes, detected.mime);

      const [row] = await db
        .insert(sopFiles)
        .values({
          id: fileId,
          companyId: owned,
          categoryId,
          title,
          fileName: rawFile.name,
          fileType: detected.fileType,
          mime: detected.mime,
          s3Key,
          bytes: bytes.length,
          sha256,
          uploadedBy: user.name || user.email,
        })
        .returning(sopFileColumns);

      return c.json(row, 201);
    },
  )

  .get("/files/:id/content", zValidator("param", idParamSchema), async (c) => {
    const owned = companyId(c);
    const { id } = c.req.valid("param");

    const rows = await db
      .select({
        s3Key: sopFiles.s3Key,
        mime: sopFiles.mime,
        fileName: sopFiles.fileName,
      })
      .from(sopFiles)
      .where(and(eq(sopFiles.id, id), eq(sopFiles.companyId, owned)))
      .limit(1);

    if (rows.length === 0) throw notFound("Dokumen SOP");
    const file = rows[0];
    const data = await getBytes(file.s3Key);
    const body = new Uint8Array(data.byteLength);
    body.set(data);

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": `inline; filename="${safeDispositionFileName(file.fileName)}"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  })

  .delete(
    "/files/:id",
    requireSupervisor,
    zValidator("param", idParamSchema),
    async (c) => {
      const owned = companyId(c);
      const { id } = c.req.valid("param");

      const deleted = await db
        .delete(sopFiles)
        .where(and(eq(sopFiles.id, id), eq(sopFiles.companyId, owned)))
        .returning({ id: sopFiles.id, s3Key: sopFiles.s3Key });

      if (deleted.length === 0) throw notFound("Dokumen SOP");

      await deleteObjectsBestEffort([deleted[0].s3Key]);
      return c.json({ ok: true });
    },
  );
