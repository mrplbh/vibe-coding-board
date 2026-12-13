"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export type LikeResult = { liked: boolean; likeCount: number } | { error: string };

// 좋아요를 누르거나 해제한다. 본인 글에도 누를 수 있다.
// - 이미 눌렀으면 그 좋아요 행을 지우고(해제), 아니면 새로 만든다.
// - 한 회원·한 게시물 조합은 DB UNIQUE 제약으로 한 번만 저장된다.
// - 개수(posts.like_count)는 같은 트랜잭션 안에서 실제 좋아요 행 수로 다시 맞춘다.
export async function toggleLike(postId: number): Promise<LikeResult> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  if (!Number.isSafeInteger(postId) || postId <= 0) return { error: "잘못된 요청이에요." };

  const prisma = getPrisma();
  const post = await prisma.post.findFirst({ where: { id: BigInt(postId), deletedAt: null }, select: { id: true } });
  if (!post) return { error: "글을 찾을 수 없어요. 삭제되었을 수 있어요." };

  const where = { postId: post.id, memberId: BigInt(member.id) };
  const result = await prisma.$transaction(async (tx) => {
    const removed = await tx.postLike.deleteMany({ where });
    if (removed.count === 0) {
      // 동시에 두 번 눌러 이미 생긴 경우(UNIQUE 위반)는 무시한다.
      await tx.postLike.createMany({ data: [where], skipDuplicates: true });
    }
    const likeCount = await tx.postLike.count({ where: { postId: post.id } });
    await tx.post.update({ where: { id: post.id }, data: { likeCount } });
    return { liked: removed.count === 0, likeCount };
  });

  revalidatePath("/");
  return result;
}
