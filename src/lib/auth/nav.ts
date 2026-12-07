import type { Role } from "@/lib/domain/roles";

/**
 * What the header shows each person (7.1). Pure so it can be tested: the PMO and super
 * admin roles decide the PMO / admin items, and the person's assignments decide the Officer and
 * Approver items. Pages and actions still re-check access on the server; this is
 * navigation only.
 */
export type NavItem = { href: string; label: string; badge?: number };

export type NavUser = { role: Role };

/** Counts from the person's submissions (see `navCounts`). */
export type NavCounts = {
  /** Worksheets the person is the officer on. */
  assigned: number;
  needsAttention: number;
  /** Submitted worksheets with the person in their approval chain. */
  reviewing: number;
  awaitingReview: number;
};

/** An approver: they have worksheets to approve, whether or not they also have their own. */
function isApproverFirst(counts: NavCounts | null): boolean {
  return (counts?.reviewing ?? 0) > 0;
}

/**
 * The page a person lands on. A PMO starts at Requests, the super admin at Accounts, anyone with
 * worksheets to approve at Reviews (even if they have worksheets of their own), and everyone else
 * at their Worksheets.
 */
export function homeFor(user: NavUser, counts: NavCounts | null): string {
  if (user.role === "pmo") return "/requests";
  if (user.role === "super_admin") return "/admin/accounts";
  return isApproverFirst(counts) ? "/reviews" : "/worksheets";
}

export function navItemsFor(
  user: NavUser,
  counts: NavCounts | null,
): NavItem[] {
  const items: NavItem[] = [];
  const hasWorksheets = (counts?.assigned ?? 0) > 0;
  const hasReviews = (counts?.reviewing ?? 0) > 0;
  // Anyone who isn't a PMO or the super admin works through Worksheets and Reviews, so both are
  // always there (with an empty state). A PMO or the super admin sees each once it applies.
  const regular = user.role === "member";

  const worksheets: NavItem = {
    href: "/worksheets",
    label: "Worksheets",
    badge: counts?.needsAttention,
  };
  const reviews: NavItem = {
    href: "/reviews",
    label: "Reviews",
    badge: counts?.awaitingReview,
  };
  const own = [
    (regular || hasWorksheets) && worksheets,
    (regular || hasReviews) && reviews,
  ].filter((i): i is NavItem => Boolean(i));
  if (isApproverFirst(counts)) own.reverse();

  if (user.role === "pmo")
    items.push(
      { href: "/requests", label: "Requests" },
      { href: "/templates", label: "Templates" },
      { href: "/groups", label: "Groups" },
    );
  items.push(...own);
  if (user.role === "super_admin")
    items.push({ href: "/admin/accounts", label: "Accounts" });
  if (user.role !== "member") items.push({ href: "/audit", label: "Audit" });
  return items;
}

/** The roles listed in the user menu: the account's role plus what assignments grant. */
export function roleLabelsFor(
  user: NavUser,
  counts: NavCounts | null,
): string[] {
  return [
    user.role === "super_admin" && "Super admin",
    user.role === "pmo" && "PMO",
    (counts?.assigned ?? 0) > 0 && "Officer",
    (counts?.reviewing ?? 0) > 0 && "Approver",
  ].filter((r): r is string => Boolean(r));
}
