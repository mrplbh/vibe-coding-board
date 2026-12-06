"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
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
  const post = await prisma.post.findUnique({
    where: { id: BigInt(id) },
    select: { memberId: true },
  });
  if (!post) return;

  // 버튼을 숨기는 것만으로는 부족하므로 서버에서 작성자(또는 관리자)인지 다시 확인한다.
  if (Number(post.memberId) !== member.id && !member.isAdmin) return;

  // 댓글은 DB 설정(onDelete: Cascade)에 따라 함께 지워진다.
  await prisma.post.delete({ where: { id: BigInt(id) } });
  revalidatePath("/");
}
