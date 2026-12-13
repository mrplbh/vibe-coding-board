import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getCurrentMember } from "@/lib/auth";
import { rulesFor } from "@/lib/attachment-options";

// 브라우저가 Vercel Blob에 직접 올릴 수 있도록 짧은 업로드 토큰을 발급한다.
// (파일이 이 서버를 거치지 않아 Vercel 요청 크기 제한 4.5MB와 상관없이 올릴 수 있다)
// 로그인한 회원만, posts/ 아래로만, 종류별 형식·크기 안에서만 허용한다.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  if (!body) return Response.json({ error: "잘못된 요청이에요." }, { status: 400 });

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const member = await getCurrentMember();
        if (!member) throw new Error("로그인 후 첨부할 수 있어요.");
        if (!pathname.startsWith("posts/")) throw new Error("업로드 경로가 올바르지 않아요.");
        const rules = rulesFor(clientPayload === "image" ? "image" : "file");
        return {
          allowedContentTypes: rules.types,
          maximumSizeInBytes: rules.maxBytes,
          addRandomSuffix: true,
          tokenPayload: String(member.id),
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "업로드하지 못했어요." }, { status: 400 });
  }
}
