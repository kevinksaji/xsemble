CREATE TABLE "submission_approvers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by_id" uuid
);
--> statement-breakpoint
ALTER TABLE "collation_requests" ADD COLUMN "approval_levels" jsonb DEFAULT '[{"name":"Approving Officer"}]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "current_level" integer;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "review_round" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "turn_started_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "values_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "values_edited_by_id" uuid;--> statement-breakpoint
ALTER TABLE "submission_approvers" ADD CONSTRAINT "submission_approvers_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_approvers" ADD CONSTRAINT "submission_approvers_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_approvers" ADD CONSTRAINT "submission_approvers_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "submission_approvers_level_uq" ON "submission_approvers" USING btree ("submission_id","level");--> statement-breakpoint
CREATE INDEX "submission_approvers_person_idx" ON "submission_approvers" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_values_edited_by_id_users_id_fk" FOREIGN KEY ("values_edited_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Data: each worksheet's single Approving Officer becomes level 0 of its approval chain. An
-- approved worksheet's decision is that level's approval; auto-approved ones were never decided.
INSERT INTO "submission_approvers" ("submission_id", "level", "person_id", "approved_at", "approved_by_id")
SELECT "id", 0, "approver_person_id",
	CASE WHEN "status" = 'approved' THEN "decided_at" END,
	CASE WHEN "status" = 'approved' THEN "decided_by_id" END
FROM "submissions"
WHERE "approver_person_id" IS NOT NULL;--> statement-breakpoint
-- The turn began when the status last changed; worksheets with a reviewer or returned by one sit
-- at level 0; resubmitted ones are in their second round.
UPDATE "submissions" SET
	"turn_started_at" = "status_changed_at",
	"current_level" = CASE WHEN "status" IN ('submitted', 'resubmitted', 'returned') THEN 0 END,
	"review_round" = CASE
		WHEN "first_submitted_at" IS NULL THEN 0
		WHEN "status" = 'resubmitted' THEN 2
		ELSE 1
	END;
