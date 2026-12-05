ALTER TABLE "branches" ADD COLUMN "opens_at" varchar(5);--> statement-breakpoint
ALTER TABLE "branches" ADD COLUMN "closes_at" varchar(5);--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_hours_ck" CHECK (("branches"."opens_at" IS NULL) = ("branches"."closes_at" IS NULL));