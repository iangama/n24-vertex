import express from "express";
import cors from "cors";
import routes from "./routes";
import { metricsText } from "../obs/metrics";

export function makeServer() {
  const app = express();
  app.use(cors({ origin: true }));
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/metrics", async (_req, res) => {
    res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    res.send(await metricsText());
  });

  app.use(routes);
  return app;
}
