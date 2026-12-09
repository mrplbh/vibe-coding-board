"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { getPostForEdit, validatePost } from "@/lib/board";
import { text, type FormState } from "@/lib/form-state";
import { getPrisma } from "@/lib/prisma";

export async function updatePost(
  postId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const post = await getPostForEdit(postId);
  if (!post) return { error: "글을 찾을 수 없어요. 이미 삭제되었을 수 있어요." };

  // 버튼을 숨기는 것만으로는 부족하므로 서버에서 작성자(또는 관리자)인지 다시 확인한다.
  if (post.memberId !== member.id && !member.isAdmin) {
    return { error: "내가 쓴 글만 수정할 수 있어요." };
  }

  const category = text(formData, "category");
  const title = text(formData, "title");
  const content = text(formData, "content");
  // 이미 공지인 글은 작성자가 분류를 그대로 두고 고칠 수 있다.
  const canUseNotice = member.isAdmin || post.category === "notice";
  const problem = validatePost(category, title, content, canUseNotice);
  if (problem) return { error: problem, values: { category, title, content } };

  await getPrisma().post.update({
    where: { id: BigInt(post.id) },
    data: { category, title, content, updatedAt: new Date() },
  });

  revalidatePath("/");
  redirect("/");
}
