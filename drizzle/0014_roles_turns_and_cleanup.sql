-- Hand-edited after drizzle-kit generate: new columns are backfilled from the ones they replace
-- before those are dropped. Sign-in failures (kept 24 hours) are cleared rather than converted.
CREATE TYPE "public"."user_role" AS ENUM('member', 'pmo', 'super_admin');--> statement-breakpoint
ALTER TABLE "login_attempts" DROP CONSTRAINT "login_attempts_key_ck";--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_counters_ck";--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_role_ck";--> statement-breakpoint
ALTER TABLE "collation_requests" DROP CONSTRAINT "collation_requests_created_by_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "groups" DROP CONSTRAINT "groups_created_by_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "setup_tokens" DROP CONSTRAINT "setup_tokens_created_by_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "templates" DROP CONSTRAINT "templates_created_by_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "templates" DROP CONSTRAINT "templates_updated_by_id_users_id_fk";
--> statement-breakpoint
DROP INDEX "login_attempts_key_idx";--> statement-breakpoint
DROP INDEX "users_one_super_admin_uq";--> statement-breakpoint
DELETE FROM "login_attempts";--> statement-breakpoint
ALTER TABLE "login_attempts" ADD COLUMN "ip" "inet" NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'member' NOT NULL;--> statement-breakpoint
UPDATE "users" SET "role" = CASE WHEN "is_super_admin" THEN 'super_admin'::"user_role" WHEN "is_pmo" THEN 'pmo'::"user_role" ELSE 'member'::"user_role" END;--> statement-breakpoint
-- Every worksheet is in turn 1: remarks written up to its last hand-over are from turn 0 (shared),
-- later ones from turn 1 (still private to their author).
ALTER TABLE "submissions" ADD COLUMN "turn" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "submissions" SET "turn" = 1;--> statement-breakpoint
ALTER TABLE "remarks" ADD COLUMN "turn" integer;--> statement-breakpoint
UPDATE "remarks" r SET "turn" = CASE WHEN r."created_at" <= s."turn_started_at" THEN 0 ELSE 1 END
  FROM "submissions" s WHERE s."id" = r."submission_id";--> statement-breakpoint
ALTER TABLE "remarks" ALTER COLUMN "turn" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "remark_reads" ADD COLUMN "read_turn" integer;--> statement-breakpoint
UPDATE "remark_reads" rr SET "read_turn" = CASE WHEN rr."last_read_at" >= s."turn_started_at" THEN 1 ELSE 0 END
  FROM "submissions" s WHERE s."id" = rr."submission_id";--> statement-breakpoint
ALTER TABLE "remark_reads" ALTER COLUMN "read_turn" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "login_attempts_ip_idx" ON "login_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_one_super_admin_uq" ON "users" USING btree ("role") WHERE "users"."role" = 'super_admin';--> statement-breakpoint
ALTER TABLE "collation_requests" DROP COLUMN "created_by_id";--> statement-breakpoint
ALTER TABLE "groups" DROP COLUMN "created_by_id";--> statement-breakpoint
ALTER TABLE "login_attempts" DROP COLUMN "key";--> statement-breakpoint
ALTER TABLE "remark_reads" DROP COLUMN "last_read_at";--> statement-breakpoint
ALTER TABLE "setup_tokens" DROP COLUMN "created_by_id";--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "turn_started_at";--> statement-breakpoint
ALTER TABLE "templates" DROP COLUMN "created_by_id";--> statement-breakpoint
ALTER TABLE "templates" DROP COLUMN "updated_by_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "is_super_admin";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "is_pmo";--> statement-breakpoint
ALTER TABLE "remarks" ADD CONSTRAINT "remarks_turn_ck" CHECK ("remarks"."turn" >= 0);--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_counters_ck" CHECK ("submissions"."revision" >= 0 and "submissions"."review_round" >= 0 and "submissions"."turn" >= 0);