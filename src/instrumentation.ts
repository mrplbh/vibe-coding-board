import type { Instrumentation } from "next";

// 처리되지 않은 서버 오류를 한 줄 JSON 로그로 남긴다. (규칙: CLAUDE.md "로깅 규칙")
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const header = (name: string) => {
    const value = request.headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : null;

  // 서버 로거는 Node.js 런타임 전용이므로 그때만 불러온다.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logServer, requestIdFrom } = await import("./lib/logger.server");
    const { toLogError } = await import("./lib/log-format");
    logServer({
      level: "error",
      side: "server",
      event: "request.error",
      requestId: requestIdFrom(header),
      actorId: null,
      path: request.path,
      meta: { method: request.method, routePath: context.routePath, routeType: context.routeType, digest },
      error: toLogError(error, true),
    });
  }
};
