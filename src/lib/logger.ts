/** Log có cấu trúc (JSON một dòng) để dễ gom bằng công cụ log; không ghi dữ liệu cá nhân. */
type Level = "debug" | "info" | "warn" | "error";

function emit(level: Level, event: string, fields?: Record<string, unknown>) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...fields });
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
