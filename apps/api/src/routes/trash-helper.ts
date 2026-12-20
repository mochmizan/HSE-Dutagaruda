import type { db } from "../db/client.js";
import {
  type aparInspections,
  type aparUnits,
  type hydrantInspections,
  type hydrantUnits,
  type p3kBoxes,
  type p3kInspectionItems,
  type p3kInspections,
  type photos,
  type safetyPatrolFindings,
  type safetyPatrolReports,
  type sites,
  trashItems,
  type zones,
} from "../db/schema.js";
import { newId } from "./helpers.js";

export type TrashEntityType =
  | "apar_unit"
  | "hydrant_unit"
  | "p3k_box"
  | "apar_inspection"
  | "hydrant_inspection"
  | "p3k_inspection"
  | "patrol_finding"
  | "zone"
  | "site";

export type TrashPayloadByType = {
  apar_unit: {
    unit: typeof aparUnits.$inferSelect;
    inspections: (typeof aparInspections.$inferSelect)[];
    photos: (typeof photos.$inferSelect)[];
  };
  hydrant_unit: {
    unit: typeof hydrantUnits.$inferSelect;
    inspections: (typeof hydrantInspections.$inferSelect)[];
    photos: (typeof photos.$inferSelect)[];
  };
  p3k_box: {
    box: typeof p3kBoxes.$inferSelect;
    inspections: (typeof p3kInspections.$inferSelect)[];
    items: (typeof p3kInspectionItems.$inferSelect)[];
  };
  apar_inspection: {
    inspection: typeof aparInspections.$inferSelect;
    photos: (typeof photos.$inferSelect)[];
  };
  hydrant_inspection: {
    inspection: typeof hydrantInspections.$inferSelect;
    photos: (typeof photos.$inferSelect)[];
  };
  p3k_inspection: {
    inspection: typeof p3kInspections.$inferSelect;
    items: (typeof p3kInspectionItems.$inferSelect)[];
  };
  patrol_finding: {
    finding: typeof safetyPatrolFindings.$inferSelect;
    report: typeof safetyPatrolReports.$inferSelect | null;
  };
  zone: {
    zone: typeof zones.$inferSelect;
  };
  site: {
    site: typeof sites.$inferSelect;
  };
};

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function snapshotToTrash<T extends TrashEntityType>(
  tx: Pick<typeof db, "insert">,
  args: {
    companyId: string;
    entityType: T;
    entityId: string;
    label: string;
    payload: TrashPayloadByType[T];
    deletedBy: string;
  },
): Promise<string> {
  const id = newId();
  const expiresAt = new Date(Date.now() + TRASH_RETENTION_MS);
  await tx.insert(trashItems).values({
    id,
    companyId: args.companyId,
    entityType: args.entityType,
    entityId: args.entityId,
    label: args.label,
    payload: args.payload,
    deletedBy: args.deletedBy,
    expiresAt,
  });
  return id;
}

export function collectS3Keys(value: unknown): string[] {
  const keys: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === "s3Key" && typeof v === "string" && v.length > 0) {
        keys.push(v);
      } else if (v && typeof v === "object") {
        walk(v);
      }
    }
  };
  walk(value);
  return keys;
}

const TIMESTAMP_FIELDS = new Set(["createdAt", "approvalActedAt"]);

export function reviveTimestamps<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const field of TIMESTAMP_FIELDS) {
    const val = out[field];
    if (typeof val === "string") {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        out[field] = parsed;
      }
    }
  }
  return out as T;
}
