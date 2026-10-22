import "server-only";

import { z } from "zod";

import { requirePmo } from "@/lib/auth/dal";
import {
  getTemplate,
  listTemplateNames,
  listTemplates,
} from "@/repositories/templates";

export async function listTemplatesQuery(q?: string) {
  await requirePmo();
  return listTemplates(z.string().max(120).optional().parse(q));
}

export async function getTemplateQuery(id: string) {
  await requirePmo();
  const parsed = z.uuid().safeParse(id);
  return parsed.success ? getTemplate(parsed.data) : null;
}

export async function listTemplateNamesQuery() {
  await requirePmo();
  return listTemplateNames();
}
