import { useEffect, useMemo, useState } from "react";

type Claim = { id: string; statement: string; domain: string };
type Evidence = { id:string; claimId:string; type:"SUPPORT"|"CONTRADICT"; source:string; sourceType:string; content:string; createdAt:string };

type EvalOut = {
  claimId: string;
  finalState: "UNVERIFIED" | "SUPPORTED" | "CONFLICTED" | "INCONCLUSIVE";
  appliedRules: string[];
  thresholds: Record<string, number>;
  confidence: {
    evidenceStrength: number;
    evidenceDiversity: number;
    conflictIntensity: number;
    epistemicStability: number;
  };
  evidenceTotal: number;
  supportCount: number;
  contradictCount: number;
  conflictCount: number;
  rankingSignals?: { stability:number; netW:number; supportW:number; contradictW:number };
  evidenceRanking?: Array<{ id:string; type:string; source:string; weight:number; explain:any }>;
};

const API = (import.meta as any).env.VITE_API_URL || "http://localhost:3001";

async function jfetch(path: string, init?: RequestInit) {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const t = await r.text();
  let j:any=null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${t}`);
  return j;
}

function Meter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center justify-between text-sm text-slate-300">
        <span>{label}</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="mt-3 h-2 rounded-full bg-black/30">
        <div className="h-2 rounded-full bg-white/40" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [selected, setSelected] = useState<Claim | null>(null);
  const [ev, setEv] = useState<EvalOut | null>(null);
  const [evidences, setEvidences] = useState<Evidence[]>([]);
  const [tab, setTab] = useState<"dashboard"|"rank">("dashboard");

  // create claim form
  const [domain, setDomain] = useState("economia");
  const [statement, setStatement] = useState("");

  // add evidence form
  const [etype, setEtype] = useState<"SUPPORT"|"CONTRADICT">("SUPPORT");
  const [source, setSource] = useState("");
  const [sourceType, setSourceType] = useState("EMPIRICAL");
  const [content, setContent] = useState("");

  // note form (per evidence)
  const [noteTarget, setNoteTarget] = useState<string>("");
  const [dimension, setDimension] = useState("RIGOR");
  const [rating, setRating] = useState(0);
  const [rationale, setRationale] = useState("");

  // rankings
  const [rankClaims, setRankClaims] = useState<any[]>([]);
  const [rankEvidences, setRankEvidences] = useState<any[]>([]);
  const [rankSources, setRankSources] = useState<any[]>([]);

  const refreshClaims = async () => {
    const j = await jfetch("/claims");
    setClaims(j.items || []);
    if (!selected && (j.items?.[0])) setSelected(j.items[0]);
  };

  const refreshSelected = async (claimId: string) => {
    const e = await jfetch(`/claims/${claimId}/evaluation`);
    setEv(e);
    const list = await jfetch(`/claims/${claimId}/evidences`);
    setEvidences(list.evidences || []);
  };

  useEffect(() => { refreshClaims(); }, []);

  useEffect(() => {
    if (!selected) return;
    refreshSelected(selected.id);
  }, [selected?.id]);

  const badge = useMemo(() => {
    const st = ev?.finalState || "UNVERIFIED";
    if (st === "SUPPORTED") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
    if (st === "CONFLICTED") return "border-rose-500/30 bg-rose-500/10 text-rose-200";
    if (st === "INCONCLUSIVE") return "border-amber-500/30 bg-amber-500/10 text-amber-200";
    return "border-slate-500/30 bg-slate-500/10 text-slate-200";
  }, [ev?.finalState]);

  const createClaim = async () => {
    await jfetch("/claims", { method:"POST", body: JSON.stringify({ statement, domain }) });
    setStatement("");
    await refreshClaims();
  };

  const addEvidence = async () => {
    if (!selected) return;
    await jfetch(`/claims/${selected.id}/evidences`, {
      method:"POST",
      body: JSON.stringify({ type: etype, source, sourceType, content })
    });
    setSource(""); setContent("");
    await jfetch(`/claims/${selected.id}/conflicts/auto`, { method:"POST" }); // mantém conflito sempre atualizado
    await refreshSelected(selected.id);
  };

  const addNote = async () => {
    if (!noteTarget) return;
    await jfetch(`/evidences/${noteTarget}/notes`, {
      method:"POST",
      body: JSON.stringify({ dimension, rating, rationale })
    });
    setRationale("");
    await refreshSelected(selected!.id);
  };

  const loadRankings = async () => {
    const a = await jfetch("/rank/claims");
    const b = await jfetch("/rank/evidences");
    const c = await jfetch("/rank/sources");
    setRankClaims(a.items || []);
    setRankEvidences(b.items || []);
    setRankSources(c.items || []);
  };

  useEffect(() => {
    if (tab === "rank") loadRankings();
  }, [tab]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-slate-950 to-black text-white">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex items-start justify-between gap-6">
          <div>
            <div className="text-xs tracking-widest text-slate-400">N24 — VERTEX</div>
            <h1 className="mt-2 text-2xl font-semibold">Avaliação Estrutural</h1>
            <div className="mt-2 text-sm text-slate-400">
              Comunidade adiciona evidência + notas estruturadas. Sistema calcula confiança e ranking explicável.
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={()=>setTab("dashboard")}
              className={`rounded-2xl border px-4 py-2 text-sm ${tab==="dashboard"?"border-white/20 bg-white/10":"border-white/10 bg-white/5 hover:bg-white/10"}`}
            >
              Dashboard
            </button>
            <button
              onClick={()=>setTab("rank")}
              className={`rounded-2xl border px-4 py-2 text-sm ${tab==="rank"?"border-white/20 bg-white/10":"border-white/10 bg-white/5 hover:bg-white/10"}`}
            >
              Rankings
            </button>
          </div>
        </div>

        {tab === "dashboard" ? (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="lg:col-span-4">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <div className="text-sm text-slate-300">Nova Claim</div>
                <div className="mt-3 space-y-2">
                  <input value={domain} onChange={e=>setDomain(e.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none"
                    placeholder="domain (ex: economia)"
                  />
                  <textarea value={statement} onChange={e=>setStatement(e.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none"
                    placeholder="statement (afirmação)"
                    rows={3}
                  />
                  <button onClick={createClaim} disabled={!statement.trim()}
                    className="w-full rounded-2xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15 disabled:opacity-50"
                  >
                    criar claim
                  </button>
                </div>
              </div>

              <div className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-4">
                <div className="text-sm text-slate-300">Afirmações</div>
                <div className="mt-3 space-y-2 max-h-[520px] overflow-auto pr-1">
                  {claims.map(c => (
                    <button
                      key={c.id}
                      onClick={() => setSelected(c)}
                      className={`w-full rounded-2xl border px-4 py-3 text-left transition
                      ${selected?.id===c.id ? "border-white/20 bg-white/10" : "border-white/10 bg-black/20 hover:bg-white/5"}`}
                    >
                      <div className="text-xs text-slate-400">{c.domain}</div>
                      <div className="mt-1 text-sm font-medium">{c.statement}</div>
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            <main className="lg:col-span-8">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <div className="flex items-center justify-between">
                  <div className="text-sm text-slate-300">Perfil de Confiança</div>
                  <div className={`rounded-full border px-4 py-2 text-sm ${badge}`}>
                    {ev?.finalState || "—"}
                  </div>
                </div>

                {ev && (
                  <>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Meter label="Força de evidência" value={ev.confidence.evidenceStrength} />
                      <Meter label="Diversidade" value={ev.confidence.evidenceDiversity} />
                      <Meter label="Conflito" value={ev.confidence.conflictIntensity} />
                      <Meter label="Estabilidade" value={ev.confidence.epistemicStability} />
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="text-xs text-slate-400">Evidências</div>
                        <div className="mt-1 text-lg font-semibold tabular-nums">{ev.evidenceTotal}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="text-xs text-slate-400">SUPPORT</div>
                        <div className="mt-1 text-lg font-semibold tabular-nums">{ev.supportCount}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="text-xs text-slate-400">CONTRADICT</div>
                        <div className="mt-1 text-lg font-semibold tabular-nums">{ev.contradictCount}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="text-xs text-slate-400">Conflitos</div>
                        <div className="mt-1 text-lg font-semibold tabular-nums">{ev.conflictCount}</div>
                      </div>
                    </div>

                    {ev.rankingSignals && (
                      <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4">
                        <div className="text-sm text-slate-300">Sinais para Ranking</div>
                        <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-4">
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <div className="text-xs text-slate-400">stability</div>
                            <div className="mt-1 font-mono text-sm">{ev.rankingSignals.stability}</div>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <div className="text-xs text-slate-400">netW</div>
                            <div className="mt-1 font-mono text-sm">{ev.rankingSignals.netW}</div>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <div className="text-xs text-slate-400">supportW</div>
                            <div className="mt-1 font-mono text-sm">{ev.rankingSignals.supportW}</div>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <div className="text-xs text-slate-400">contradictW</div>
                            <div className="mt-1 font-mono text-sm">{ev.rankingSignals.contradictW}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-6 rounded-3xl border border-white/10 bg-black/20 p-4">
                      <div className="text-sm text-slate-300">Adicionar Evidência</div>
                      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                        <select value={etype} onChange={e=>setEtype(e.target.value as any)}
                          className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm">
                          <option value="SUPPORT">SUPPORT</option>
                          <option value="CONTRADICT">CONTRADICT</option>
                        </select>

                        <select value={sourceType} onChange={e=>setSourceType(e.target.value)}
                          className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm">
                          <option value="EMPIRICAL">EMPIRICAL</option>
                          <option value="THEORETICAL">THEORETICAL</option>
                          <option value="TESTIMONIAL">TESTIMONIAL</option>
                          <option value="LOGICAL">LOGICAL</option>
                        </select>

                        <input value={source} onChange={e=>setSource(e.target.value)}
                          className="md:col-span-2 rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none"
                          placeholder="source (ex: paper-2024-A)"
                        />
                        <textarea value={content} onChange={e=>setContent(e.target.value)}
                          className="md:col-span-2 rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none"
                          placeholder="content"
                          rows={3}
                        />
                        <button onClick={addEvidence} disabled={!source.trim() || !content.trim()}
                          className="md:col-span-2 rounded-2xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15 disabled:opacity-50"
                        >
                          adicionar evidência + atualizar conflitos
                        </button>
                      </div>
                    </div>

                    <div className="mt-6 rounded-3xl border border-white/10 bg-black/20 p-4">
                      <div className="text-sm text-slate-300">Evidências (clique para notar)</div>
                      <div className="mt-3 space-y-2">
                        {evidences.map(e => (
                          <button key={e.id} onClick={()=>setNoteTarget(e.id)}
                            className={`w-full rounded-2xl border px-4 py-3 text-left ${
                              noteTarget===e.id ? "border-white/20 bg-white/10" : "border-white/10 bg-black/20 hover:bg-white/5"
                            }`}
                          >
                            <div className="flex justify-between text-xs text-slate-400">
                              <span>{e.type} • {e.sourceType}</span>
                              <span className="font-mono">{e.source}</span>
                            </div>
                            <div className="mt-1 text-sm text-slate-200">{e.content}</div>
                          </button>
                        ))}
                      </div>

                      <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                        <div className="text-sm text-slate-300">Adicionar Nota (na evidência selecionada)</div>
                        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                          <select value={dimension} onChange={e=>setDimension(e.target.value)}
                            className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm">
                            <option value="RIGOR">RIGOR</option>
                            <option value="TRANSPARENCY">TRANSPARENCY</option>
                            <option value="BIAS">BIAS</option>
                            <option value="REPRODUCIBILITY">REPRODUCIBILITY</option>
                            <option value="RELEVANCE">RELEVANCE</option>
                          </select>

                          <select value={rating} onChange={e=>setRating(Number(e.target.value))}
                            className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm">
                            <option value={2}>+2</option>
                            <option value={1}>+1</option>
                            <option value={0}>0</option>
                            <option value={-1}>-1</option>
                            <option value={-2}>-2</option>
                          </select>

                          <div className="rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-300">
                            target: <span className="font-mono text-xs">{noteTarget || "—"}</span>
                          </div>

                          <textarea value={rationale} onChange={e=>setRationale(e.target.value)}
                            className="md:col-span-3 rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none"
                            placeholder="rationale (obrigatório, 8..400 chars)"
                            rows={2}
                          />

                          <button onClick={addNote} disabled={!noteTarget || rationale.trim().length < 8}
                            className="md:col-span-3 rounded-2xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15 disabled:opacity-50"
                          >
                            adicionar nota
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-sm text-slate-300">Explicação</div>
                      <ul className="mt-2 space-y-1 text-sm text-slate-200">
                        {ev.appliedRules.map((r,i)=> <li key={i} className="font-mono">• {r}</li>)}
                      </ul>

                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-xs text-slate-400">Limiares</div>
                          <pre className="mt-2 overflow-auto rounded-xl bg-black/30 p-3 text-xs text-slate-200">
{JSON.stringify(ev.thresholds, null, 2)}
                          </pre>
                        </div>
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                          <div className="text-xs text-slate-400">Ranking de Evidências (por peso)</div>
                          <div className="mt-2 space-y-2">
                            {(ev.evidenceRanking || []).slice(0,6).map((x)=>(
                              <div key={x.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                                <div className="flex justify-between text-slate-300">
                                  <span>{x.type}</span>
                                  <span className="font-mono">{x.weight}</span>
                                </div>
                                <div className="text-slate-400">{x.source}</div>
                                <div className="text-slate-500">
                                  avg {x.explain.avg} • disc {x.explain.disagreement} • notes {x.explain.notes}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </main>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-12 rounded-3xl border border-white/10 bg-white/5 p-6">
              <div className="text-sm text-slate-300">Rankings</div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-sm text-slate-300">Claims (por stability, netW)</div>
                  <div className="mt-3 space-y-2 max-h-[480px] overflow-auto pr-1">
                    {rankClaims.map((c:any, i:number)=>(
                      <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-300">{c.finalState}</span>
                          <span className="font-mono text-slate-200">st {c.stability} • net {c.netW}</span>
                        </div>
                        <div className="text-slate-500 font-mono">{c.claimId}</div>
                        <div className="text-slate-400">ev {c.evidenceTotal} • conf {c.conflictCount}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-sm text-slate-300">Evidences (top weights)</div>
                  <div className="mt-3 space-y-2 max-h-[480px] overflow-auto pr-1">
                    {rankEvidences.map((e:any, i:number)=>(
                      <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-300">{e.type}</span>
                          <span className="font-mono text-slate-200">{e.weight}</span>
                        </div>
                        <div className="text-slate-400">{e.source}</div>
                        <div className="text-slate-500">avg {e.explain.avg} • disc {e.explain.disagreement} • notes {e.explain.notes}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-sm text-slate-300">Sources (avg weight)</div>
                  <div className="mt-3 space-y-2 max-h-[480px] overflow-auto pr-1">
                    {rankSources.map((s:any, i:number)=>(
                      <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-300">{s.source}</span>
                          <span className="font-mono text-slate-200">{s.avgWeight}</span>
                        </div>
                        <div className="text-slate-500">evidences {s.evidences} • disc {s.avgDisagreement}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={loadRankings}
                className="mt-6 rounded-2xl border border-white/10 bg-white/10 px-4 py-2 text-sm hover:bg-white/15"
              >
                atualizar rankings
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
