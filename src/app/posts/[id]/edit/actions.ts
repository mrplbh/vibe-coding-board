"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { readAttachments, removeBlobs, syncAttachments } from "@/lib/attachments";
import { getPostForEdit, validatePost } from "@/lib/board";
import { text, type FormState } from "@/lib/form-state";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { getPrisma } from "@/lib/prisma";

export async function updatePost(
  postId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const log = await createRequestLogger({ path: `/posts/${postId}/edit` });
  const member = log.member;
  if (!member) {
    log.warn("post.update.reject", { reason: "login_required", postId });
    redirect("/login");
  }

  const category = text(formData, "category");
  const title = text(formData, "title");
  const content = text(formData, "content");
  const attachmentsRaw = text(formData, "attachments");
  const values = { category, title, content, attachments: attachmentsRaw };
  const summary = { postId, category, titleLength: title.length, contentLength: content.length };

  try {
    const post = await getPostForEdit(postId);
    if (!post) {
      log.warn("post.update.reject", { reason: "not_found", postId });
      return { error: "글을 찾을 수 없어요. 이미 삭제되었을 수 있어요." };
    }

    // 버튼을 숨기는 것만으로는 부족하므로 서버에서 작성자(또는 관리자)인지 다시 확인한다.
    if (post.memberId !== member.id && !member.isAdmin) {
      log.warn("post.update.reject", { reason: "not_owner", postId });
      return { error: "내가 쓴 글만 수정할 수 있어요." };
    }

    // 이미 공지인 글은 작성자가 분류를 그대로 두고 고칠 수 있다.
    const canUseNotice = member.isAdmin || post.category === "notice";
    const problem = validatePost(category, title, content, canUseNotice);
    if (problem) {
      log.warn("post.update.reject", { reason: problem.code, ...summary });
      return { error: problem.message, values };
    }

    const checked = await readAttachments(attachmentsRaw, post.attachments, log);
    if ("error" in checked) {
      log.warn("post.update.reject", { reason: checked.reason, ...summary });
      return { error: checked.error, values };
    }
    const addedCount = checked.items.filter((i) => i.id === undefined).length;

    // 글과 첨부 목록을 한 번에 저장한다. 빠진(교체·삭제된) 첨부의 Blob 주소를 받아 둔다.
    log.debug("post.update.tx", { ...summary, attachmentCount: checked.items.length });
    const removedUrls = await getPrisma().$transaction(async (tx) => {
      await tx.post.update({
        where: { id: BigInt(post.id) },
        data: { category, title, content, updatedAt: new Date() },
      });
      return syncAttachments(tx, BigInt(post.id), checked.items);
    });
    log.info("post.update", {
      ...summary,
      byAdmin: post.memberId !== member.id,
      attachmentAdded: addedCount,
      attachmentRemoved: removedUrls.length,
    });
    // DB 반영 직후 예전 Blob 파일을 지운다.
    await removeBlobs(removedUrls, log, post.id);
  } catch (error) {
    return { error: logActionError(log, "post.update", error, summary), values };
  }

  revalidatePath("/");
  redirect("/");
}
