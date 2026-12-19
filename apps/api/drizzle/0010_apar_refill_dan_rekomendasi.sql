ALTER TABLE "apar_units" ADD COLUMN IF NOT EXISTS "tanggal_refill" date;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "apar_period_recommendations" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"site_id" text NOT NULL,
	"period" date NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "apar_period_recommendations_company_site_period_unique" UNIQUE("company_id","site_id","period")
);
--> statement-breakpoint
ALTER TABLE "apar_period_recommendations" ADD CONSTRAINT "apar_period_recommendations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apar_period_recommendations" ADD CONSTRAINT "apar_period_recommendations_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "apar_period_recommendations_company_id_idx" ON "apar_period_recommendations" USING btree ("company_id");
