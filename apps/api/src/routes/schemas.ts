import { z } from "zod";
import {
  aparComponentsSchema,
  hydrantComponentsSchema,
  idParamSchema,
  monthQuerySchema,
  paginationQuerySchema,
  periodKeySchema,
} from "@viaannn/shared";

export { idParamSchema };

/** Urutan tampil unit per lokasi: id lengkap, sudah berurutan. */
export const urutanUnitSchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  ids: z.array(z.string().min(1)).min(1, "Daftar urutan tidak boleh kosong."),
});

export const companyBodySchema = z.object({
  name: z.string().min(1, "Nama perusahaan wajib diisi."),
});

/** Proyek aktif yang direkam server supaya bertahan lintas sesi. */
export const proyekAktifSchema = z.object({
  organizationId: z.string().min(1, "Proyek wajib diisi."),
});

export const siteBodySchema = z.object({
  companyId: z.string().min(1).optional(),
  name: z.string().min(1, "Nama lokasi wajib diisi."),
  address: z.string().optional(),
});

export const zoneBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  name: z.string().min(1, "Nama zona wajib diisi."),
});

export const hydrantUnitBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  zoneId: z.string().min(1, "Zona wajib diisi."),
  kode: z.string().min(1, "Kode hidran wajib diisi."),
});

export const aparUnitBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  zoneId: z.string().min(1, "Zona wajib diisi."),
  kode: z.string().min(1, "Kode APAR wajib diisi."),
  tahun: z.number().int().min(1900).max(2100).optional(),
  jenis: z.enum(["POWDER", "CO2", "FOAM", "OTHER"]).optional(),
  ukuran: z.string().optional(),
  tanggalRefill: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal refill harus format YYYY-MM-DD.")
    .nullable()
    .optional(),
  expiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal kedaluwarsa harus format YYYY-MM-DD."),
});

export const p3kBoxBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  name: z.string().min(1, "Nama kotak P3K wajib diisi."),
});

export const hydrantInspectionBodySchema = hydrantComponentsSchema.extend({
  unitId: z.string().min(1),
  month: periodKeySchema,
  overallStatus: z.enum(["LAYAK", "LAYAK_DENGAN_CATATAN", "TIDAK_LAYAK"]).optional(),
  overallOverridden: z.boolean().optional(),
  approvalStatus: z.enum(["DRAFT", "DIAJUKAN", "DIKETAHUI", "DISETUJUI"]).optional(),
  notes: z.string().optional(),
});

export const aparInspectionBodySchema = aparComponentsSchema.extend({
  unitId: z.string().min(1),
  month: periodKeySchema,
  beratCo2Kg: z.number().optional(),
  overallStatus: z.enum(["LAYAK", "LAYAK_DENGAN_CATATAN", "TIDAK_LAYAK"]).optional(),
  overallOverridden: z.boolean().optional(),
  approvalStatus: z.enum(["DRAFT", "DIAJUKAN", "DIKETAHUI", "DISETUJUI"]).optional(),
  notes: z.string().optional(),
});

const aparRecommendationPeriodSchema = z
  .string()
  .regex(
    /^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/,
    "Periode harus format YYYY-MM atau YYYY-MM-DD.",
  );

export const aparRecommendationQuerySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  period: aparRecommendationPeriodSchema,
});

export const aparRecommendationBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  period: aparRecommendationPeriodSchema,
  content: z.string(),
});

export const p3kInspectionBodySchema = z.object({
  boxId: z.string().min(1),
  month: periodKeySchema,
  notes: z.string().optional(),
  inspectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal inspeksi harus format YYYY-MM-DD.").optional(),
  paraf: z.string().max(24).optional(),
});

export const p3kItemPatchSchema = z.object({
  actualQty: z.number().int().min(0).optional(),
  status: z.enum(["STANDAR", "DIBAWAH_STANDAR", "KADALUARSA"]).optional(),
});

export const patrolReportBodySchema = z.object({
  siteId: z.string().min(1, "Lokasi wajib diisi."),
  patrolDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal patroli harus format YYYY-MM-DD."),
});

export const patrolFindingBodySchema = z.object({
  description: z.string().min(1, "Uraian temuan wajib diisi."),
  s3Key: z.string().min(1, "Kunci foto wajib diisi."),
  mime: z.string().optional(),
  bytes: z.number().int().min(0).optional(),
  sha256: z.string().optional(),
  locationNote: z.string().optional(),
});

export const patrolChecklistAnswerSchema = z.enum(["YA", "TIDAK", "NA"]);

export const patrolChecklistItemSchema = z.object({
  no: z.number().int().min(1).max(20),
  answer: patrolChecklistAnswerSchema,
  comment: z.string().default(""),
});

export const patrolChecklistQuerySchema = z.object({
  siteId: z.string().min(1),
  variant: z.enum(["keamanan", "kebersihan"]),
  period: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
});

export const patrolChecklistBodySchema = z.object({
  siteId: z.string().min(1),
  variant: z.enum(["keamanan", "kebersihan"]),
  period: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
  inspectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  docNo: z.string().optional(),
  effectiveDate: z.string().optional(),
  revision: z.string().optional(),
  inspectorName: z.string().optional(),
  items: z.array(patrolChecklistItemSchema).min(1),
  kesimpulan: z.string().optional(),
  rekomendasi: z.string().optional(),
});

export const inspectionQuerySchema = monthQuerySchema.extend({
  unitId: z.string().min(1).optional(),
  boxId: z.string().min(1).optional(),
});

export const listQuerySchema = paginationQuerySchema.extend({
  siteId: z.string().min(1).optional(),
  clientId: z.string().min(1).optional(),
  period: periodKeySchema.optional(),
});

export const monthQuery = monthQuerySchema;

export const settingsPatchSchema = z.object({
  value: z.string().min(1),
});

export const photoOrientationSchema = z.enum(["auto", "horizontal", "vertical"]);
export type PhotoOrientation = z.infer<typeof photoOrientationSchema>;
