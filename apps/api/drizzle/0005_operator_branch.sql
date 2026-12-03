ALTER TABLE "users" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Existing operators work at their tenant's first branch.
UPDATE "users" SET "branch_id" = (
  SELECT "b"."id" FROM "branches" "b"
  WHERE "b"."tenant_id" = "users"."tenant_id"
  ORDER BY "b"."is_active" DESC, "b"."created_at"
  LIMIT 1
) WHERE "role" = 'operator';--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_branch_role_ck" CHECK (("users"."role" = 'operator') = ("users"."branch_id" IS NOT NULL));