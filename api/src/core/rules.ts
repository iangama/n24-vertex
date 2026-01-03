export type ClaimState = "UNVERIFIED" | "SUPPORTED" | "CONFLICTED" | "INCONCLUSIVE";

export const THRESHOLDS = {
  minEvidence: 2,
  minDiversity: 0.40,
  maxConflictSupported: 0.25,
  minConflictConflicted: 0.35,
};

export function decideState(input: {
  evidenceTotal: number;
  diversity: number;
  conflict: number;
  support: number;
  contradict: number;
}) {
  const rules: string[] = [];

  if (input.evidenceTotal < THRESHOLDS.minEvidence) {
    rules.push("R0: evidência insuficiente => UNVERIFIED");
    return { state: "UNVERIFIED" as const, rules };
  }

  const bothSides = input.support > 0 && input.contradict > 0;

  if (bothSides && input.conflict >= THRESHOLDS.minConflictConflicted) {
    rules.push("R1: dois lados + conflito relevante => CONFLICTED");
    return { state: "CONFLICTED" as const, rules };
  }

  if (
    input.support > input.contradict &&
    input.diversity >= THRESHOLDS.minDiversity &&
    input.conflict <= THRESHOLDS.maxConflictSupported
  ) {
    rules.push("R2: suporte predominante + diversidade ok + baixo conflito => SUPPORTED");
    return { state: "SUPPORTED" as const, rules };
  }

  rules.push("R3: incerteza estrutural => INCONCLUSIVE");
  return { state: "INCONCLUSIVE" as const, rules };
}
