-- The File Upload field type is removed. Existing File Upload columns become Text columns, and a
-- worksheet value that pointed at an uploaded file keeps the file's name as plain text.
UPDATE "templates" SET "fields" = (
  SELECT jsonb_agg(CASE WHEN f->>'type' = 'file' THEN jsonb_set(f, '{type}', '"text"') ELSE f END ORDER BY i)
  FROM jsonb_array_elements("fields") WITH ORDINALITY AS e(f, i)
) WHERE "fields" @> '[{"type":"file"}]';--> statement-breakpoint
UPDATE "collation_requests" SET "fields" = (
  SELECT jsonb_agg(CASE WHEN f->>'type' = 'file' THEN jsonb_set(f, '{type}', '"text"') ELSE f END ORDER BY i)
  FROM jsonb_array_elements("fields") WITH ORDINALITY AS e(f, i)
) WHERE "fields" @> '[{"type":"file"}]';--> statement-breakpoint
UPDATE "submissions" SET "values" = (
  SELECT jsonb_object_agg(k, CASE WHEN jsonb_typeof(v) = 'object' AND v ? 'fileId' THEN v->'name' ELSE v END)
  FROM jsonb_each("values") AS e(k, v)
) WHERE EXISTS (
  SELECT 1 FROM jsonb_each("values") AS e(k, v) WHERE jsonb_typeof(v) = 'object' AND v ? 'fileId'
);--> statement-breakpoint
DROP TABLE "uploaded_files" CASCADE;
