import { prisma } from "../db/prisma";

/**
 * Conflito é primeira classe: aqui a heurística mínima é:
 * - qualquer par SUPPORT vs CONTRADICT do mesmo claim gera um conflito
 * (simples, explicável, verificável; depois você pode sofisticar por sourceType, escopo, etc)
 */
export async function regenerateConflicts(claimId: string) {
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: { evidences: true },
  });
  if (!claim) return null;

  // limpa conflitos antigos do claim
  await prisma.conflict.deleteMany({ where: { claimId } });

  const supports = claim.evidences.filter((e) => e.type === "SUPPORT");
  const contradicts = claim.evidences.filter((e) => e.type === "CONTRADICT");

  const rows: Array<{ claimId: string; aEvidenceId: string; bEvidenceId: string }> = [];

  // gera pares canonicalizados (evita duplicata)
  for (const a of supports) {
    for (const b of contradicts) {
      const [x, y] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
      rows.push({ claimId, aEvidenceId: x, bEvidenceId: y });
    }
  }

  // cria em lote (se não tiver nada, só retorna)
  if (rows.length > 0) {
    await prisma.conflict.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }

  return { claimId, created: rows.length };
}
