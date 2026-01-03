import pino from "pino";

const pretty = process.env.LOG_PRETTY === "1";

export const log = pino({
  level: process.env.LOG_LEVEL || "info",
  transport: pretty
    ? { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:standard" } }
    : undefined
});

export function logEpistemic(evt: any) {
  log.info({ type: "EPISTEMIC_EVALUATION", ...evt }, "claim evaluated");
}
