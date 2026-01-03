import { decideState, THRESHOLDS } from "./rules";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function evaluateEpistemic(input: {
  evidenceTotal: number;
  uniqueSources: number;
  support: number;
  contradict: number;
  conflicts: number;
}) {
  const diversity =
    input.evidenceTotal === 0 ? 0 : clamp01(input.uniqueSources / input.evidenceTotal);

  const possiblePairs =
    input.evidenceTotal <= 1 ? 1 : (input.evidenceTotal * (input.evidenceTotal - 1)) / 2;

  const conflict = clamp01(input.conflicts / possiblePairs);
  const strength = clamp01(1 - Math.exp(-input.evidenceTotal / 6));
  const stability = clamp01(strength * diversity * (1 - conflict));

  const { state, rules } = decideState({
    evidenceTotal: input.evidenceTotal,
    diversity,
    conflict,
    support: input.support,
    contradict: input.contradict,
  });

  return {
    evidenceTotal: input.evidenceTotal,
    supportCount: input.support,
    contradictCount: input.contradict,
    conflictCount: input.conflicts,
    confidence: {
      evidenceStrength: strength,
      evidenceDiversity: diversity,
      conflictIntensity: conflict,
      epistemicStability: stability,
    },
    thresholds: THRESHOLDS,
    appliedRules: rules,
    finalState: state,
  };
}
