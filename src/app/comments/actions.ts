"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { getCommentOwner, isCommentablePost, validateComment } from "@/lib/comments";
import { text, type FormState } from "@/lib/form-state";
import { getPrisma } from "@/lib/prisma";

export async function createComment(postId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  // 작성자는 브라우저가 보낸 값이 아니라 서버의 로그인 정보로 정한다.
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const content = text(formData, "content");
  const problem = validateComment(content);
  if (problem) return { error: problem, values: { content } };

  if (!(await isCommentablePost(postId))) {
    return { error: "글을 찾을 수 없어요. 삭제되었을 수 있어요." };
  }

  await getPrisma().comment.create({
    data: { postId: BigInt(postId), memberId: BigInt(member.id), content },
  });
  revalidatePath("/");
  return { message: "댓글을 등록했어요." };
}

export async function updateComment(commentId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const content = text(formData, "content");
  const problem = validateComment(content);
  if (problem) return { error: problem, values: { content } };

  const comment = await getCommentOwner(commentId);
  if (!comment) return { error: "댓글을 찾을 수 없어요. 삭제되었을 수 있어요." };
  // 수정은 작성자 본인만 할 수 있다. (운영자도 남의 댓글은 고칠 수 없고, 삭제만 할 수 있다)
  // 버튼을 숨기는 것만으로는 부족하므로 서버에서 다시 확인한다.
  if (comment.memberId !== member.id) {
    return { error: "내가 쓴 댓글만 수정할 수 있어요." };
  }

  await getPrisma().comment.update({ where: { id: BigInt(commentId) }, data: { content } });
  revalidatePath("/");
  return { message: "댓글을 수정했어요." };
}

export async function deleteComment(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const id = Number(formData.get("commentId"));
  const comment = await getCommentOwner(id);
  if (!comment) return;
  // 삭제는 작성자 본인과 운영자(관리자)만 할 수 있다.
  if (comment.memberId !== member.id && !member.isAdmin) return;

  await getPrisma().comment.delete({ where: { id: BigInt(id) } });
  revalidatePath("/");
}
