import { Evidence } from "@prisma/client";

export function detectConflicts(evidences: Evidence[]) {
  const supports = evidences.filter(e => e.type === "SUPPORT");
  const contradicts = evidences.filter(e => e.type === "CONTRADICT");

  const pairs: Array<{ a: string; b: string; conflictType: "EMPIRICAL" }> = [];

  for (const s of supports) {
    for (const c of contradicts) {
      pairs.push({ a: s.id, b: c.id, conflictType: "EMPIRICAL" });
    }
  }
  return pairs;
}
