/**
 * 7.2 — an account's role. `member`: officers and approvers, whose part comes from each
 * worksheet. PMO and super admin are separate roles, and there is one super admin.
 */
export const ROLES = ["member", "pmo", "super_admin"] as const;

export type Role = (typeof ROLES)[number];
