import "server-only";
import type { Prisma } from "@prisma/client";

export type HideSource = "author" | "admin" | "report";

// 게시물 숨김(Soft Delete)·복구를 한 곳에서 처리하고, 실제로 바뀐 경우에만 이력(post_hide_histories)을 남긴다.
// 작성자 삭제, 관리자 숨김/복구, 신고 처리에서 함께 쓴다. 트랜잭션 안에서 호출한다.
// 이미 숨긴 글을 다시 숨기면 아무것도 바꾸지 않는다(처음 삭제 시각 유지). 바뀌었으면 true.
export async function changePostVisibility(
  tx: Prisma.TransactionClient,
  options: { postId: bigint; hidden: boolean; source: HideSource; actorId: number; reportId?: bigint },
) {
  const { postId, hidden, source, actorId, reportId } = options;
  const result = await tx.post.updateMany({
    where: { id: postId, deletedAt: hidden ? null : { not: null } },
    data: { deletedAt: hidden ? new Date() : null },
  });
  if (result.count === 0) return false;

  await tx.postHideHistory.create({
    data: {
      postId,
      action: hidden ? "hide" : "restore",
      source,
      actorId: BigInt(actorId),
      reportId: reportId ?? null,
    },
  });
  return true;
}
