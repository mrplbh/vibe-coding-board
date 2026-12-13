"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { removeBlobs } from "@/lib/attachments";
import { changePostVisibility } from "@/lib/moderation";
import { getPrisma } from "@/lib/prisma";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

export async function logout() {
  if (getSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function deletePost(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const id = Number(formData.get("postId"));
  if (!Number.isSafeInteger(id) || id <= 0) return;

  const prisma = getPrisma();
  const post = await prisma.post.findFirst({
    where: { id: BigInt(id), deletedAt: null },
    select: { memberId: true },
  });
  if (!post) return;

  // 버튼을 숨기는 것만으로는 부족하므로 서버에서 작성자(또는 관리자)인지 다시 확인한다.
  if (Number(post.memberId) !== member.id && !member.isAdmin) return;

  // Soft Delete: 지우지 않고 삭제 시각만 남긴다. 댓글도 그대로 두며 /admin에서 되살릴 수 있다.
  // 숨김 이력에는 본인이 지웠으면 author, 관리자가 남의 글을 지웠으면 admin으로 남긴다.
  const isOwn = Number(post.memberId) === member.id;
  const removedUrls = await prisma.$transaction(async (tx) => {
    await changePostVisibility(tx, { postId: BigInt(id), hidden: true, source: isOwn ? "author" : "admin", actorId: member.id });
    // 삭제한 글의 첨부 기록을 지우고, 지울 Blob 주소를 받아 둔다.
    const attachments = await tx.postAttachment.findMany({ where: { postId: BigInt(id) }, select: { url: true } });
    await tx.postAttachment.deleteMany({ where: { postId: BigInt(id) } });
    return attachments.map((a) => a.url);
  });
  // DB 반영 직후 Vercel Blob의 첨부 파일도 지운다. (글은 Soft Delete라 되살릴 수 있지만 첨부는 함께 사라진다)
  await removeBlobs(removedUrls);
  revalidatePath("/");
}
