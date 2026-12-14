import { createRequestLogger, logServer } from "@/lib/logger.server";
import {
  EVENT_PATTERN,
  cleanPath,
  truncate,
  type LogError,
  type LogMeta,
} from "@/lib/log-format";

const MAX_BYTES = 8 * 1024;
const MAX_ENTRIES = 10;

// 브라우저 로거가 보낸 warn·error 로그를 받아 서버 로그에 남긴다.
// 검사: 본문 8KB 이하, 10건 이하, level은 warn·error, event 형식, meta는 원시 값만(문자열 200자).
// actorId는 브라우저가 보낸 값을 쓰지 않고 서버의 로그인 정보로 정한다.
export async function POST(request: Request) {
  const log = await createRequestLogger({ path: "/api/logs" });
  const reject = (reason: string, meta?: LogMeta) => {
    log.warn("log.ingest.reject", { reason, ...meta });
    return Response.json({ error: "로그 형식이 올바르지 않아요.", requestId: log.requestId }, { status: 400 });
  };

  const text = await request.text();
  const size = new TextEncoder().encode(text).length;
  if (size > MAX_BYTES) return reject("too_large", { sizeBytes: size, limitBytes: MAX_BYTES });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reject("invalid_json", { sizeBytes: size });
  }
  const entries = (body as { entries?: unknown })?.entries;
  if (!Array.isArray(entries) || entries.length === 0) return reject("no_entries");
  if (entries.length > MAX_ENTRIES) return reject("too_many", { count: entries.length, limit: MAX_ENTRIES });

  const accepted: Parameters<typeof logServer>[0][] = [];
  for (const raw of entries as Record<string, unknown>[]) {
    if (raw === null || typeof raw !== "object") return reject("invalid_entry");
    if (raw.level !== "warn" && raw.level !== "error") return reject("invalid_level");
    if (typeof raw.event !== "string" || !EVENT_PATTERN.test(raw.event)) return reject("invalid_event");

    const meta: LogMeta = {};
    if (raw.meta !== undefined) {
      if (raw.meta === null || typeof raw.meta !== "object" || Array.isArray(raw.meta)) return reject("invalid_meta");
      for (const [key, value] of Object.entries(raw.meta as Record<string, unknown>).slice(0, 30)) {
        if (typeof value === "string") meta[truncate(key, 50)] = truncate(value);
        else if (typeof value === "number" || typeof value === "boolean" || value === null) meta[truncate(key, 50)] = value;
        else return reject("invalid_meta");
      }
    }
    // 브라우저가 붙인 요청 번호는 참고용으로 meta에 남기고, requestId는 이 서버 요청의 것을 쓴다.
    if (typeof raw.requestId === "string") meta.clientRequestId = truncate(raw.requestId, 100);

    let error: LogError | undefined;
    if (raw.error && typeof raw.error === "object") {
      const e = raw.error as Record<string, unknown>;
      error = {
        name: truncate(String(e.name ?? "Error"), 100),
        message: truncate(String(e.message ?? ""), 500),
        ...(typeof e.code === "string" && { code: truncate(e.code, 100) }),
      };
    }

    accepted.push({
      ...(typeof raw.timestamp === "string" && !Number.isNaN(Date.parse(raw.timestamp)) && { timestamp: raw.timestamp }),
      level: raw.level,
      side: "client",
      event: raw.event,
      requestId: log.requestId,
      actorId: log.actorId,
      path: cleanPath(typeof raw.path === "string" ? raw.path : ""),
      meta,
      ...(error && { error }),
    });
  }

  for (const entry of accepted) logServer(entry);
  return new Response(null, { status: 204 });
}
