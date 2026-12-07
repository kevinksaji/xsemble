/**
 * 7.4 — what an audit event can be about. The database enum `audit_entity` is built from this
 * list, so code and database share it (adding a value needs a migration).
 */
export const AUDIT_ENTITY_TYPES = [
  "template",
  "group",
  "request",
  "submission",
  "account",
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];
