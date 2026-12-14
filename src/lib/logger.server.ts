import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  cleanMeta,
  cleanPath,
  formatEntry,
  resolveMinLevel,
  shouldLog,
  toLogError,
  type LogEntry,
  type LogLevel,
  type LogMeta,
} from "./log-format";
import type { CurrentMember } from "./auth";

// 서버 전용 로거. 규칙은 CLAUDE.md의 "로깅 규칙" 절.

const minLevel = () => resolveMinLevel(process.env.LOG_LEVEL, process.env.NODE_ENV);

// 한 줄 JSON으로 출력한다. LOG_LEVEL 아래 레벨은 버린다.
export function logServer(entry: Omit<LogEntry, "timestamp"> & { timestamp?: string }) {
  if (!shouldLog(entry.level, minLevel())) return;
  const line = formatEntry({
    ...entry,
    timestamp: entry.timestamp ?? new Date().toISOString(),
    path: cleanPath(entry.path),
    meta: cleanMeta(entry.meta),
  });
  if (entry.level === "error") console.error(line);
  else if (entry.level === "warn") console.warn(line);
  else console.log(line);
}

// Vercel은 x-vercel-id의 마지막 "::" 뒤 값(대시보드 Logs의 Request ID와 같음),
// 그 밖에는 x-request-id, 둘 다 없으면 새로 만든다.
export function requestIdFrom(get: (name: string) => string | null | undefined) {
  const vercelId = get("x-vercel-id");
  if (vercelId) return vercelId.split("::").pop() || vercelId;
  return get("x-request-id") || crypto.randomUUID();
}

export type RequestLogger = {
  readonly requestId: string;
  readonly actorId: number | null;
  // 진입점에서 확인한 로그인 회원. 같은 요청에서 다시 조회하지 않도록 함께 돌려준다.
  readonly member: CurrentMember | null;
  setActor(id: number | null): void;
  debug(event: string, meta?: LogMeta): void;
  info(event: string, meta?: LogMeta): void;
  warn(event: string, meta?: LogMeta): void;
  error(event: string, error: unknown, meta?: LogMeta): void;
  // 사용자에게 보여 줄 일반 오류 문구 (내부 오류 내용은 넣지 않는다)
  userMessage(text?: string): string;
};

// 서버 진입점(Server Action, Route Handler, 페이지)의 시작에서 한 번 만들고, 그 요청 안에서는 이것만 쓴다.
// requestId·actorId·path·시작 시각을 묶어 두고, info·warn·error에는 durationMs를 붙인다.
export async function createRequestLogger({
  path,
  member,
}: {
  path: string;
  // 이미 회원을 조회했으면 넘긴다. 넘기지 않으면 여기서 조회한다(실패하면 비로그인으로 본다).
  member?: CurrentMember | null;
}): Promise<RequestLogger> {
  // 요청 정보를 먼저 읽는다. (Cache Components는 요청 정보를 읽기 전에 현재 시각을 읽으면 미리 그리기를 막는다)
  const headerList = await headers();
  // 요청 시점에만 실행되도록 표시한다. (요청 번호 헤더가 없는 로컬에서 crypto.randomUUID()를
  // 미리 그리기 중에 부르면 Cache Components가 막으므로, 그 전에 요청 시점으로 넘긴다)
  await connection();
  // 처리 시간 측정용. 시각이 아니라 경과 시간만 쓰므로 performance.now()를 쓴다.
  const started = performance.now();
  const requestId = requestIdFrom((name) => headerList.get(name));

  let current: CurrentMember | null = member ?? null;
  if (member === undefined) {
    // auth는 DB를 쓰므로 필요할 때만 불러온다(instrumentation 등에 DB 코드가 섞이지 않게).
    const { getCurrentMemberOrNull } = await import("./auth");
    current = await getCurrentMemberOrNull();
  }
  let actorId = current?.id ?? null;

  const write = (level: LogLevel, event: string, meta?: LogMeta, error?: unknown) =>
    logServer({
      level,
      side: "server",
      event,
      requestId,
      actorId,
      path,
      ...(level !== "debug" && { durationMs: Math.round(performance.now() - started) }),
      meta,
      ...(error !== undefined && { error: toLogError(error, true) }),
    });

  return {
    requestId,
    get actorId() {
      return actorId;
    },
    member: current,
    setActor(id) {
      actorId = id;
    },
    debug: (event, meta) => write("debug", event, meta),
    info: (event, meta) => write("info", event, meta),
    warn: (event, meta) => write("warn", event, meta),
    error: (event, error, meta) => write("error", event, meta, error),
    userMessage: (text = "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.") => `${text} (요청 번호: ${requestId})`,
  };
}

// Server Action의 catch에서 쓴다. redirect()·notFound() 같은 Next.js 내부 신호는 다시 던지고,
// 진짜 예외만 error로 남긴 뒤 사용자 문구를 돌려준다.
export function logActionError(log: RequestLogger, event: string, error: unknown, meta?: LogMeta) {
  unstable_rethrow(error);
  log.error(event, error, meta);
  return log.userMessage();
}
