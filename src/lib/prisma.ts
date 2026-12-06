import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// 개발 중 코드가 다시 로드되어도 DB 연결을 하나만 쓰도록 싱글톤으로 만든다.
export function getPrisma(): PrismaClient {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error(
      "DATABASE_URL이 설정되지 않았습니다. `.env.local`의 `DATABASE_URL`을 채우고 서버를 재시작하세요.",
    );
  }
  globalForPrisma.prisma ??= new PrismaClient();
  return globalForPrisma.prisma;
}
