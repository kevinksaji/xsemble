ALTER TABLE "group_members" DROP CONSTRAINT "group_members_approver_person_id_people_id_fk";
--> statement-breakpoint
DROP INDEX "group_members_project_uq";--> statement-breakpoint
DROP INDEX "submissions_project_uq";--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "project" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ALTER COLUMN "approver_person_id" DROP NOT NULL;--> statement-breakpoint
-- A group now lists each officer once (they used to appear once per project): keep each
-- person's first row in group order and drop the rest.
DELETE FROM "group_members" gm
USING "group_members" earlier
WHERE gm."group_id" = earlier."group_id"
  AND gm."person_id" = earlier."person_id"
  AND (earlier."position", earlier."id") < (gm."position", gm."id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_members_person_uq" ON "group_members" USING btree ("group_id","person_id");--> statement-breakpoint
-- One worksheet per officer per request. Requests launched before this change can have an officer
-- on two projects; this index then fails on purpose rather than deleting anyone's worksheet.
CREATE UNIQUE INDEX "submissions_officer_uq" ON "submissions" USING btree ("request_id","officer_person_id");--> statement-breakpoint
ALTER TABLE "group_members" DROP COLUMN "project";--> statement-breakpoint
ALTER TABLE "group_members" DROP COLUMN "approver_person_id";