-- Hand-edited after drizzle-kit generate: clean-up, statement order, index and trigger.
UPDATE "submissions" SET "current_level" = NULL WHERE "status" NOT IN ('in_review', 'returned');--> statement-breakpoint
UPDATE "submissions" SET "current_level" = 0 WHERE "status" IN ('in_review', 'returned') AND "current_level" IS NULL;--> statement-breakpoint
UPDATE "submissions" SET "decided_at" = "updated_at" WHERE "status" IN ('approved', 'auto_approved') AND "decided_at" IS NULL;--> statement-breakpoint
CREATE TYPE "public"."audit_entity" AS ENUM('template', 'group', 'request', 'submission', 'account');--> statement-breakpoint
ALTER TABLE "templates" RENAME COLUMN "version" TO "revision";--> statement-breakpoint
ALTER TABLE "submission_approvers" DROP CONSTRAINT "submission_approvers_approved_by_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_decided_by_id_users_id_fk";
--> statement-breakpoint
DROP INDEX "group_members_person_uq";--> statement-breakpoint
DROP INDEX "group_members_group_idx";--> statement-breakpoint
DROP INDEX "remark_reads_uq";--> statement-breakpoint
DROP INDEX "submissions_request_idx";--> statement-breakpoint
ALTER TABLE "audit_events" ALTER COLUMN "entity_type" SET DATA TYPE "public"."audit_entity" USING "entity_type"::"public"."audit_entity";--> statement-breakpoint
ALTER TABLE "collation_requests" drop column "deadline_at";--> statement-breakpoint
ALTER TABLE "collation_requests" ADD COLUMN "deadline_at" timestamp with time zone GENERATED ALWAYS AS ((deadline_date + time '23:59:59.999') at time zone 'Asia/Singapore') STORED NOT NULL;--> statement-breakpoint
CREATE INDEX "collation_requests_deadline_idx" ON "collation_requests" USING btree ("deadline_at");--> statement-breakpoint
ALTER TABLE "group_members" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_pk" PRIMARY KEY("group_id","person_id");--> statement-breakpoint
ALTER TABLE "remark_reads" ADD CONSTRAINT "remark_reads_pk" PRIMARY KEY("submission_id","user_id");--> statement-breakpoint
CREATE INDEX "collation_requests_group_idx" ON "collation_requests" USING btree ("group_id");--> statement-breakpoint
ALTER TABLE "collation_requests" DROP COLUMN "template_version";--> statement-breakpoint
ALTER TABLE "submission_approvers" DROP COLUMN "approved_by_id";--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "first_submitted_at";--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "decided_by_id";--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_name_ck" CHECK (btrim("collation_requests"."name") <> '');--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_ref_ck" CHECK (btrim("collation_requests"."ref") <> '');--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_fields_ck" CHECK (jsonb_typeof("collation_requests"."fields") = 'array');--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_approval_levels_ck" CHECK (jsonb_typeof("collation_requests"."approval_levels") = 'array');--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_position_ck" CHECK ("group_members"."position" >= 0);--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_name_ck" CHECK (btrim("groups"."name") <> '');--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_name_ck" CHECK (btrim("people"."name") <> '');--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_email_ck" CHECK (btrim("people"."email") <> '');--> statement-breakpoint
ALTER TABLE "remarks" ADD CONSTRAINT "remarks_body_ck" CHECK (btrim("remarks"."body") <> '');--> statement-breakpoint
ALTER TABLE "submission_approvers" ADD CONSTRAINT "submission_approvers_level_ck" CHECK ("submission_approvers"."level" >= 0);--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_current_level_ck" CHECK (("submissions"."status" in ('in_review', 'returned')) = ("submissions"."current_level" is not null) and "submissions"."current_level" >= 0);--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_decided_ck" CHECK ("submissions"."status" not in ('approved', 'auto_approved') or "submissions"."decided_at" is not null);--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_counters_ck" CHECK ("submissions"."revision" >= 0 and "submissions"."review_round" >= 0);--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_values_ck" CHECK (jsonb_typeof("submissions"."values") = 'object');--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_name_ck" CHECK (btrim("templates"."name") <> '');--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_fields_ck" CHECK (jsonb_typeof("templates"."fields") = 'array');--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_revision_ck" CHECK ("templates"."revision" >= 1);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_ck" CHECK (not ("users"."is_pmo" and "users"."is_super_admin"));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_failed_login_count_ck" CHECK ("users"."failed_login_count" >= 0);--> statement-breakpoint
CREATE FUNCTION "set_updated_at"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."updated_at" = now();
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "people_updated_at" BEFORE UPDATE ON "people" FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "users_updated_at" BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "groups_updated_at" BEFORE UPDATE ON "groups" FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "templates_updated_at" BEFORE UPDATE ON "templates" FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "submissions_updated_at" BEFORE UPDATE ON "submissions" FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
