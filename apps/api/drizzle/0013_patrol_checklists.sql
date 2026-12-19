CREATE TABLE IF NOT EXISTS "safety_patrol_checklists" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL REFERENCES "companies"("id"),
	"site_id" text NOT NULL REFERENCES "sites"("id"),
	"variant" text NOT NULL,
	"period" date NOT NULL,
	"inspection_date" date,
	"doc_no" text DEFAULT 'DPP/FO/48/K3/02/01' NOT NULL,
	"effective_date" text DEFAULT '' NOT NULL,
	"revision" text DEFAULT '' NOT NULL,
	"inspector_name" text DEFAULT '' NOT NULL,
	"items" jsonb NOT NULL,
	"kesimpulan" text DEFAULT '' NOT NULL,
	"rekomendasi" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "safety_patrol_checklists_variant_check" CHECK ("variant" IN ('keamanan', 'kebersihan')),
	CONSTRAINT "safety_patrol_checklists_company_site_variant_period_unique" UNIQUE("company_id","site_id","variant","period")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "safety_patrol_checklists_company_id_idx" ON "safety_patrol_checklists" USING btree ("company_id");
