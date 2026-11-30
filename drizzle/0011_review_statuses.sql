ALTER TABLE "submissions" DROP CONSTRAINT "submissions_approver_person_id_people_id_fk";
--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "status" SET DEFAULT 'draft'::text;--> statement-breakpoint
-- Submitted and Resubmitted both become In review (at level 0, set by 0010).
UPDATE "submissions" SET "status" = 'in_review' WHERE "status" IN ('submitted', 'resubmitted');--> statement-breakpoint
DROP TYPE "public"."submission_status";--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('draft', 'in_review', 'returned', 'approved', 'auto_approved', 'not_submitted');--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "status" SET DEFAULT 'draft'::"public"."submission_status";--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "status" SET DATA TYPE "public"."submission_status" USING "status"::"public"."submission_status";--> statement-breakpoint
DROP INDEX "submissions_approver_idx";--> statement-breakpoint
ALTER TABLE "collation_requests" ALTER COLUMN "approval_levels" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "approver_person_id";--> statement-breakpoint
ALTER TABLE "submissions" DROP COLUMN "status_changed_at";