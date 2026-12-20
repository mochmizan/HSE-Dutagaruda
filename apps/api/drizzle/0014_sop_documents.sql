CREATE TABLE IF NOT EXISTS "sop_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL REFERENCES "companies"("id"),
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sop_categories_company_id_idx" ON "sop_categories" USING btree ("company_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sop_files" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL REFERENCES "companies"("id"),
	"category_id" text NOT NULL REFERENCES "sop_categories"("id") ON DELETE CASCADE,
	"title" text NOT NULL,
	"file_name" text NOT NULL,
	"file_type" text NOT NULL,
	"mime" text NOT NULL,
	"s3_key" text NOT NULL,
	"bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sop_files_company_id_idx" ON "sop_files" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sop_files_category_id_idx" ON "sop_files" USING btree ("category_id");
