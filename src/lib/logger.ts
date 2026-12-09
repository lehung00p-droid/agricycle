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
  error: (event: string, err?: unknown, fields?: Record<string, unknown>) =>
    emit("error", event, {
      ...fields,
      error: err instanceof Error ? { name: err.name, message: err.message } : err ? String(err) : undefined,
    }),
};
