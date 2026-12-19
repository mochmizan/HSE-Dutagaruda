ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "orientation" text DEFAULT 'auto' NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'photos_orientation_check') THEN
		ALTER TABLE "photos" ADD CONSTRAINT "photos_orientation_check" CHECK ("orientation" IN ('auto', 'horizontal', 'vertical'));
	END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "safety_patrol_findings" ADD COLUMN IF NOT EXISTS "orientation" text DEFAULT 'auto' NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'safety_patrol_findings_orientation_check') THEN
		ALTER TABLE "safety_patrol_findings" ADD CONSTRAINT "safety_patrol_findings_orientation_check" CHECK ("orientation" IN ('auto', 'horizontal', 'vertical'));
	END IF;
END $$;
