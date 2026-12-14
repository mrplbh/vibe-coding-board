// 서버·클라이언트 로거가 함께 쓰는 로그 형식과 도우미. (어느 쪽에서 불러도 되는 순수 코드만 둔다)
// 규칙은 CLAUDE.md의 "로깅 규칙" 절을 따른다.

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogSide = "server" | "client";

// meta 값은 원시 값만 받는다. 객체·배열을 통째로 넣지 못하게 타입으로 막는다.
export type LogMetaValue = string | number | boolean | null;
export type LogMeta = Record<string, LogMetaValue | undefined>;

export type LogError = {
  name: string;
  message: string;
  code?: string;
  stack?: string; // 서버 로그에만 넣는다
};

// 필드 순서는 CLAUDE.md 규칙 1번 표 순서와 같다.
export type LogEntry = {
  timestamp: string;
  level: LogLevel;
  side: LogSide;
  event: string;
  requestId: string;
  actorId: number | null;
  path: string;
  durationMs?: number;
  meta?: LogMeta;
  error?: LogError;
};

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export const LOG_LEVELS: readonly LogLevel[] = ["debug", "info", "warn", "error"];

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === "string" && (LOG_LEVELS as readonly string[]).includes(value);
}

// 환경변수 값(없으면 운영은 info, 개발은 debug)을 기준 레벨로 바꾼다.
export function resolveMinLevel(raw: string | undefined, nodeEnv: string | undefined): LogLevel {
  const value = raw?.trim().toLowerCase();
  if (isLogLevel(value)) return value;
  return nodeEnv === "production" ? "info" : "debug";
}

export function shouldLog(level: LogLevel, min: LogLevel) {
  return ORDER[level] >= ORDER[min];
}

// event 형식: 도메인.대상.동작 (소문자·숫자·밑줄, 점으로 2~5단계)
export const EVENT_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,4}$/;

export const META_STRING_MAX = 200;
export const FILE_NAME_MAX = 100;

export function truncate(value: string, max = META_STRING_MAX) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

// h***@example.com 처럼 가린다. 형식이 아니면 ***.
export function maskEmail(email: string | null | undefined) {
  if (!email) return null;
  const at = email.indexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

// 쿼리스트링을 뺀 경로만 남긴다.
export function cleanPath(path: string | null | undefined) {
  if (!path) return "";
  const noQuery = path.split("?")[0].split("#")[0];
  return truncate(noQuery, META_STRING_MAX);
}

// meta에서 undefined를 빼고, 문자열은 200자에서 자른다.
export function cleanMeta(meta: LogMeta | undefined): LogMeta | undefined {
  if (!meta) return undefined;
  const out: LogMeta = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value === undefined) continue;
    if (typeof value === "string") out[key] = truncate(value);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

// 잡은 값을 { name, message, code, stack }으로 바꾼다. 오류 객체를 통째로 찍지 않는다.
export function toLogError(error: unknown, withStack: boolean): LogError {
  if (error instanceof Error) {
    const raw = (error as { code?: unknown }).code;
    const code = typeof raw === "string" || typeof raw === "number" ? String(raw) : undefined;
    return {
      name: error.name,
      message: truncate(error.message, 500),
      ...(code && { code }),
      ...(withStack && error.stack && { stack: truncate(error.stack, 4000) }),
    };
  }
  return { name: "NonError", message: truncate(String(error), 500) };
}

// 필드 순서를 지켜 한 줄 JSON으로 만든다.
export function formatEntry(entry: LogEntry) {
  const ordered: LogEntry = {
    timestamp: entry.timestamp,
    level: entry.level,
    side: entry.side,
    event: entry.event,
    requestId: entry.requestId,
    actorId: entry.actorId,
    path: entry.path,
    ...(entry.durationMs !== undefined && { durationMs: entry.durationMs }),
    ...(entry.meta && { meta: entry.meta }),
    ...(entry.error && { error: entry.error }),
  };
  return JSON.stringify(ordered);
}
