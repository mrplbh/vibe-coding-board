"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { removeBlobs } from "@/lib/attachments";
import { createRequestLogger } from "@/lib/logger.server";
import { changePostVisibility } from "@/lib/moderation";
import { getPrisma } from "@/lib/prisma";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

export async function logout() {
  const log = await createRequestLogger({ path: "/logout" });
  try {
    if (getSupabaseEnv()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }
    log.info("auth.logout");
  } catch (error) {
    // 로그아웃 실패는 기록하고, 화면은 그대로 메인으로 보낸다.
    log.error("auth.logout", error);
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function deletePost(formData: FormData) {
  const log = await createRequestLogger({ path: "/posts/delete" });
  const member = log.member;
  const id = Number(formData.get("postId"));

  if (!member) {
    log.warn("post.delete.reject", { reason: "login_required", postId: Number.isSafeInteger(id) ? id : null });
    redirect("/login");
  }
  if (!Number.isSafeInteger(id) || id <= 0) {
    log.warn("post.delete.reject", { reason: "invalid_id" });
    return;
  }

  try {
    const prisma = getPrisma();
    const post = await prisma.post.findFirst({
      where: { id: BigInt(id), deletedAt: null },
      select: { memberId: true },
    });
    if (!post) {
      log.warn("post.delete.reject", { reason: "not_found", postId: id });
      return;
    }

    // 버튼을 숨기는 것만으로는 부족하므로 서버에서 작성자(또는 관리자)인지 다시 확인한다.
    const isOwn = Number(post.memberId) === member.id;
    if (!isOwn && !member.isAdmin) {
      log.warn("post.delete.reject", { reason: "forbidden", postId: id });
      return;
    }

    // Soft Delete: 지우지 않고 삭제 시각만 남긴다. 댓글도 그대로 두며 /admin에서 되살릴 수 있다.
    // 숨김 이력에는 본인이 지웠으면 author, 관리자가 남의 글을 지웠으면 admin으로 남긴다.
    log.debug("post.delete.tx", { postId: id, byAdmin: !isOwn });
    const removedUrls = await prisma.$transaction(async (tx) => {
      await changePostVisibility(tx, { postId: BigInt(id), hidden: true, source: isOwn ? "author" : "admin", actorId: member.id });
      // 삭제한 글의 첨부 기록을 지우고, 지울 Blob 주소를 받아 둔다.
      const attachments = await tx.postAttachment.findMany({ where: { postId: BigInt(id) }, select: { url: true } });
      await tx.postAttachment.deleteMany({ where: { postId: BigInt(id) } });
      return attachments.map((a) => a.url);
    });
    log.info("post.delete", { postId: id, byAdmin: !isOwn, attachmentCount: removedUrls.length });
    // DB 반영 직후 Vercel Blob의 첨부 파일도 지운다. (글은 Soft Delete라 되살릴 수 있지만 첨부는 함께 사라진다)
    await removeBlobs(removedUrls, log, id);
  } catch (error) {
    log.error("post.delete", error, { postId: id });
    throw new Error(log.userMessage());
  }
  revalidatePath("/");
}
