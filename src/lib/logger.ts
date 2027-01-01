/** Log có cấu trúc (JSON một dòng) để dễ gom bằng công cụ log; tự động ẩn PII/secret. */
type Level = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY_RE = /(pass|secret|token|key|auth|cookie|phone|email|address|checksum|hash)/i;

export function redactSensitiveFields(fields?: Record<string, unknown>): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = "[redacted]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = redactSensitiveFields(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function emit(level: Level, event: string, fields?: Record<string, unknown>) {
  const safe = redactSensitiveFields(fields);
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...safe });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, fields?: Record<string, unknown>) => process.env.NODE_ENV !== "production" && emit("debug", event, fields),
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
  // Never serialize arbitrary error objects, messages, URLs, stack traces or caller fields.
  error: (event: string, err?: unknown) => {
    const code = err && typeof err === "object" && "code" in err ? err.code : null;
    const safeCode = typeof code === "string" && /^(?:PGRST[0-9]{3}|[0-9]{2}[A-Z0-9]{3}|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)$/.test(code)
      ? code : undefined;
    emit("error", event, { kind: err instanceof TypeError ? "transport" : safeCode ? "provider" : "failure", code: safeCode });
  },
};
