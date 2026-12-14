import "server-only";
import { PrismaClient } from "@prisma/client";
import { logServer } from "./logger.server";
import { truncate } from "./log-format";

const SLOW_QUERY_MS = 500;

function createClient() {
  const client = new PrismaClient({ log: [{ emit: "event", level: "query" }] });
  // 500ms 이상 걸린 쿼리만 남긴다. 쿼리 인자 값(params)은 절대 남기지 않는다.
  client.$on("query", (event) => {
    if (event.duration < SLOW_QUERY_MS) return;
    logServer({
      level: "warn",
      side: "server",
      event: "db.query.slow",
      requestId: "unknown",
      actorId: null,
      path: "",
      durationMs: event.duration,
      meta: { query: truncate(event.query), limitMs: SLOW_QUERY_MS },
    });
  });
  return client;
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

// 개발 중 코드가 다시 로드되어도 DB 연결을 하나만 쓰도록 싱글톤으로 만든다.
export function getPrisma() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error(
      "DATABASE_URL이 설정되지 않았습니다. `.env.local`의 `DATABASE_URL`을 채우고 서버를 재시작하세요.",
    );
  }
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}
