"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { validatePost } from "@/lib/board";
import { text, type FormState } from "@/lib/form-state";
import { getPrisma } from "@/lib/prisma";

export async function createPost(_prev: FormState, formData: FormData): Promise<FormState> {
  // 작성자는 브라우저가 보낸 값이 아니라 서버의 로그인 정보로 정한다.
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const category = text(formData, "category");
  const title = text(formData, "title");
  const content = text(formData, "content");
  const problem = validatePost(category, title, content, member.isAdmin);
  if (problem) return { error: problem, values: { category, title, content } };

  await getPrisma().post.create({
    data: { memberId: BigInt(member.id), category, title, content },
  });

  revalidatePath("/");
  redirect("/");
}
