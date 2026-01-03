import { prisma } from "../db/prisma";
import { evaluateEpistemic } from "../core/evaluation";
import { evaluationsTotal } from "../obs/metrics";
import { logEpistemic } from "../obs/logger";
import { weightFromNotes } from "./evidenceWeight";

export async function evaluateClaim(claimId: string) {
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: {
      evidences: true,
      conflicts: true
    },
  });
  if (!claim) return null;

  // puxa notas (Prisma client pode variar; usamos prisma as any)
  const notesByEvidence = new Map<string, Array<{ rating:number }>>();
  const notes = await (prisma as any).evidenceNote.findMany({ where: { evidenceId: { in: claim.evidences.map(e=>e.id) } } });
  for (const n of notes) {
    const arr = notesByEvidence.get(n.evidenceId) || [];
    arr.push({ rating: n.rating });
    notesByEvidence.set(n.evidenceId, arr);
  }

  const weighted = claim.evidences.map(e => {
    const ns = notesByEvidence.get(e.id) || [];
    const w = weightFromNotes(ns);
    return { ...e, _weight: w.weight, _explain: w.explain };
  });

  const uniqueSources = new Set(weighted.map(e => String(e.source).trim().toLowerCase())).size;

  const supportCount = weighted.filter(e=>e.type==="SUPPORT").length;
  const contradictCount = weighted.filter(e=>e.type==="CONTRADICT").length;

  const supportW = weighted.filter(e=>e.type==="SUPPORT").reduce((a,e)=>a+e._weight,0);
  const contradictW = weighted.filter(e=>e.type==="CONTRADICT").reduce((a,e)=>a+e._weight,0);

  const out = evaluateEpistemic({
    evidenceTotal: weighted.length,
    uniqueSources,
    support: supportCount,
    contradict: contradictCount,
    conflicts: claim.conflicts.length,
  });

  evaluationsTotal.inc({ state: out.finalState }, 1);

  const payload = {
    claimId,
    ...out,
    rankingSignals: {
      supportW: Number(supportW.toFixed(3)),
      contradictW: Number(contradictW.toFixed(3)),
      netW: Number((supportW - contradictW).toFixed(3)),
      stability: Number(out.confidence.epistemicStability.toFixed(3)),
    },
    evidenceRanking: weighted
      .map(e => ({
        id: e.id,
        type: e.type,
        source: e.source,
        weight: Number(e._weight.toFixed(3)),
        explain: e._explain
      }))
      .sort((a,b)=> b.weight - a.weight),
  };

  logEpistemic(payload);
  return payload;
}
