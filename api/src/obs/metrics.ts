import client from "prom-client";

export const register = new client.Registry();
client.collectDefaultMetrics({ register });

export const evaluationsTotal = new client.Counter({
  name: "n24_evaluations_total",
  help: "Total de avaliações",
  labelNames: ["state"],
  registers: [register],
});

export async function metricsText() {
  return register.metrics();
}
