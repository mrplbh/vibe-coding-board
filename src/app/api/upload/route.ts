import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { rulesFor } from "@/lib/attachment-options";
import { createRequestLogger } from "@/lib/logger.server";

// 업로드 토큰을 내주지 않는 이유(정책상 거부)를 구분하기 위한 오류
class UploadRejected extends Error {
  constructor(
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "UploadRejected";
  }
}

// 브라우저가 Vercel Blob에 직접 올릴 수 있도록 짧은 업로드 토큰을 발급한다.
// (파일이 이 서버를 거치지 않아 Vercel 요청 크기 제한 4.5MB와 상관없이 올릴 수 있다)
// 로그인한 회원만, posts/ 아래로만, 종류별 형식·크기 안에서만 허용한다.
export async function POST(request: Request) {
  const log = await createRequestLogger({ path: "/api/upload" });
  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) {
    log.warn("upload.token.issue.reject", { reason: "invalid_body" });
    return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }

  let kind: "image" | "file" = "file";
  // 토큰 발급 요청이면 저장소를 부르기 전에 로그인부터 확인한다.
  if (body.type === "blob.generate-client-token") {
    kind = body.payload.clientPayload === "image" ? "image" : "file";
    if (!log.member) {
      log.warn("upload.token.issue.reject", { reason: "login_required", kind });
      return Response.json({ error: "로그인 후 첨부할 수 있어요." }, { status: 401 });
    }
  }
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        kind = clientPayload === "image" ? "image" : "file";
        if (!log.member) throw new UploadRejected("login_required", "로그인 후 첨부할 수 있어요.");
        if (!pathname.startsWith("posts/")) throw new UploadRejected("invalid_path", "업로드 경로가 올바르지 않아요.");
        const rules = rulesFor(kind);
        log.info("upload.token.issue", { kind, maxBytes: rules.maxBytes, pathname });
        return {
          allowedContentTypes: rules.types,
          maximumSizeInBytes: rules.maxBytes,
          addRandomSuffix: true,
          tokenPayload: String(log.member.id),
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof UploadRejected) {
      log.warn("upload.token.issue.reject", { reason: error.reason, kind });
      return Response.json({ error: error.message }, { status: error.reason === "login_required" ? 401 : 400 });
    }
    log.error("upload.token.issue", error, { kind });
    return Response.json({ error: "업로드를 준비하지 못했어요. 잠시 후 다시 시도해 주세요.", requestId: log.requestId }, { status: 500 });
  }
}
