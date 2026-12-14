"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { readAttachments, syncAttachments } from "@/lib/attachments";
import { validatePost } from "@/lib/board";
import { text, type FormState } from "@/lib/form-state";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { getPrisma } from "@/lib/prisma";

export async function createPost(_prev: FormState, formData: FormData): Promise<FormState> {
  // 작성자는 브라우저가 보낸 값이 아니라 서버의 로그인 정보로 정한다.
  const log = await createRequestLogger({ path: "/posts/new" });
  const member = log.member;
  if (!member) {
    log.warn("post.create.reject", { reason: "login_required" });
    redirect("/login");
  }

  const category = text(formData, "category");
  const title = text(formData, "title");
  const content = text(formData, "content");
  const attachmentsRaw = text(formData, "attachments");
  const values = { category, title, content, attachments: attachmentsRaw };
  const summary = { category, titleLength: title.length, contentLength: content.length };

  const problem = validatePost(category, title, content, member.isAdmin);
  if (problem) {
    log.warn("post.create.reject", { reason: problem.code, ...summary });
    return { error: problem.message, values };
  }

  try {
    // 브라우저가 Vercel Blob에 미리 올린 파일 목록을 검사한다.
    const checked = await readAttachments(attachmentsRaw, [], log);
    if ("error" in checked) {
      log.warn("post.create.reject", { reason: checked.reason, ...summary });
      return { error: checked.error, values };
    }
    const imageCount = checked.items.filter((i) => i.kind === "image").length;
    const fileCount = checked.items.length - imageCount;

    log.debug("post.create.tx", { ...summary, imageCount, fileCount });
    const postId = await getPrisma().$transaction(async (tx) => {
      const post = await tx.post.create({
        data: { memberId: BigInt(member.id), category, title, content },
      });
      await syncAttachments(tx, post.id, checked.items);
      return Number(post.id);
    });
    log.info("post.create", { postId, ...summary, imageCount, fileCount });
  } catch (error) {
    return { error: logActionError(log, "post.create", error, summary), values };
  }

  revalidatePath("/");
  redirect("/");
}
