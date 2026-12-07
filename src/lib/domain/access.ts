import { type ReviewState, turnHolder } from "./review";
import type { Role } from "./roles";

/**
 * Who may see and do what on a worksheet (3.3, 3.4, 4.2, 4.4): one place, used by the data layer
 * for pages and by the repositories and actions for every write. Identity comes from the session,
 * never from the client.
 */

/** The parts of a worksheet that decide access. */
export type WorksheetParties = {
  officerPersonId: string;
  /** The approval chain, by level. */
  chain: readonly { level: number; personId: string }[];
  state: ReviewState;
  deadlinePassed: boolean;
};

export type AccessUser = { personId: string; role: Role };

/** The screen asking: the officer's worksheet, an approver's review, or the PMO's follow-up. */
export type WorksheetView = "officer" | "approver" | "pmo";

export type Viewer =
  | { kind: "officer" }
  /** An approver in the chain, at these levels (one, as nobody holds two). */
  | { kind: "approver"; levels: number[] }
  | { kind: "pmo" };

/**
 * The viewer `user` is on the `view` screen, or null when that screen is not theirs. An approver
 * sees a worksheet only once it has been submitted (4.1): a draft is the officer's business.
 */
export function viewerOf(
  parties: WorksheetParties,
  user: AccessUser,
  view: WorksheetView,
): Viewer | null {
  switch (view) {
    case "officer":
      return parties.officerPersonId === user.personId
        ? { kind: "officer" }
        : null;
    case "approver": {
      const levels = parties.chain
        .filter((link) => link.personId === user.personId)
        .map((link) => link.level);
      return levels.length > 0 && parties.state.round > 0
        ? { kind: "approver", levels }
        : null;
    }
    case "pmo":
      return user.role === "pmo" ? { kind: "pmo" } : null;
  }
}

/** 3.3 — who is in a worksheet's remarks thread: its officer and its approvers, never the PMO. */
export function threadMember(
  parties: WorksheetParties,
  user: AccessUser,
): Viewer | null {
  return (
    viewerOf(parties, user, "officer") ?? viewerOf(parties, user, "approver")
  );
}

export type WorksheetAccess = {
  /** 3.2 / 4.2 — the officer while it is with them, or the approver whose turn it is. */
  canEditValues: boolean;
  /** 3.4 — the project and approvers: the officer while it is with them. */
  canEditDetails: boolean;
  /** 3.4 — the approvers themselves: only until the first submission. */
  canEditChain: boolean;
  /** 4.3 / 4.4 — the approver at the deciding level. */
  canDecide: boolean;
  /** 3.3 — whoever holds the worksheet may write a remark. */
  canRemark: boolean;
  /** 3.3 — sees the remarks thread. */
  inThread: boolean;
};

const NONE: WorksheetAccess = {
  canEditValues: false,
  canEditDetails: false,
  canEditChain: false,
  canDecide: false,
  canRemark: false,
  inThread: false,
};

/** What `viewer` may do on the worksheet now. Everything closes at the deadline (5.1). */
export function worksheetAccess(
  parties: WorksheetParties,
  viewer: Viewer,
): WorksheetAccess {
  if (viewer.kind === "pmo") return NONE;
  const open = !parties.deadlinePassed;
  const holder = turnHolder(parties.state);
  if (viewer.kind === "officer") {
    const theirs = open && holder?.kind === "officer";
    return {
      canEditValues: theirs,
      canEditDetails: theirs,
      canEditChain: theirs && parties.state.round === 0,
      canDecide: false,
      canRemark: theirs,
      inThread: true,
    };
  }
  const theirs =
    open && holder?.kind === "approver" && viewer.levels.includes(holder.level);
  return {
    canEditValues: theirs,
    canEditDetails: false,
    canEditChain: false,
    canDecide: theirs,
    canRemark: theirs,
    inThread: true,
  };
}
