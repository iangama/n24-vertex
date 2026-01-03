import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { regenerateConflicts } from "../services/autoConflicts";
import { evaluateClaim } from "../services/evaluateClaim";
import { weightFromNotes } from "../services/evidenceWeight";

const r = Router();

r.get("/claims", async (_req, res) => {
  const items = await prisma.claim.findMany({ orderBy: { createdAt: "desc" } });
  res.json({ items });
});

r.post("/claims", async (req, res) => {
  const body = z.object({
    statement: z.string().min(3),
    domain: z.string().min(1),
  }).parse(req.body);

  const claim = await prisma.claim.create({ data: body });
  res.json({ claim });
});

r.get("/claims/:id/evidences", async (req, res) => {
  const claimId = req.params.id;
  const evidences = await prisma.evidence.findMany({
    where: { claimId },
    orderBy: { createdAt: "desc" },
  });
  res.json({ evidences });
});

r.post("/claims/:id/evidences", async (req, res) => {
  const claimId = req.params.id;

  const body = z.object({
    type: z.enum(["SUPPORT", "CONTRADICT"]),
    source: z.string().min(2),
    sourceType: z.enum(["EMPIRICAL", "THEORETICAL", "TESTIMONIAL", "LOGICAL"]),
    content: z.string().min(3),
  }).parse(req.body);

  const exists = await prisma.claim.findUnique({ where: { id: claimId } });
  if (!exists) return res.status(404).json({ error: "claim not found" });

  const evidence = await prisma.evidence.create({ data: { ...body, claimId } });
  res.json({ evidence });
});

r.post("/claims/:id/conflicts/auto", async (req, res) => {
  const out = await regenerateConflicts(req.params.id);
  if (!out) return res.status(404).json({ error: "claim not found" });
  res.json(out);
});

r.get("/claims/:id/evaluation", async (req, res) => {
  const out = await evaluateClaim(req.params.id);
  if (!out) return res.status(404).json({ error: "claim not found" });
  res.json(out);
});

// Community notes
r.get("/evidences/:id/notes", async (req, res) => {
  const evidenceId = req.params.id;
  const notes = await (prisma as any).evidenceNote.findMany({
    where: { evidenceId },
    orderBy: { createdAt: "desc" },
  });
  res.json({ notes });
});

r.post("/evidences/:id/notes", async (req, res) => {
  const evidenceId = req.params.id;

  const body = z.object({
    dimension: z.enum(["RIGOR","TRANSPARENCY","BIAS","REPRODUCIBILITY","RELEVANCE"]),
    rating: z.number().int().min(-2).max(2),
    rationale: z.string().min(8).max(400),
  }).parse(req.body);

  const exists = await prisma.evidence.findUnique({ where: { id: evidenceId } });
  if (!exists) return res.status(404).json({ error: "evidence not found" });

  const note = await (prisma as any).evidenceNote.create({ data: { ...body, evidenceId } });
  res.json({ note });
});

// Rankings
r.get("/rank/claims", async (_req, res) => {
  const claims = await prisma.claim.findMany({ orderBy: { createdAt: "desc" } });
  const evaluated = await Promise.all(claims.map(c => evaluateClaim(c.id)));

  const items = (evaluated.filter(Boolean) as any[])
    .map(e => ({
      claimId: e.claimId,
      finalState: e.finalState,
      stability: e.rankingSignals.stability,
      netW: e.rankingSignals.netW,
      evidenceTotal: e.evidenceTotal,
      conflictCount: e.conflictCount
    }))
    .sort((a,b) => (b.stability - a.stability) || (b.netW - a.netW));

  res.json({ items });
});

r.get("/rank/evidences", async (_req, res) => {
  const evidences = await prisma.evidence.findMany({ orderBy: { createdAt: "desc" } });
  const notes = await (prisma as any).evidenceNote.findMany({
    where: { evidenceId: { in: evidences.map(e=>e.id) } }
  });

  const byEv = new Map<string, any[]>();
  for (const n of notes) {
    const arr = byEv.get(n.evidenceId) || [];
    arr.push({ rating: n.rating });
    byEv.set(n.evidenceId, arr);
  }

  const ranked = evidences.map(e => {
    const w = weightFromNotes(byEv.get(e.id) || []);
    return {
      id: e.id,
      claimId: e.claimId,
      type: e.type,
      source: e.source,
      weight: Number(w.weight.toFixed(3)),
      explain: w.explain
    };
  }).sort((a,b)=> b.weight - a.weight);

  res.json({ items: ranked.slice(0, 50) });
});

r.get("/rank/sources", async (_req, res) => {
  const evidences = await prisma.evidence.findMany();
  const notes = await (prisma as any).evidenceNote.findMany();

  const notesByEvidence = new Map<string, any[]>();
  for (const n of notes) {
    const arr = notesByEvidence.get(n.evidenceId) || [];
    arr.push({ rating: n.rating });
    notesByEvidence.set(n.evidenceId, arr);
  }

  const agg = new Map<string, { sum:number; count:number; discSum:number }>();

  for (const e of evidences) {
    const ns = notesByEvidence.get(e.id) || [];
    const w = weightFromNotes(ns);

    const key = String(e.source).trim().toLowerCase();
    const cur = agg.get(key) || { sum:0, count:0, discSum:0 };
    cur.sum += w.weight;
    cur.count += 1;
    cur.discSum += (w.explain.disagreement || 0);
    agg.set(key, cur);
  }

  const items = Array.from(agg.entries()).map(([source, v]) => ({
    source,
    avgWeight: Number((v.sum / Math.max(1,v.count)).toFixed(3)),
    evidences: v.count,
    avgDisagreement: Number((v.discSum / Math.max(1,v.count)).toFixed(3)),
  })).sort((a,b)=> b.avgWeight - a.avgWeight);

  res.json({ items: items.slice(0, 50) });
});

export default r;
