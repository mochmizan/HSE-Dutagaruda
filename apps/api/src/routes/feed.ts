import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, gte, lt, lte } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db/client.js";
import {
  aparInspections,
  aparUnits,
  hydrantInspections,
  p3kInspections,
  safetyPatrolReports,
  settings,
} from "../db/schema.js";
import { companyId, requireSession } from "../auth/middleware.js";
import { notFound, periodRange } from "./helpers.js";
import { monthQuery, settingsPatchSchema } from "./schemas.js";
import { z } from "zod";

const daysQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional(),
});

export const feedApp = new Hono()
  .use("*", requireSession)

  .get("/", zValidator("query", monthQuery), async (c) => {
  const { month } = c.req.valid("query");
  const owned = companyId(c);
  const { from, to } = periodRange(month);
  const [hydrant, apar, p3k, patrol] = await Promise.all([
    db
      .select()
      .from(hydrantInspections)
      .where(
        and(
          eq(hydrantInspections.companyId, owned),
          gte(hydrantInspections.period, from),
          lt(hydrantInspections.period, to),
        ),
      )
      .orderBy(asc(hydrantInspections.period)),
    db
      .select()
      .from(aparInspections)
      .where(
        and(
          eq(aparInspections.companyId, owned),
          gte(aparInspections.period, from),
          lt(aparInspections.period, to),
        ),
      )
      .orderBy(asc(aparInspections.period)),
    db
      .select()
      .from(p3kInspections)
      .where(
        and(
          eq(p3kInspections.companyId, owned),
          gte(p3kInspections.period, from),
          lt(p3kInspections.period, to),
        ),
      )
      .orderBy(asc(p3kInspections.period)),
    db
      .select()
      .from(safetyPatrolReports)
      .where(
        and(
          eq(safetyPatrolReports.companyId, owned),
          gte(safetyPatrolReports.patrolDate, from),
          lt(safetyPatrolReports.patrolDate, to),
        ),
      )
      .orderBy(asc(safetyPatrolReports.patrolDate)),
  ]);
  const patrolMapped = patrol.map((r) => ({ ...r, category: "patroli" as const }));
  return c.json({
    month,
    hydrant: hydrant.map((r) => ({ ...r, category: "hydrant" as const })),
    apar: apar.map((r) => ({ ...r, category: "apar" as const })),
    p3k: p3k.map((r) => ({ ...r, category: "p3k" as const })),
    patrol: patrolMapped,
    patroli: patrolMapped,
  });
});

export const dashboardApp = new Hono()
  .use("*", requireSession)

  .get("/expiring-apar", zValidator("query", daysQuerySchema), async (c) => {
  const { days } = c.req.valid("query");
  const owned = companyId(c);
  let window = days;
  if (window === undefined) {
    const rows = await db
      .select()
      .from(settings)
      .where(eq(settings.key, "apar_expiry_alert_days"))
      .limit(1);
    window = rows.length > 0 ? Number(rows[0].value) : 30;
  }
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + window);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const rows = await db
    .select()
    .from(aparUnits)
    .where(and(eq(aparUnits.companyId, owned), lte(aparUnits.expiredDate, cutoffIso)))
    .orderBy(asc(aparUnits.expiredDate));
  return c.json({ days: window, items: rows });
});

export const settingsApp = new Hono()
  .use("*", requireSession)

  .get("/apar-expiry-alert-days", async (c) => {
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "apar_expiry_alert_days"))
    .limit(1);
  if (rows.length === 0) throw notFound("Pengaturan");
  return c.json(rows[0]);
  })

  .patch("/apar-expiry-alert-days", zValidator("json", settingsPatchSchema), async (c) => {
  const body = c.req.valid("json");
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "apar_expiry_alert_days"))
    .limit(1);
  if (rows.length === 0) throw notFound("Pengaturan");
  const [row] = await db
    .update(settings)
    .set({ value: body.value })
    .where(eq(settings.key, "apar_expiry_alert_days"))
    .returning();
  return c.json(row);
});
