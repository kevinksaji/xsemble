ALTER TABLE "group_members" DROP CONSTRAINT "group_members_approver_person_id_people_id_fk";
--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_approver_person_id_people_id_fk";
--> statement-breakpoint
DROP INDEX "group_members_uq";--> statement-breakpoint
DROP INDEX "submissions_assignment_uq";--> statement-breakpoint
ALTER TABLE "group_members" ALTER COLUMN "approver_person_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "approver_person_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "collation_requests" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "collation_requests" ADD CONSTRAINT "collation_requests_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_approver_person_id_people_id_fk" FOREIGN KEY ("approver_person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_approver_person_id_people_id_fk" FOREIGN KEY ("approver_person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collation_requests_template_idx" ON "collation_requests" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_members_project_uq" ON "group_members" USING btree ("group_id",lower("project"));--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_project_uq" ON "submissions" USING btree ("request_id",lower("project"));