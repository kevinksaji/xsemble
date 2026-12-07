-- Hand-edited after drizzle-kit generate: clean-up, statement order and the uuid cast. Rows that
-- cannot be repaired (no fields, two super admins, no audit entity id) fail the migration.
UPDATE "users" SET "status" = 'pending' WHERE "status" = 'active' AND "password_hash" IS NULL;--> statement-breakpoint
UPDATE "users" SET "status" = 'active' WHERE "status" = 'pending' AND "password_hash" IS NOT NULL;--> statement-breakpoint
UPDATE "setup_tokens" t SET "used_at" = now() WHERE "used_at" IS NULL AND EXISTS (
  SELECT 1 FROM "setup_tokens" n WHERE n."user_id" = t."user_id" AND n."used_at" IS NULL
    AND (n."created_at", n."id") > (t."created_at", t."id"));--> statement-breakpoint
UPDATE "setup_tokens" SET "used_at" = "created_at" WHERE "used_at" < "created_at";--> statement-breakpoint
DELETE FROM "sessions" WHERE "expires_at" <= "created_at";--> statement-breakpoint
UPDATE "remarks" SET "edited_at" = "created_at" WHERE "edited_at" < "created_at";--> statement-breakpoint
UPDATE "remarks" SET "deleted_at" = "created_at" WHERE "deleted_at" < "created_at";--> statement-breakpoint
UPDATE "submissions" SET "review_round" = 1 WHERE "review_round" = 0
  AND ("status" IN ('in_review', 'returned', 'approved') OR "last_submitted_at" IS NOT NULL);--> statement-breakpoint
UPDATE "submissions" SET "last_submitted_at" = "turn_started_at" WHERE "review_round" > 0 AND "last_submitted_at" IS NULL;--> statement-breakpoint
-- Rows are now failures only: drop the successful ones before the column that told them apart.
DELETE FROM "login_attempts" WHERE "succeeded";--> statement-breakpoint
ALTER TABLE "collation_requests" DROP CONSTRAINT "collation_requests_fields_ck";--> statement-breakpoint
ALTER TABLE "collation_requests" DROP CONSTRAINT "collation_requests_approval_levels_ck";--> statement-breakpoint
ALTER TABLE "people" DROP CONSTRAINT "people_email_ck";--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_decided_ck";--> statement-breakpoint
ALTER TABLE "templates" DROP CONSTRAINT "templates_fields_ck";--> statement-breakpoint
DROP INDEX "submission_approvers_level_uq";--> statement-breakpoint
ALTER TABLE "audit_events" ALTER COLUMN "entity_id" SET DATA TYPE uuid USING "entity_id"::uuid;--> statement-breakpoint
ALTER TABLE "audit_events" ALTER COLUMN "entity_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "submission_approvers" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "submission_approvers" ADD CONSTRAINT "submission_approvers_pk" PRIMARY KEY("submission_id","level");--> statement-breakpoint
CREATE UNIQUE INDEX "setup_tokens_one_open_uq" ON "setup_tokens" USING btree ("user_id") WHERE "setup_tokens"."used_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "submission_approvers_person_uq" ON "submission_approvers" USING btree ("submission_id","person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_one_super_admin_uq" ON "users" USING btree ("is_super_admin") WHERE "users"."is_super_admin";--> statement-breakpoint
ALTER TABLE "login_attempts" DROP COLUMN "succeeded";--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "decided_at";--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_details_ck" CHECK ("audit_events"."details" is null or jsonb_typeof("audit_events"."details") = 'object');--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_summary_ck" CHECK (btrim("audit_events"."summary") <> '');--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_fields_ck" CHECK (case when jsonb_typeof("collation_requests"."fields") = 'array' then jsonb_array_length("collation_requests"."fields") >= 1 else false end);--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_approval_levels_ck" CHECK (case when jsonb_typeof("collation_requests"."approval_levels") = 'array' then jsonb_array_length("collation_requests"."approval_levels") >= 1 and jsonb_array_length("collation_requests"."approval_levels") <= 10 else false end);--> statement-breakpoint
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_key_ck" CHECK (btrim("login_attempts"."key") <> '');--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_email_ck" CHECK ("people"."email" ~ '^[^@[:space:]]+@[^@[:space:]]+$');--> statement-breakpoint
ALTER TABLE "remarks" ADD CONSTRAINT "remarks_times_ck" CHECK ("remarks"."edited_at" >= "remarks"."created_at" and "remarks"."deleted_at" >= "remarks"."created_at");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_expiry_ck" CHECK ("sessions"."expires_at" > "sessions"."created_at");--> statement-breakpoint
ALTER TABLE "setup_tokens" ADD CONSTRAINT "setup_tokens_expiry_ck" CHECK ("setup_tokens"."expires_at" > "setup_tokens"."created_at");--> statement-breakpoint
ALTER TABLE "setup_tokens" ADD CONSTRAINT "setup_tokens_used_ck" CHECK ("setup_tokens"."used_at" >= "setup_tokens"."created_at");--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_submitted_ck" CHECK (("submissions"."review_round" > 0) = ("submissions"."last_submitted_at" is not null) and ("submissions"."status" not in ('in_review', 'returned', 'approved') or "submissions"."review_round" >= 1));--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_fields_ck" CHECK (case when jsonb_typeof("templates"."fields") = 'array' then jsonb_array_length("templates"."fields") >= 1 else false end);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_password_ck" CHECK (("users"."status" <> 'active' or "users"."password_hash" is not null) and ("users"."status" <> 'pending' or "users"."password_hash" is null));