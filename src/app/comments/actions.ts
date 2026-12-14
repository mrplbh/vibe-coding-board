"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCommentOwner, isCommentablePost, validateComment } from "@/lib/comments";
import { text, type FormState } from "@/lib/form-state";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { getPrisma } from "@/lib/prisma";

export async function createComment(postId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  // 작성자는 브라우저가 보낸 값이 아니라 서버의 로그인 정보로 정한다.
  const log = await createRequestLogger({ path: "/comments/create" });
  const member = log.member;
  if (!member) {
    log.warn("comment.create.reject", { reason: "login_required", postId });
    redirect("/login");
  }

  const content = text(formData, "content");
  const problem = validateComment(content);
  if (problem) {
    log.warn("comment.create.reject", { reason: problem.code, postId, contentLength: content.length });
    return { error: problem.message, values: { content } };
  }

  try {
    if (!(await isCommentablePost(postId))) {
      log.warn("comment.create.reject", { reason: "not_found", postId });
      return { error: "글을 찾을 수 없어요. 삭제되었을 수 있어요." };
    }
    const comment = await getPrisma().comment.create({
      data: { postId: BigInt(postId), memberId: BigInt(member.id), content },
      select: { id: true },
    });
    log.info("comment.create", { postId, commentId: Number(comment.id), contentLength: content.length });
  } catch (error) {
    return { error: logActionError(log, "comment.create", error, { postId, contentLength: content.length }), values: { content } };
  }
  revalidatePath("/");
  return { message: "댓글을 등록했어요." };
}

export async function updateComment(commentId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/comments/update" });
  const member = log.member;
  if (!member) {
    log.warn("comment.update.reject", { reason: "login_required", commentId });
    redirect("/login");
  }

  const content = text(formData, "content");
  const problem = validateComment(content);
  if (problem) {
    log.warn("comment.update.reject", { reason: problem.code, commentId, contentLength: content.length });
    return { error: problem.message, values: { content } };
  }

  try {
    const comment = await getCommentOwner(commentId);
    if (!comment) {
      log.warn("comment.update.reject", { reason: "not_found", commentId });
      return { error: "댓글을 찾을 수 없어요. 삭제되었을 수 있어요." };
    }
    // 수정은 작성자 본인만 할 수 있다. (운영자도 남의 댓글은 고칠 수 없고, 삭제만 할 수 있다)
    // 버튼을 숨기는 것만으로는 부족하므로 서버에서 다시 확인한다.
    if (comment.memberId !== member.id) {
      log.warn("comment.update.reject", { reason: "not_owner", commentId });
      return { error: "내가 쓴 댓글만 수정할 수 있어요." };
    }

    await getPrisma().comment.update({ where: { id: BigInt(commentId) }, data: { content } });
    log.info("comment.update", { commentId, contentLength: content.length });
  } catch (error) {
    return { error: logActionError(log, "comment.update", error, { commentId, contentLength: content.length }), values: { content } };
  }
  revalidatePath("/");
  return { message: "댓글을 수정했어요." };
}

export async function deleteComment(formData: FormData) {
  const log = await createRequestLogger({ path: "/comments/delete" });
  const member = log.member;
  const id = Number(formData.get("commentId"));
  if (!member) {
    log.warn("comment.delete.reject", { reason: "login_required", commentId: Number.isSafeInteger(id) ? id : null });
    redirect("/login");
  }

  try {
    const comment = await getCommentOwner(id);
    if (!comment) {
      log.warn("comment.delete.reject", { reason: "not_found", commentId: Number.isSafeInteger(id) ? id : null });
      return;
    }
    // 삭제는 작성자 본인과 운영자(관리자)만 할 수 있다.
    const isOwn = comment.memberId === member.id;
    if (!isOwn && !member.isAdmin) {
      log.warn("comment.delete.reject", { reason: "not_owner", commentId: id });
      return;
    }

    await getPrisma().comment.delete({ where: { id: BigInt(id) } });
    log.info("comment.delete", { commentId: id, byAdmin: !isOwn });
  } catch (error) {
    log.error("comment.delete", error, { commentId: id });
    throw new Error(log.userMessage());
  }
  revalidatePath("/");
}
