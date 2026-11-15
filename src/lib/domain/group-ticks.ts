/**
 * 2.1 / 2.11 — the ticked member ids after the group is edited. Ticks are matched by person, since saving can
 * replace the group's member rows: those still in it keep their tick, and new members are ticked.
 */
export function keepTicks(
  before: { id: string; personId: string }[],
  after: { id: string; personId: string }[],
  ticked: string[],
): string[] {
  const wasMember = new Set(before.map((m) => m.personId));
  const wasTicked = new Set(
    before.filter((m) => ticked.includes(m.id)).map((m) => m.personId),
  );
  return after
    .filter((m) => wasTicked.has(m.personId) || !wasMember.has(m.personId))
    .map((m) => m.id);
}
