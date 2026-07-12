import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

type Level = "info" | "warn" | "error";

const LOG_DIR = path.join(process.cwd(), "logs");
const LOG_FILE = path.join(LOG_DIR, "app.log");

function write(level: Level, scope: string, message: string, data?: unknown) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${level.toUpperCase().padEnd(5)} [${scope}] ${message}`;
  const consoleFn =
    level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (data !== undefined) consoleFn(line, data);
  else consoleFn(line);

  // File log for local development (serverless filesystems are ephemeral).
  if (process.env.NODE_ENV !== "production") {
    try {
      mkdirSync(LOG_DIR, { recursive: true });
      appendFileSync(
        LOG_FILE,
        JSON.stringify({ ts, level, scope, message, data }) + "\n"
      );
    } catch {
      // Never let logging break the app.
    }
  }
}

/** Scoped logger: `const log = logger("publish")` → `log.info("...")` */
export function logger(scope: string) {
  return {
    info: (message: string, data?: unknown) => write("info", scope, message, data),
    warn: (message: string, data?: unknown) => write("warn", scope, message, data),
    error: (message: string, data?: unknown) => write("error", scope, message, data),
  };
}
