import { createHash } from "node:crypto";
import { createId } from "@paralleldrive/cuid2";
import { HTTPException } from "hono/http-exception";
import { deleteObject, putBytes } from "../storage.js";

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface StoredImage {
  id: string;
  key: string;
  mime: string;
  bytes: number;
  sha256: string;
  fileName: string;
}

export async function parseAndStoreImage(args: {
  file: unknown;
  companyId: string;
  prefix: "foto" | "peta";
  maxMb: number;
  label: string;
}): Promise<StoredImage> {
  const { file, companyId, prefix, maxMb, label } = args;
  if (!(file instanceof File)) {
    throw new HTTPException(400, { message: `Berkas ${label} wajib diunggah.` });
  }
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    throw new HTTPException(400, { message: "Jenis berkas harus JPEG, PNG, atau WebP." });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const maxBytes = maxMb * 1024 * 1024;
  if (bytes.length === 0 || bytes.length > maxBytes) {
    throw new HTTPException(400, { message: `Ukuran ${label} maksimal ${maxMb} MB.` });
  }
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const id = newId();
  const key = `${prefix}/${companyId}/${id}.${ext}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await putBytes(key, bytes, file.type);
  return {
    id,
    key,
    mime: file.type,
    bytes: bytes.length,
    sha256,
    fileName: file.name,
  };
}

export async function deleteObjectsBestEffort(
  keys: readonly (string | null | undefined)[],
): Promise<void> {
  for (const key of keys) {
    if (!key) continue;
    try {
      await deleteObject(key);
    } catch {
      /* abaikan: baris sudah terhapus */
    }
  }
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export async function listPage<T extends { id: string }>(args: {
  fetch: (limitPlusOne: number) => Promise<T[]>;
  limit: number;
}): Promise<Page<T>> {
  const rows = await args.fetch(args.limit + 1);
  const hasMore = rows.length > args.limit;
  const items = hasMore ? rows.slice(0, args.limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1].id : null;
  return { items, nextCursor };
}

export function newId(): string {
  return createId();
}

/** Rentang setengah terbuka [awal bulan, awal bulan berikutnya) untuk kolom
 *  `period`/`patrol_date` yang menyimpan tanggal pertama bulan. */
export function periodRange(month: string): { from: string; to: string } {
  const [tahun, bulan] = month.split("-").map(Number);
  const berikut = bulan === 12 ? `${tahun + 1}-01` : `${tahun}-${String(bulan + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, to: `${berikut}-01` };
}

export function duplicateMonth(): HTTPException {
  return new HTTPException(409, {
    message: "Inspeksi bulan tersebut sudah ada untuk aset ini.",
  });
}

export function notFound(nama: string): HTTPException {
  return new HTTPException(404, { message: `${nama} tidak ditemukan.` });
}

export function blockedByChildren(nama: string): HTTPException {
  return new HTTPException(409, {
    message: `${nama} tidak dapat dihapus karena masih memiliki data turunan.`,
  });
}
