import "server-only";

import { and, asc, count, eq, ilike, ne, sql } from "drizzle-orm";

import { collationRequests, templates } from "@/db/schema";
import { type Db, getDb, type Tx } from "@/lib/db";
import type { TemplateField } from "@/lib/domain/fields";
import { type ActionFailure, failure } from "@/lib/errors/result";

import { type Actor, recordAudit } from "./audit";

export type TemplateSummary = {
  id: string;
  name: string;
  fields: TemplateField[];
  version: number;
  usedBy: number;
  updatedAt: Date;
};

export async function listTemplates(q?: string): Promise<TemplateSummary[]> {
  const used = getDb()
    .select({ templateId: collationRequests.templateId, n: count().as("n") })
    .from(collationRequests)
    .groupBy(collationRequests.templateId)
    .as("used");
  return getDb()
    .select({
      id: templates.id,
      name: templates.name,
      fields: templates.fields,
      version: templates.version,
      usedBy: sql<number>`coalesce(${used.n}, 0)::int`,
      updatedAt: templates.updatedAt,
    })
    .from(templates)
    .leftJoin(used, eq(used.templateId, templates.id))
    .where(q?.trim() ? ilike(templates.name, `%${q.trim()}%`) : undefined)
    .orderBy(asc(sql`lower(${templates.name})`));
}

export async function getTemplate(id: string) {
  const [row] = await getDb()
    .select()
    .from(templates)
    .where(eq(templates.id, id));
  if (!row) return null;
  return { ...row, usedBy: await requestsUsing(getDb(), id) };
}

/** How many requests were launched with a template. */
async function requestsUsing(db: Db | Tx, templateId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(collationRequests)
    .where(eq(collationRequests.templateId, templateId));
  return n;
}

/**
 * 1.7 — deletes a template from the library. Requests launched with it are unchanged: each keeps
 * its frozen copy of the fields and the template's name (1.5), and their link to it is cleared
 * (`template_id` is set null).
 */
export async function deleteTemplate(
  actor: Actor,
  id: string,
): Promise<{ ok: true; name: string } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select({ name: templates.name, version: templates.version })
      .from(templates)
      .where(eq(templates.id, id))
      .for("update");
    if (!current) return failure("not_found");
    const usedBy = await requestsUsing(tx, id);
    await tx.delete(templates).where(eq(templates.id, id));
    await recordAudit(tx, {
      actor,
      action: "template.delete",
      entityType: "template",
      entityId: id,
      summary: `Deleted template "${current.name}" (v${current.version}), used by ${usedBy} request(s)`,
      details: { version: current.version, usedBy },
    });
    return { ok: true as const, name: current.name };
  });
}

export async function templateNameTaken(
  name: string,
  exceptId?: string,
  exec: Db | Tx = getDb(),
): Promise<boolean> {
  const [row] = await exec
    .select({ id: templates.id })
    .from(templates)
    .where(
      and(
        eq(sql`lower(${templates.name})`, name.trim().toLowerCase()),
        exceptId ? ne(templates.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function listTemplateNames(): Promise<string[]> {
  const rows = await getDb().select({ name: templates.name }).from(templates);
  return rows.map((r) => r.name);
}

/**
 * 1.2 / 1.4 / 1.6 — a new template, inside the caller's transaction. A copy of another template is
 * saved as an ordinary new template: it keeps no link to the one it was copied from.
 */
export async function createTemplateInTx(
  tx: Tx,
  actor: Actor,
  input: {
    name: string;
    fields: TemplateField[];
  },
) {
  const [created] = await tx
    .insert(templates)
    .values({
      name: input.name.trim(),
      fields: input.fields,
      createdById: actor?.id ?? null,
      updatedById: actor?.id ?? null,
    })
    .returning();
  await recordAudit(tx, {
    actor,
    action: "template.create",
    entityType: "template",
    entityId: created.id,
    summary: `Created template "${input.name}" with ${input.fields.length} field(s)`,
    details: { fields: input.fields.map((f) => f.name) },
  });
  return created;
}

/** 1.2 — save a new template on its own. */
export async function createTemplate(
  actor: Actor,
  input: Parameters<typeof createTemplateInTx>[2],
): Promise<{ id: string }> {
  const { id } = await getDb().transaction((tx) =>
    createTemplateInTx(tx, actor, input),
  );
  return { id };
}

function describeFieldChanges(
  before: TemplateField[],
  after: TemplateField[],
): string[] {
  const changes: string[] = [];
  const beforeById = new Map(before.map((f) => [f.id, f]));
  const afterIds = new Set(after.map((f) => f.id));
  for (const f of after) {
    const old = beforeById.get(f.id);
    if (!old) changes.push(`added "${f.name}"`);
    else {
      if (old.name !== f.name)
        changes.push(`renamed "${old.name}" to "${f.name}"`);
      if (old.type !== f.type)
        changes.push(`changed "${f.name}" type to ${f.type}`);
      if (old.required !== f.required)
        changes.push(
          `made "${f.name}" ${f.required ? "required" : "optional"}`,
        );
      if (old.options.join("|") !== f.options.join("|"))
        changes.push(`updated "${f.name}" options`);
    }
  }
  for (const f of before)
    if (!afterIds.has(f.id)) changes.push(`removed "${f.name}"`);
  if (
    changes.length === 0 &&
    before.map((f) => f.id).join() !== after.map((f) => f.id).join()
  )
    changes.push("reordered fields");
  return changes;
}

/**
 * 1.5 — edits apply to future requests only; launched requests keep their frozen copy.
 * `expectedVersion` rejects a save made on top of someone else's newer edit.
 */
export async function updateTemplate(
  actor: Actor,
  id: string,
  input: { name: string; fields: TemplateField[]; expectedVersion: number },
): Promise<{ ok: true; version: number } | ActionFailure> {
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(templates)
      .where(eq(templates.id, id))
      .for("update");
    if (!current) return failure("not_found");
    if (current.version !== input.expectedVersion)
      return failure("template_stale");
    const nextVersion = current.version + 1;
    await tx
      .update(templates)
      .set({
        name: input.name.trim(),
        fields: input.fields,
        version: nextVersion,
        updatedById: actor?.id ?? null,
      })
      .where(eq(templates.id, id));
    const changes = describeFieldChanges(current.fields, input.fields);
    if (current.name !== input.name.trim())
      changes.unshift(`renamed template from "${current.name}"`);
    await recordAudit(tx, {
      actor,
      action: "template.update",
      entityType: "template",
      entityId: id,
      summary: `Updated template "${input.name}" (v${nextVersion})${changes.length ? `: ${changes.join("; ")}` : ""}`,
      details: { version: nextVersion, changes },
    });
    return { ok: true, version: nextVersion };
  });
}
