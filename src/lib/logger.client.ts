"use client";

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

// 브라우저 전용 로거. 규칙은 CLAUDE.md의 "로깅 규칙" 절.
// - NEXT_PUBLIC_LOG_LEVEL 기준으로 걸러 콘솔에 한 줄 JSON을 남긴다.
// - warn·error는 /api/logs로 보내 서버 로그에도 남긴다(같은 event+reason은 10초 동안 다시 보내지 않음).
// - actorId는 서버가 로그인 정보로 채우므로 브라우저에서는 null로 둔다.

const minLevel = resolveMinLevel(process.env.NEXT_PUBLIC_LOG_LEVEL, process.env.NODE_ENV);

// 페이지를 열 때마다 하나. 같은 화면에서 생긴 로그를 묶는다.
const pageSessionId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());

const DEDUPE_MS = 10_000;
const recent = new Map<string, number>();

function send(entry: LogEntry) {
  const key = `${entry.event}|${entry.meta?.reason ?? ""}`;
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now - DEDUPE_MS) return;
  recent.set(key, now);
  try {
    const body = JSON.stringify({ entries: [entry] });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/logs", blob)) {
      void fetch("/api/logs", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
    }
  } catch {
    // 로그 전송 실패는 화면 동작에 영향을 주지 않는다. (여기서 다시 로그를 보내면 끝없이 반복될 수 있다)
  }
}

export function logClient(level: LogLevel, event: string, meta?: LogMeta, error?: unknown) {
  if (typeof window === "undefined") return;
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    side: "client",
    event,
    requestId: pageSessionId,
    actorId: null,
    path: cleanPath(window.location.pathname),
    meta: cleanMeta(meta),
    ...(error !== undefined && { error: toLogError(error, false) }),
  };
  if (shouldLog(level, minLevel)) {
    const line = formatEntry(entry);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }
  if (level === "warn" || level === "error") send(entry);
}

export const clientLog = {
  debug: (event: string, meta?: LogMeta) => logClient("debug", event, meta),
  info: (event: string, meta?: LogMeta) => logClient("info", event, meta),
  warn: (event: string, meta?: LogMeta) => logClient("warn", event, meta),
  error: (event: string, error: unknown, meta?: LogMeta) => logClient("error", event, meta, error),
};
