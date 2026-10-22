DROP INDEX "people_email_uq";--> statement-breakpoint
ALTER TABLE "people" ALTER COLUMN "email" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "people_email_uq" ON "people" USING btree (lower("email"));