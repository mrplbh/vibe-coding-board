"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createRequestLogger } from "@/lib/logger.server";
import { getPrisma } from "@/lib/prisma";

export type LikeResult = { liked: boolean; likeCount: number } | { error: string };

// 좋아요를 누르거나 해제한다. 본인 글에도 누를 수 있다.
// - 이미 눌렀으면 그 좋아요 행을 지우고(해제), 아니면 새로 만든다.
// - 한 회원·한 게시물 조합은 DB UNIQUE 제약으로 한 번만 저장된다.
// - 개수(posts.like_count)는 같은 트랜잭션 안에서 실제 좋아요 행 수로 다시 맞춘다.
export async function toggleLike(postId: number): Promise<LikeResult> {
  const log = await createRequestLogger({ path: "/likes/toggle" });
  const member = log.member;
  if (!member) {
    log.warn("like.toggle.reject", { reason: "login_required", postId });
    redirect("/login");
  }
  if (!Number.isSafeInteger(postId) || postId <= 0) {
    log.warn("like.toggle.reject", { reason: "invalid_id" });
    return { error: "잘못된 요청이에요." };
  }

  try {
    const prisma = getPrisma();
    const post = await prisma.post.findFirst({ where: { id: BigInt(postId), deletedAt: null }, select: { id: true } });
    if (!post) {
      log.warn("like.toggle.reject", { reason: "not_found", postId });
      return { error: "글을 찾을 수 없어요. 삭제되었을 수 있어요." };
    }

    const where = { postId: post.id, memberId: BigInt(member.id) };
    log.debug("like.toggle.tx", { postId });
    const result = await prisma.$transaction(async (tx) => {
      const removed = await tx.postLike.deleteMany({ where });
      let duplicate = false;
      if (removed.count === 0) {
        // 동시에 두 번 눌러 이미 생긴 경우(UNIQUE 위반)는 무시한다.
        const created = await tx.postLike.createMany({ data: [where], skipDuplicates: true });
        duplicate = created.count === 0;
      }
      const likeCount = await tx.postLike.count({ where: { postId: post.id } });
      await tx.post.update({ where: { id: post.id }, data: { likeCount } });
      return { liked: removed.count === 0, likeCount, duplicate };
    });

    if (result.duplicate) log.warn("like.toggle.reject", { reason: "duplicate", postId });
    // 토글 하나로 처리하므로 like.toggle + meta.liked(눌렀으면 true, 해제했으면 false)
    log.info("like.toggle", { postId, liked: result.liked, likeCount: result.likeCount });
    revalidatePath("/");
    return { liked: result.liked, likeCount: result.likeCount };
  } catch (error) {
    log.error("like.toggle", error, { postId });
    return { error: log.userMessage() };
  }
}
