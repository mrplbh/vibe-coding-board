"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/auth";
import { validatePost } from "@/lib/board";
import { text, type FormState } from "@/lib/form-state";
import { readAttachments, syncAttachments } from "@/lib/attachments";
import { getPrisma } from "@/lib/prisma";

export async function createPost(_prev: FormState, formData: FormData): Promise<FormState> {
  // 작성자는 브라우저가 보낸 값이 아니라 서버의 로그인 정보로 정한다.
  const member = await getCurrentMember();
  if (!member) redirect("/login");

  const category = text(formData, "category");
  const title = text(formData, "title");
  const content = text(formData, "content");
  const attachmentsRaw = text(formData, "attachments");
  const values = { category, title, content, attachments: attachmentsRaw };
  const problem = validatePost(category, title, content, member.isAdmin);
  if (problem) return { error: problem, values };

  // 브라우저가 Vercel Blob에 미리 올린 파일 목록을 검사한다.
  const checked = await readAttachments(attachmentsRaw);
  if ("error" in checked) return { error: checked.error, values };

  await getPrisma().$transaction(async (tx) => {
    const post = await tx.post.create({
      data: { memberId: BigInt(member.id), category, title, content },
    });
    await syncAttachments(tx, post.id, checked.items);
  });

  revalidatePath("/");
  redirect("/");
}
