import "server-only";
import { getPrisma } from "./prisma";

export const COMMENT_MAX = 1000;

// 댓글 내용 검사. 문제가 있으면 안내 문구를, 없으면 null을 돌려준다.
// 내용은 앞뒤 공백을 뺀 값이라, 공백만 입력하면 빈 값으로 거부된다.
// 문제가 있으면 { code(로그용 reason), message(화면 문구) }.
export function validateComment(content: string) {
  if (!content) return { code: "empty", message: "공백만으로는 댓글을 쓸 수 없어요. 내용을 입력해 주세요." };
  if (content.length > COMMENT_MAX) {
    return { code: "too_long", message: `댓글은 ${COMMENT_MAX.toLocaleString()}자 이하로 입력해 주세요.` };
  }
  return null;
}

// 수정·삭제 권한 확인용. 없거나 삭제(숨김)된 글의 댓글이면 null.
export async function getCommentOwner(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const comment = await getPrisma().comment.findFirst({
    where: { id: BigInt(id), post: { deletedAt: null } },
    select: { memberId: true },
  });
  return comment ? { memberId: Number(comment.memberId) } : null;
}

// 댓글을 달 수 있는 글인지(있고, 숨김이 아닌지) 확인한다.
export async function isCommentablePost(postId: number) {
  if (!Number.isSafeInteger(postId) || postId <= 0) return false;
  const count = await getPrisma().post.count({ where: { id: BigInt(postId), deletedAt: null } });
  return count > 0;
}
