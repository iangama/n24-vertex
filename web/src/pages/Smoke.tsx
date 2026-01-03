import { useEffect, useMemo, useState } from "react";

type Result = {
  name: string;
  ok: boolean;
  details?: any;
  error?: string;
};

const API = (import.meta as any).env.VITE_API_URL || "http://localhost:3001";

async function jfetch(path: string, init?: RequestInit) {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }

  if (!r.ok) {
    throw new Error(`HTTP ${r.status} ${r.statusText} — ${text}`);
  }
  return json;
}

export default function Smoke() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [startedAt, setStartedAt] = useState<string>("");

  const passCount = useMemo(() => results.filter(r => r.ok).length, [results]);
  const failCount = useMemo(() => results.filter(r => !r.ok).length, [results]);

  async function run() {
    setRunning(true);
    setResults([]);
    setStartedAt(new Date().toISOString());

    const out: Result[] = [];
    const push = (r: Result) => { out.push(r); setResults([...out]); };

    try {
      // 1) health
      const health = await jfetch("/health");
      push({ name: "GET /health", ok: health?.ok === true, details: health });

      // 2) create claim
      const created = await jfetch("/claims", {
        method: "POST",
        body: JSON.stringify({ statement: "SMOKE: política X reduz inflação", domain: "smoke" }),
      });
      const claimId = created?.claim?.id || created?.id;
      if (!claimId) throw new Error("Não retornou claimId no POST /claims");
      push({ name: "POST /claims (create)", ok: true, details: { claimId } });

      // 3) evaluate => UNVERIFIED
      const ev0 = await jfetch(`/claims/${claimId}/evaluation`);
      push({
        name: "GET /claims/:id/evaluation (UNVERIFIED)",
        ok: ev0?.finalState === "UNVERIFIED",
        details: ev0,
        error: ev0?.finalState !== "UNVERIFIED" ? `Esperado UNVERIFIED, veio ${ev0?.finalState}` : undefined
      });

      // 4) add support evidence
      const e1 = await jfetch(`/claims/${claimId}/evidences`, {
        method: "POST",
        body: JSON.stringify({
          type: "SUPPORT",
          source: "smoke-source-A",
          sourceType: "EMPIRICAL",
          content: "Evidência favorável A",
        }),
      });
      push({ name: "POST /claims/:id/evidences (SUPPORT)", ok: !!e1?.evidence?.id, details: e1 });

      // 5) add contradict evidence
      const e2 = await jfetch(`/claims/${claimId}/evidences`, {
        method: "POST",
        body: JSON.stringify({
          type: "CONTRADICT",
          source: "smoke-source-B",
          sourceType: "EMPIRICAL",
          content: "Evidência contrária B",
        }),
      });
      push({ name: "POST /claims/:id/evidences (CONTRADICT)", ok: !!e2?.evidence?.id, details: e2 });

      // 6) auto conflicts
      const ac = await jfetch(`/claims/${claimId}/conflicts/auto`, { method: "POST" });
      push({
        name: "POST /claims/:id/conflicts/auto",
        ok: typeof ac?.created === "number",
        details: ac,
      });

      // 7) evaluate => CONFLICTED
      const ev1 = await jfetch(`/claims/${claimId}/evaluation`);
      push({
        name: "GET /claims/:id/evaluation (CONFLICTED)",
        ok: ev1?.finalState === "CONFLICTED",
        details: ev1,
        error: ev1?.finalState !== "CONFLICTED" ? `Esperado CONFLICTED, veio ${ev1?.finalState}` : undefined
      });

      // 8) metrics reachable
      const metricsText = await fetch(`${API}/metrics`).then(r => r.text());
      push({
        name: "GET /metrics",
        ok: metricsText.includes("process_cpu_seconds_total"),
        details: metricsText.slice(0, 400),
      });

    } catch (err: any) {
      push({ name: "SMOKE HARDFail", ok: false, error: err?.message || String(err) });
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => { run(); }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-slate-950 to-black text-white">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="flex items-start justify-between gap-6">
          <div>
            <div className="text-xs tracking-widest text-slate-400">N24 — VERTEX</div>
            <h1 className="mt-2 text-2xl font-semibold">Smoke Tests (via link)</h1>
            <div className="mt-2 text-sm text-slate-400">
              Roda CRUD + estados + métricas e mostra PASS/FAIL.
            </div>
            <div className="mt-2 text-xs text-slate-500">
              API: {API} • started: {startedAt || "-"}
            </div>
          </div>

          <button
            onClick={run}
            disabled={running}
            className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
          >
            {running ? "rodando…" : "rodar de novo"}
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs text-slate-400">PASS</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{passCount}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs text-slate-400">FAIL</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{failCount}</div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {results.map((r, idx) => (
            <div key={idx} className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium">{r.name}</div>
                <div className={`rounded-full border px-3 py-1 text-xs ${
                  r.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                       : "border-rose-500/30 bg-rose-500/10 text-rose-200"
                }`}>
                  {r.ok ? "PASS" : "FAIL"}
                </div>
              </div>

              {r.error && (
                <div className="mt-2 text-xs text-rose-200 whitespace-pre-wrap">
                  {r.error}
                </div>
              )}

              {r.details !== undefined && (
                <pre className="mt-3 overflow-auto rounded-xl bg-black/30 p-3 text-xs text-slate-200">
{typeof r.details === "string" ? r.details : JSON.stringify(r.details, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
